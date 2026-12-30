import { randomInt } from "node:crypto";
import type { Server as HttpServer } from "node:http";
import { Server, type DefaultEventsMap, type Socket } from "socket.io";
import { env } from "../../config/env.js";
import type { AuthUser } from "../../types/global.js";
import { fail, HttpError, ok, type ErrorBody, type SuccessBody } from "../../utils/http.js";
import { RateLimiter } from "../../utils/rateLimit.js";
import { verifyToken } from "../auth/verifyToken.js";
import { isBotLevel } from "./bots.js";
import {
  RaceRoom,
  RoomError,
  type FinishedRace,
  type FinishStats,
  type PlayerView,
  type RoomView,
} from "./raceRoom.js";
import { isRaceText, type RaceText } from "./raceText.js";

type Reply = (result: SuccessBody<string> | ErrorBody) => void;

/** Everything a client sends is unchecked, so the arguments are unknown. */
interface ClientEvents {
  "room:create": (text: unknown, reply: unknown) => void;
  "room:join": (code: unknown, reply: unknown) => void;
  "match:find": (nothing: unknown, reply: unknown) => void;
  "room:sit": (wantsSeat: unknown) => void;
  "bot:add": (level: unknown) => void;
  "bot:remove": (playerId: unknown) => void;
  "room:ready": (ready: unknown) => void;
  "room:text": (text: unknown) => void;
  "room:lobby": () => void;
  "race:start": () => void;
  "race:rematch": () => void;
  "race:progress": (progress: unknown) => void;
  "race:finish": (stats: unknown) => void;
}

interface ServerEvents {
  room: (room: RoomView) => void;
  progress: (players: PlayerView[]) => void;
}

interface SocketData {
  user: AuthUser;
  room?: RaceRoom;
}

type RaceSocket = Socket<ClientEvents, ServerEvents, DefaultEventsMap, SocketData>;

const CODE_LENGTH = 5;
const CODE_LETTERS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // no lookalikes
const PROGRESS_INTERVAL_MS = 100;
/** Per person. Also makes guessing room codes hopeless. */
const MAX_ENTERS_PER_MINUTE = 20;
/** Per connection, for everything together. Even very fast typing stays far below. */
const MAX_EVENTS_PER_SECOND = 100;
/** Short texts, so a quick match stays quick. */
const MATCH_TEXTS: RaceText[] = ["words-25", "quote-medium"];

const percent = (value: unknown) =>
  typeof value === "number" && value >= 0 && value <= 100 ? value : 0;

function toFinishStats(value: unknown): FinishStats {
  const v = (typeof value === "object" && value !== null ? value : {}) as Record<string, unknown>;
  const raw = typeof v.raw === "number" && v.raw >= 0 && v.raw <= 1000 ? v.raw : 0;
  return { raw, accuracy: percent(v.accuracy), consistency: percent(v.consistency) };
}

