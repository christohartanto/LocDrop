# LocDrop

> **Leave a note where you stand. Found only by those who come close.**

Leave short text notes at real-world locations; only people within 100 m can read them. New notes pop up live on nearby phones. CSC4160 Cloud Computing final project.

## Live app

**https://main.d26lfobsto0b1s.amplifyapp.com** (open on any phone; allow location)

Runs on AWS Academy Learner Lab (`us-east-1`), so it only works while the lab is running and stops for good when the course ends. Before a demo: Start Lab → fresh keys in `~/.aws/credentials` → `npm run lab:wake -- --learner-lab` → `npm run smoke:live -- --aws` (see [Deploy](#deploy-to-aws)).

### 1-minute demo (two phones, standing together)

1. **Phone A** and **Phone B:** open the link, *Create account*, allow location. The map shows "● Live".
2. **Phone A:** tap **+ Drop**, write a note, turn on **Delete after first read 🔥**, tap **Drop**.
3. **Phone B:** a **"New note nearby!"** banner pops up and a 🔥 pin appears, without refreshing.
4. **Phone B:** **See it → Read note → Read it now**: *"Achievement unlocked: First reader"*. The pin disappears from both maps.
5. **Phone A:** **My notes** shows the note stamped **Read 🔥**; the counter is back to **0 / 5**.
6. *(Optional)* Groups: Phone A creates a group (👥 in the top bar), Phone B joins with the code; a **Group only** note is visible to members only. Recall a note from **My notes** and it vanishes from Phone B's map.

The server checks distance and permission on every read, so moving away or reading someone else's group note fails even if the phone is tampered with.

## Features

- **Live map** (home screen): tilted street map that follows you, your 100 m range ring, and pins for notes in range (✉ normal, 🔥 delete after first read, **?** anonymous). Falls back to a radar view if map tiles can't load.
- **Write a note** at your current location: up to 280 characters, optionally anonymous, delete-after-first-read, or group only. At most **5 active notes** per person.
- **Open a note**: only within 100 m, checked by the server. A "delete after first read" note goes to exactly one reader.
- **My notes**: status of each note (active, read 🔥, recalled) and **Recall** to take one back.
- **Groups**: create a group, share its 6-character code, join with a code.
- **Live pop-ups**: new notes nearby appear on your phone within about a second; read or recalled notes disappear.

<table>
  <tr>
    <td align="center"><img src="docs/screenshots/redesign/01-opening.png" width="180" alt="Opening screen"><br>Opening screen</td>
    <td align="center"><img src="docs/screenshots/redesign/02-map.png" width="180" alt="Live map"><br>Live map</td>
    <td align="center"><img src="docs/screenshots/live/01-new-note-popup.png" width="180" alt="Live pop-up"><br>Live pop-up</td>
    <td align="center"><img src="docs/screenshots/redesign/03-pin-card.png" width="180" alt="Tap a pin"><br>Tap a pin</td>
  </tr>
  <tr>
    <td align="center"><img src="docs/screenshots/redesign/05-read-it-now.png" width="180" alt="Read it now?"><br>"Read it now?"</td>
    <td align="center"><img src="docs/screenshots/redesign/06-first-reader.png" width="180" alt="First reader"><br>First reader</td>
    <td align="center"><img src="docs/screenshots/groups/03-compose-group-only.png" width="180" alt="Drop a note"><br>Drop a note</td>
    <td align="center"><img src="docs/screenshots/redesign/09-your-drops.png" width="180" alt="My notes"><br>My notes</td>
  </tr>
  <tr>
    <td align="center"><img src="docs/screenshots/groups/02-groups.png" width="180" alt="Groups"><br>Groups</td>
    <td align="center"><img src="docs/screenshots/redesign/04-in-range-list.png" width="180" alt="Notes in range"><br>Notes in range</td>
    <td align="center"><img src="docs/screenshots/redesign/10-radar-fallback.png" width="180" alt="Radar fallback"><br>Radar fallback</td>
    <td></td>
  </tr>
</table>

Map data © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors, served by [OpenFreeMap](https://openfreemap.org), drawn with [MapLibre GL JS](https://maplibre.org).

## Architecture

```
Phone browser
  │ HTTPS                          │ WebSocket (wss)
  ▼                                ▼
Amplify Hosting (web app)    API Gateway WebSocket API ── connect / location / disconnect Lambdas
  │                                ▲                                   │
  │ HTTPS                          │ note_nearby / note_gone           ▼
  ▼                                │                          ┌──────────────────┐
API Gateway HTTP API ── 11 Lambdas ┼─────────────────────────▶│  DynamoDB table  │
                                   │                          └────────┬─────────┘
                                   └──── notify Lambda ◀── DynamoDB Stream (note changes)
```

- **Frontend:** React + Vite + TypeScript, MapLibre GL JS; hosted on **AWS Amplify Hosting** (HTTPS, which phones need for GPS). The template can host it on S3 + CloudFront instead.
- **Backend:** 15 **AWS Lambda** functions (Node.js 22, TypeScript): 11 behind an **API Gateway HTTP API**, 3 for the **WebSocket API**, and `notify`, triggered by **DynamoDB Streams** whenever a note appears or disappears. Both APIs are rate-limited.
- **Database:** one **DynamoDB** table (on-demand). A geohash index finds nearby notes by querying 9 cells; conditional writes and transactions enforce the 5-note limit and the first-reader rule. Details: [`docs/data-model.md`](docs/data-model.md).
- **Secrets:** the login-token secret is random, stored in **SSM Parameter Store**, never in git.
- **Infrastructure as code:** everything is in [`backend/template.yaml`](backend/template.yaml) (AWS SAM), deployed with one command.
- **Local development:** an Express server runs the same Lambda handlers, with DynamoDB Local in Docker; it also serves the WebSocket and reads DynamoDB Local's stream.

Settings (`backend/src/shared/config.ts`): max 5 active notes per person, 100 m read radius, 280-character notes.

API contract: [`api.md`](api.md).

## Repository layout

```
├── api.md                 API contract (HTTP + WebSocket)
├── docs/                  DEPLOY.md, data-model.md, screenshots
├── frontend/src/          pages/, map/, live/ (pop-ups), api/, components/, dev/ (fake-location panel, dev only)
└── backend/
    ├── template.yaml      all AWS resources
    ├── src/               auth/, groups/, notes-write/, slots/, notes-read/, notes-lifecycle/, realtime/, shared/, local/
    ├── scripts/           table setup, seed, deploy, smoke tests, lab:wake
    ├── tests/             Vitest (needs DynamoDB Local)
    └── bench/             benchmarks; results in bench/results/
```

## Run locally

Needs Node.js 22+ and Docker Desktop.

```powershell
npm run setup            # install backend + frontend packages
npm run db:up            # DynamoDB Local in Docker
npm run db:init          # create the table
npm run seed             # demo users alice / bob / carol (password "password123") + notes

npm run dev:api          # terminal 1: API (and WebSocket) on http://localhost:3000
npm run dev:web          # terminal 2: app on http://localhost:5173

npm test                 # backend tests
npm run smoke            # every route answers (API must be running)
npm run smoke:live       # live pop-ups end to end (API must be running)
```

DynamoDB Local keeps data in memory: after restarting Docker, run `npm run db:init` and `npm run seed` again. In `npm run dev`, a **📍 Dev** panel fakes your location.

**On a phone:** run `npm run dev:api` and `npm run dev:web:phone`, then open the `https://<laptop Wi-Fi IP>:5173` address Vite prints, on a phone on the same Wi-Fi (accept the self-signed certificate warning). Vite forwards `/api` and the WebSocket to the laptop. If campus Wi-Fi blocks phone-to-laptop traffic, use the phone's hotspot.

## Deploy to AWS

```powershell
npm run deploy -- --learner-lab          # backend + web app (us-east-1, LabRole, Amplify)
npm run smoke:aws -- --learner-lab       # every endpoint in the cloud
npm run smoke:live -- --aws              # live pop-ups in the cloud
```

Full guide, including Learner Lab quirks: [`docs/DEPLOY.md`](docs/DEPLOY.md).

## Tests and benchmarks

98 backend tests (Vitest, against DynamoDB Local). Benchmarks write a CSV and a ready-to-paste summary to [`backend/bench/results/`](backend/bench/results/) (run with the local API up, except B-8):

| Benchmark | Command | Result |
|---|---|---|
| A-8: 50 simultaneous writes, N = 5 | `npm run bench:a8` | Conditional transaction: exactly 5 succeed in 20/20 runs. Naive read-then-write: 50 succeed, counter corrupted in 20/20 runs |
| B-7: 20 simultaneous opens of a first-reader note | `npm run bench:b7` | Exactly 1 reader gets the text and the slot is released once, 20/20 runs |
| B-8: nearby lookup, geohash vs full scan | `npm run bench:b8` | At 50,000 notes: geohash p50 35 ms (97 items read) vs scan 10.5 s (50,000 items); identical results |
| L-1: latency per endpoint + live pop-ups | `npm run bench:latency` | Most endpoints 7–37 ms p50 locally; register/login ~130 ms (bcrypt); pop-ups ≈ 0.43 s locally, ≈ 0.45–0.8 s on AWS |

## Decisions and open questions

**Decided:** groups use 6-character join codes; "delete after first read" is optional per note; one 100 m radius for every note; pins show that a note exists (author, distance) but never its text before opening; hosted on AWS Academy Learner Lab for the course (our other AWS account's organization blocks Lambda).

**Still open:** which personal AWS account hosts LocDrop after the course (same template, without `--learner-lab`), and whether to buy a custom domain.

**Known risks:** from mainland China, connections to AWS `us-east-1` sometimes drop for a few minutes, and OpenFreeMap tiles may be slow or blocked (the app then shows the radar). Test right before a demo.

## Team

| Who | Built |
|---|---|
| **Eugene** | Frontend: all screens, live map and radar, groups screen, live pop-ups in the app |
| **Vincent** | Backend part A: accounts and login, groups, writing notes, the 5-note limit, live pop-ups (WebSocket + `notify`), AWS deployment; benchmarks A-8 and L-1 |
| **Wendy** | Backend part B: nearby notes, opening notes, the first-reader rule, recall, permission checks; benchmarks B-7 and B-8; repository |
