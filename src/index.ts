import { createServer } from "node:http";
import app from "./app.js";
import { env } from "./config/env.js";
import { prisma } from "./config/prisma.js";
import { saveRace } from "./modules/races/races.repository.js";
import { attachRaces } from "./modules/races/races.socket.js";

const server = createServer(app);
const io = attachRaces(server, saveRace);

server.on("error", (err: NodeJS.ErrnoException) => {
  console.error(
    err.code === "EADDRINUSE"
      ? `Port ${env.PORT} is already in use. Is the server running in another terminal?`
      : err
  );
  process.exit(1);
});

// A failed background task should not end everyone's race.
process.on("unhandledRejection", (reason) => console.error("Unhandled rejection:", reason));

server.listen(env.PORT, () => {
  console.log(`Server running on port ${env.PORT}`);
});

/** Close every connection and the database before exiting. */
async function shutdown(signal: string) {
  console.log(`${signal} received, shutting down`);
  await io.close(); // also closes the HTTP server
  await prisma.$disconnect();
  process.exit(0);
}

process.on("SIGINT", () => void shutdown("SIGINT"));
process.on("SIGTERM", () => void shutdown("SIGTERM"));
