import { createServer, type Server as HttpServer } from "node:http";
import type { AddressInfo } from "node:net";
import { io as connect, type Socket } from "socket.io-client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { RoomView } from "./raceRoom.js";
import { attachRaces } from "./races.socket.js";

vi.mock("../auth/verifyToken.js", () => ({
  verifyToken: async (token: string) =>
    token === "bad" ? null : { id: token, name: token, isGuest: true },
}));

let server: HttpServer;
let io: ReturnType<typeof attachRaces>;
let clients: Socket[];

const client = (token: string) => {
  const { port } = server.address() as AddressInfo;
  const socket = connect(`http://localhost:${port}`, { auth: { token }, forceNew: true });
  clients.push(socket);
  return socket;
};
const roomWhere = (socket: Socket, test: (room: RoomView) => boolean) =>
  new Promise<RoomView>((resolve) => {
    socket.on("room", (room: RoomView) => test(room) && resolve(room));
  });

beforeEach(async () => {
  clients = [];
  server = createServer();
  io = attachRaces(server, async () => {});
  await new Promise<void>((resolve) => server.listen(0, resolve));
});
afterEach(async () => {
  clients.forEach((c) => c.disconnect());
  await io.close();
});

it("refuses a connection without a valid sign-in", async () => {
  const error = await new Promise<Error>((resolve) => client("bad").on("connect_error", resolve));
  expect(error.message).toBe("Sign in again to race friends.");
});

it("lets two people meet in a room and start together", async () => {
  const [ann, ben] = [client("ann"), client("ben")];
  const created = await ann.emitWithAck("room:create", "quote-short");
  expect(created).toEqual({ success: true, data: expect.stringMatching(/^[A-Z2-9]{5}$/) });

  const racing = Promise.all([ann, ben].map((s) => roomWhere(s, (r) => r.phase === "racing")));
  const allReady = roomWhere(ann, (r) => r.players.length === 2 && r.players.every((p) => p.ready));
  expect(await ben.emitWithAck("room:join", created.data)).toEqual(created);
  ann.emit("room:ready", true);
  ben.emit("room:ready", true);
  await allReady;
  ann.emit("race:start");

  const [a, b] = await racing;
  expect(a.words).toEqual(b.words);
  expect(a.youId).not.toBe(b.youId);

  const progress = new Promise((resolve) => ann.on("progress", resolve));
  ben.emit("race:progress", 0.4);
  expect(await progress).toContainEqual(expect.objectContaining({ name: "ben", progress: 0.4 }));
});

it("answers bad requests with a message and survives nonsense", async () => {
  const ann = client("ann");
  expect(await ann.emitWithAck("room:join", "ZZZZZ")).toMatchObject({ success: false });
  expect(await ann.emitWithAck("room:create", { evil: true })).toMatchObject({ success: false });
  ann.emit("room:create"); // no text and no reply function
  ann.emit("race:finish", null);
  ann.emit("race:progress", "fast");
  expect(await ann.emitWithAck("room:create", "words-25")).toMatchObject({ success: true });
});

it("puts people who ask for a quick match in the same room", async () => {
  const [ann, ben] = [client("ann"), client("ben")];
  const found = await ann.emitWithAck("match:find", null);
  expect(found.success).toBe(true);
  expect(await ben.emitWithAck("match:find", null)).toEqual(found);
  // A private room is never handed out.
  const cat = client("cat");
  const own = await cat.emitWithAck("room:create", "words-25");
  expect(await client("dan").emitWithAck("match:find", null)).not.toEqual(own);
});

it("adds a bot to race alone", async () => {
  const ann = client("ann");
  await ann.emitWithAck("room:create", "words-25");
  const joined = roomWhere(ann, (r) => r.players.length === 2);
  ann.emit("bot:add", "impossible");
  ann.emit("bot:add", "medium");
  expect((await joined).players[1]).toMatchObject({ bot: true, ready: true });
});

it("stops someone who keeps guessing room codes", async () => {
  const ann = client("ann");
  for (let i = 0; i < 20; i++) await ann.emitWithAck("room:join", "ZZZZZ");
  const reply = await ann.emitWithAck("room:create", "words-25");
  expect(reply).toMatchObject({ success: false, message: expect.stringMatching(/Try again in/) });
  // Everyone else can go on.
  expect(await client("ben").emitWithAck("room:create", "words-25")).toMatchObject({
    success: true,
  });
});
