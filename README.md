# SwiftKeys backend

The race server for SwiftKeys, a typing practice site. It runs live races for up to four players and saves the results.

The website is in [SwiftKeys](https://github.com/Shahid138/SwiftKeys). Solo typing tests never reach this server; they stay in the player's browser.

## Tech stack

| Tool                   | Used for                | Why                                                                             |
| ---------------------- | ----------------------- | ------------------------------------------------------------------------------- |
| Node.js + TypeScript   | The server              | Same language as the website, and good at many small messages at once           |
| Express 5              | HTTP routes             | Small and well known, and it passes errors from async routes to one handler     |
| Socket.IO              | Live races              | Two-way messages, with reconnecting and replies built in                        |
| PostgreSQL on Supabase | Finished races          | Players, races and results are related data, which suits SQL. Supabase hosts it |
| Prisma                 | Database access         | Typed queries, and table changes are kept as migration files                    |
| firebase-admin         | Checking who is calling | The website signs in with Firebase, so the server checks the same tokens        |
| Vitest + Supertest     | Tests                   | Test the rules, the routes and real socket connections                          |

## How it works

### Who is calling

The website sends a Firebase ID token with each HTTP request and when a socket connects. `verifyToken.ts` checks it against Google's public keys. This only needs the Firebase project id, so there is no secret key to look after.

Other players see a display name, never an email address or account id.

### A race from start to finish

```mermaid
stateDiagram-v2
  [*] --> lobby: room created
  lobby --> countdown: everyone ready, host starts
  countdown --> racing: 3, 2, 1
  countdown --> lobby: only one player left
  racing --> finished: all done or time is up
  finished --> countdown: rematch
  finished --> lobby: back to room
```

- **`raceRoom.ts`** has the rules for one room. It knows nothing about sockets or the database, so tests can run a whole race in milliseconds.
- **`races.socket.ts`** connects players to rooms, checks everything they send, and passes updates on.
- **`races.repository.ts`** saves finished races and reads recent ones.

**Open rooms live in memory**, because progress changes many times a second and is worthless after the race. Only finished races go to the database. This has two effects: restarting the server closes every open room, and the server must run as a single instance.

### Keeping it fair

The server picks the text, starts the clock, works out speed and decides places. It ignores finishes faster than 400 wpm. It does not check each letter, and accuracy, raw speed and consistency come from the player's device, so they are shown but never decide a place.

### When something goes wrong

| Problem                                  | What happens                                                                |
| ---------------------------------------- | --------------------------------------------------------------------------- |
| A player reloads or loses connection     | Their seat is kept for 10 seconds                                           |
| A player stops typing                    | The race ends at a time limit based on 10 wpm, at least 30 seconds          |
| The host leaves                          | The next player becomes host                                                |
| The database is down                     | Races go on. Saving is retried for about 40 seconds, and requests get a 503 |
| Google can't be reached to check a token | A 503, so nobody is wrongly told to sign in again                           |

## API

Every HTTP response is `{ success: true, data }` or `{ success: false, message }`.

| Route                     | Sign-in | Returns                                                           |
| ------------------------- | ------- | ----------------------------------------------------------------- |
| `GET /health`             | No      | Whether the server is up                                          |
| `GET /api/auth/me`        | Yes     | The signed-in user                                                |
| `GET /api/races/recent`   | Yes     | Your last 10 finished races                                       |
| `GET /api/words?count=30` | No      | Random words: 15, 30, 60 or 120. The website doesn't use this now |

| Socket events                           | Sent by | Purpose                                                      |
| --------------------------------------- | ------- | ------------------------------------------------------------ |
| `room:create`, `room:join`              | Player  | Enter a room. The reply is the room code or an error message |
| `room:ready`, `room:text`, `room:lobby` | Player  | Get ready, pick the text (host), go back to the lobby        |
| `race:start`, `race:rematch`            | Player  | Start (host) or race again                                   |
| `race:progress`, `race:finish`          | Player  | Distance from 0 to 1, and the final stats                    |
| `room`                                  | Server  | The whole room, after each change                            |
| `progress`                              | Server  | Everyone's distance, at most 10 times a second               |

## Database

| Table        | Holds                                                              |
| ------------ | ------------------------------------------------------------------ |
| `User`       | People who have been in a saved race. The id is their Firebase uid |
| `Race`       | The text, room code, and start and finish times                    |
| `RaceResult` | One player in one race. `place` is empty if they didn't finish     |

Row level security is on with no policies. This stops Supabase's public API from reading the tables, while this server still can.

## Folders

```
prisma/          Tables and migrations
src/
  index.ts       Starts and stops the server
  app.ts         Express setup
  routes.ts      Lists the API routes
  config/        Environment variables, database connection
  middleware/    Turns errors into responses
  modules/       auth, races, words
  data/          Word list and quotes
```

## Run it locally

You need Node 22 or newer, a Supabase project and a Firebase project.

```bash
npm install
cp .env.example .env       # then fill it in
npx prisma migrate deploy  # creates the tables
npm run dev
```

Check http://localhost:4000/health, then start the website. Run the tests with `npm test`; they need no database.

| Variable              | What it is                                                                                                  |
| --------------------- | ----------------------------------------------------------------------------------------------------------- |
| `PORT`                | Port to listen on. The website expects 4000 in development                                                  |
| `DATABASE_URL`        | Supabase's transaction pooler (port 6543), used by the server                                               |
| `DIRECT_DATABASE_URL` | Used for migrations. If the direct address doesn't work on your network, use the session pooler (port 5432) |
| `FIREBASE_PROJECT_ID` | The Firebase project whose sign-ins are accepted                                                            |
| `CLIENT_ORIGIN`       | Web addresses allowed to call the server, separated by commas. Leave empty in development                   |

## Deploy (Render)

It needs a host that keeps running, because races use a constant connection. Serverless functions won't work.

- **Build:** `npm install --include=dev && npx prisma generate && npm run build`
- **Start:** `npm run start`
- **Health check path:** `/health`
- **Variables:** everything above except `PORT`, which Render sets. Set `CLIENT_ORIGIN` to the website's address, and `NODE_VERSION` to `22`.

After changing the tables, run `npx prisma migrate deploy`. The build does not do it. On Render's free plan the server sleeps when unused, so the first visitor may have to wait and try again.