/** Runs the race rooms over Socket.IO. Rooms are lost when the server restarts. */
export function attachRaces(server: HttpServer, saveRace: (race: FinishedRace) => Promise<void>) {
  const io = new Server<ClientEvents, ServerEvents, DefaultEventsMap, SocketData>(server, {
    cors: { origin: env.CLIENT_ORIGINS },
    maxHttpBufferSize: 10_000,
    // Notice a silently lost connection within about 18 seconds, not 45.
    pingInterval: 10_000,
    pingTimeout: 8_000,
  });
  const rooms = new Map<string, RaceRoom>();
  const pendingProgress = new Map<RaceRoom, NodeJS.Timeout>();
  const enters = new RateLimiter(MAX_ENTERS_PER_MINUTE, 60_000);
  const events = new RateLimiter(MAX_EVENTS_PER_SECOND, 1000);

  const sendRoom = (room: RaceRoom) => {
    clearTimeout(pendingProgress.get(room)); // the whole room includes distances
    pendingProgress.delete(room);
    for (const { sockets, view } of room.views()) {
      if (sockets.length) io.to(sockets).emit("room", view);
    }
  };

  /** Groups steps from all players, so fast typing does not flood the room. */
  const sendProgress = (room: RaceRoom) => {
    if (pendingProgress.has(room)) return;
    const timer = setTimeout(() => {
      pendingProgress.delete(room);
      const sockets = room.views().flatMap((v) => v.sockets);
      if (sockets.length) io.to(sockets).emit("progress", room.playerViews());
    }, PROGRESS_INTERVAL_MS);
    pendingProgress.set(room, timer);
  };

  const newCode = (): string => {
    const code = Array.from(
      { length: CODE_LENGTH },
      () => CODE_LETTERS[randomInt(CODE_LETTERS.length)]
    ).join("");
    return rooms.has(code) ? newCode() : code;
  };

  const openRoom = (text: RaceText, open = false): RaceRoom => {
    const room = new RaceRoom(
      newCode(),
      text,
      {
        onChange: sendRoom,
        onProgress: sendProgress,
        onRaceOver: (race) => {
          saveRace(race).catch((err: unknown) => console.error("Could not save a race:", err));
        },
        onEmpty: (empty) => {
          clearTimeout(pendingProgress.get(empty));
          pendingProgress.delete(empty);
          rooms.delete(empty.code);
        },
      },
      open
    );
    rooms.set(room.code, room);
    return room;
  };

  const checkEnters = (socket: RaceSocket) => {
    const wait = enters.take(socket.data.user.id);
    if (wait) throw new RoomError(`That was a lot of rooms. Try again in ${wait} seconds.`);
  };

  const enter = (socket: RaceSocket, room: RaceRoom) => {
    const { user, room: current } = socket.data;
    if (current && current !== room) {
      current.disconnect(user.id, socket.id, true);
      socket.data.room = undefined;
    }
    room.join(user, socket.id);
    socket.data.room = room;
  };

  /** Answers the caller, turning expected problems into a message for the player. */
  const answer = (reply: unknown, action: () => string) => {
    const send: Reply = typeof reply === "function" ? (reply as Reply) : () => {};
    try {
      send(ok(action()));
    } catch (err) {
      if (!(err instanceof RoomError)) console.error("Race room error:", err);
      send(fail(err instanceof RoomError ? err.message : "Something went wrong."));
    }
  };

  io.use(async (socket, next) => {
    const token: unknown = socket.handshake.auth.token;
    try {
      const user = typeof token === "string" ? await verifyToken(token) : null;
      if (!user) return next(new Error("Sign in again to race friends."));
      socket.data.user = user;
      next();
    } catch (err) {
      next(new Error(err instanceof HttpError ? err.message : "Something went wrong."));
    }
  });

  io.on("connection", (socket) => {
    const userId = socket.data.user.id;

    socket.use((_event, next) => {
      if (!events.take(socket.id)) next(); // the rest is dropped
    });

    socket.on("room:create", (text, reply) =>
      answer(reply, () => {
        checkEnters(socket);
        if (!isRaceText(text)) throw new RoomError("Pick a race text first.");
        const room = openRoom(text);
        enter(socket, room);
        return room.code;
      })
    );

    socket.on("room:join", (code, reply) =>
      answer(reply, () => {
        checkEnters(socket);
        const room = typeof code === "string" ? rooms.get(code) : undefined;
        if (!room) throw new RoomError("There is no room with this code. Check it and try again.");
        enter(socket, room);
        return room.code;
      })
    );

    socket.on("match:find", (_nothing, reply) =>
      answer(reply, () => {
        checkEnters(socket);
        const waiting = [...rooms.values()].find((r) => r.hasOpenSeat && r !== socket.data.room);
        const room = waiting ?? openRoom(MATCH_TEXTS[randomInt(MATCH_TEXTS.length)], true);
        enter(socket, room);
        return room.code;
      })
    );

    socket.on("room:sit", (wantsSeat) => socket.data.room?.sit(userId, wantsSeat === true));
    socket.on("bot:add", (level) => {
      if (isBotLevel(level)) socket.data.room?.addBot(userId, level);
    });
    socket.on("bot:remove", (playerId) => {
      if (typeof playerId === "string") socket.data.room?.removeBot(userId, playerId);
    });
    socket.on("room:ready", (ready) => socket.data.room?.setReady(userId, ready === true));
    socket.on("room:text", (text) => {
      if (isRaceText(text)) socket.data.room?.setText(userId, text);
    });
    socket.on("room:lobby", () => socket.data.room?.returnToLobby(userId));
    socket.on("race:start", () => socket.data.room?.start(userId));
    socket.on("race:rematch", () => socket.data.room?.rematch(userId));
    socket.on("race:progress", (progress) => {
      if (Number.isFinite(progress)) socket.data.room?.setProgress(userId, progress as number);
    });
    socket.on("race:finish", (stats) => socket.data.room?.finish(userId, toFinishStats(stats)));

    socket.on("disconnect", (reason) => {
      // The client disconnects itself when the person leaves the room.
      const onPurpose = reason === "client namespace disconnect";
      socket.data.room?.disconnect(userId, socket.id, onPurpose);
    });
  });

  return io;
}
