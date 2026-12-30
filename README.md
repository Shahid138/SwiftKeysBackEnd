# SwiftKeys backend

The server for SwiftKeys, a typing practice site. It runs live races for up to eight players with people watching, keeps typing history the same on all of a person's devices, scores the daily challenge, and holds profiles and friends.

The website is in [SwiftKeys](https://github.com/Shahid138/SwiftKeys). Solo typing tests of guests and signed-out people never reach this server; they stay in the browser.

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

### Seats and watching

A room for friends has eight seats. Someone who opens the link during a race, or when every seat is taken, watches instead. Before the next race they get a free seat, unless they chose to just watch. When every player leaves, the room goes to the people watching.

### Bots and quick match

The host can add bots to a room, and `bots.ts` moves them at about 30, 50 or 80 wpm. A person who joins a full room takes a bot's seat. The race ends when every person is done, so nobody waits for a bot. Bots have no account: only their names are saved, with the race.

A quick match room is open to anyone and has no host. It starts 10 seconds after the first player joins, or at once when its four seats are taken, and bots fill it up to three.

### History sync

A device sends the tests this server does not have, with the time of its last visit, and gets back what is new. Repeating a request is harmless. Deleting the history stores the moment of deletion, so a device that was offline can't bring old tests back.

### Daily challenge

The date is the seed for the text, so nothing has to be stored or scheduled. The score comes from the key presses, checked against this server's clock: it refuses runs that are faster than 300 wpm, longer than the time that has passed, or too even for a person. If the claimed time is more than 2 seconds too short, this server's clock counts instead. This stops made-up scores, but not a program that types like a person. Running attempts live in memory, like rooms.

### Profiles and friends

A profile is private until the person picks a handle. Then `/u/their-handle` shows their display name, numbers and badges to anyone, but never their account id or email address. `badges.ts` works the badges out from saved tests, races and daily scores each time, so they are not stored.

There is one row per pair of friends. Asking someone who already asked you accepts their request. Making a profile private removes its friends, because friends know each other by handle.

### Limits

`rateLimit.ts` counts requests per minute in memory: 600 per address for everything, and less per account for sync, daily runs and friend requests. Races allow 20 rooms a minute, which also makes guessing room codes hopeless, and 100 messages a second. Someone over a limit gets a 429 or a message.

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

| Route                                  | Sign-in  | Returns                                                           |
| -------------------------------------- | -------- | ----------------------------------------------------------------- |
| `GET /health`                          | No       | Whether the server is up                                          |
| `GET /api/auth/me`                     | Yes      | The signed-in user                                                |
| `GET /api/races/recent`                | Yes      | Your last 10 finished races                                       |
| `POST /api/results/sync`               | Account  | Tests from your other devices, and tests per day                  |
| `GET /api/daily`                       | Optional | Today's text and leaderboard                                      |
| `POST /api/daily/start`                | Account  | The text, and starts the clock                                    |
| `POST /api/daily/finish`               | Account  | Your score and the leaderboard                                    |
| `GET /api/profiles/me`                 | Account  | Your numbers, badges, friends and requests                        |
| `PUT /api/profiles/me`                 | Account  | Picks a handle, which makes the profile public                    |
| `DELETE /api/profiles/me`              | Account  | Makes the profile private and removes friends                     |
| `GET /api/profiles/:handle`            | Optional | Someone's public profile                                          |
| `POST /api/profiles/friends`           | Account  | Asks someone to be friends, or accepts                            |
| `DELETE /api/profiles/friends/:handle` | Account  | Unfriends, declines or takes a request back                       |
| `GET /api/words?count=30`              | No       | Random words: 15, 30, 60 or 120. The website doesn't use this now |

| Socket events                           | Sent by | Purpose                                                      |
| --------------------------------------- | ------- | ------------------------------------------------------------ |
| `room:create`, `room:join`              | Player  | Enter a room. The reply is the room code or an error message |
| `match:find`                            | Player  | Enter a quick match. The reply is the room code              |
| `room:sit`                              | Player  | Take a seat, or watch                                        |
| `bot:add`, `bot:remove`                 | Player  | Add a bot by level, or remove one (host)                     |
| `room:ready`, `room:text`, `room:lobby` | Player  | Get ready, pick the text (host), go back to the lobby        |
| `race:start`, `race:rematch`            | Player  | Start (host) or race again                                   |
| `race:progress`, `race:finish`          | Player  | Distance from 0 to 1, and the final stats                    |
| `room`                                  | Server  | The whole room, after each change                            |
| `progress`                              | Server  | Everyone's distance, at most 10 times a second               |

## Database

| Table         | Holds                                                                       |
| ------------- | --------------------------------------------------------------------------- |
| `User`        | People with a saved race, test or daily score. The id is their Firebase uid |
| `Race`        | The text, room code, and start and finish times                             |
| `RaceResult`  | One player in one race. `place` is empty if they didn't finish              |
| `TestResult`  | A typing test, copied from the person's device                              |
| `DailyResult` | Someone's best run of one daily challenge                                   |
| `Profile`     | The handle of someone whose profile is public                               |
| `Friendship`  | Two people who are friends, or a request that is not answered               |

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
  modules/       auth, daily, profiles, races, results, users, words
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
| `TRUST_PROXY`         | How many proxies are in front of the server, for limits per address. Leave empty in development             |

## Deploy (Render)

It needs a host that keeps running, because races use a constant connection. Serverless functions won't work.

- **Build:** `npm install --include=dev && npx prisma generate && npm run build`
- **Start:** `npm run start`
- **Health check path:** `/health`
- **Variables:** everything above except `PORT`, which Render sets. Set `CLIENT_ORIGIN` to the website's address, and `NODE_VERSION` to `22`. For `TRUST_PROXY`, start once without it: the log says which number to use. Until then the limits per address are off.

After changing the tables, run `npx prisma migrate deploy` before the new version goes live. The build does not do it. On Render's free plan the server sleeps when unused, so the first visitor may have to wait and try again.
