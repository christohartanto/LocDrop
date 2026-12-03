# DIRECT.md: Demo Video Plan

This is the plan for recording the LocDrop demo video. It covers what to show, who says what, the order, and the checklists before and during recording.

## 1. What the graders want, and what that means for us

| Criterion | Weight | What earns the points | How this plan covers it |
|---|---|---|---|
| **Functionality** | 4 | Every core feature visibly works, live, with no cuts that hide failures | Scenes 3–5 run the real app on two phones against AWS, showing each feature and each rule being enforced |
| **Technical depth** | 3 | Explain *why* it is built this way, not just *what* it does | Each feature is paired with the technique behind it (WebSocket + DynamoDB Streams, geohash, conditional transactions), and Scene 6 adds benchmark numbers that prove those techniques work |
| **Clarity** | 2 | The viewer always knows what they are looking at and why | One idea per scene. Say what you are about to do, do it, then say what happened |
| **Fluency** | 1 | Smooth narration, no long silences or fumbling | Scripted lines, rehearsed twice, prepared accounts and notes, one person driving each phone |

**Functionality and technical depth make up 7 of the 10 points.** Spend most of the video on the live app, and explain the technique *while* the feature is on screen, not in a separate lecture.

## 2. Recording setup

### Recommended: live on AWS, two phones, one recording

| What | Device | How it gets into the video |
|---|---|---|
| **Phone A** ("Alice", the writer) | Phone 1 | Mirror to the laptop: iPhone → QuickTime Player (USB, *File → New Movie Recording*, pick the iPhone as camera); Android → `scrcpy` (USB) |
| **Phone B** ("Bob", the reader) | Phone 2 | Mirror the same way to a second laptop, or film both phones with a third phone on a stand above the table |
| **Laptop** | Laptop | Slides (architecture, data model, benchmark charts), VS Code for code snippets, terminal for tests |
| **Recorder** | Laptop | OBS Studio (free) with a layout of *Phone A | Phone B | Laptop*, or Zoom/Teams with screen share and "record to computer" |

Showing **both phones side by side** matters most. The live pop-up only looks impressive if the viewer sees Phone A drop a note and Phone B react within a second.

**Simplest version if mirroring is a hassle:** put both phones flat on a table, film from above with a third phone on a stand, and record laptop scenes (slides, code, benchmarks) separately with screen recording. Join the clips afterwards. Cutting *between scenes* is fine. Don't cut *inside* a feature demo, because "real-time" means the viewer sees it happen.

### Backup: local mode on one laptop

If AWS or the network fails on the day, run everything locally (see README → *Run locally*) and use **two browser windows side by side**: one normal window logged in as `alice`, one private/incognito window logged in as `bob`. Use the **📍 Dev** panel to place both at "Demo center". Everything works the same, including live pop-ups. Say once that it is the local build.

The local build is also the **only** practical way to show the out-of-range rule without walking 150 m on camera (the 📍 Dev panel has a "150 m east (out of range)" preset). The plan uses it for that one moment in Scene 5.

## 3. Who presents what

Each person narrates the part they built. The graders hear three voices, and each explanation comes from the person who knows that part best.

| Person | Scenes | Also drives |
|---|---|---|
| **Eugene** (frontend) | 1 Intro, 3 Core flow (UI side), 4 Groups, 8 Wrap-up | Phone A |
| **Vincent** (backend A) | 2 Architecture, 3 Core flow (live pop-up explanation), 5 Note limit, 7 Deployment | Laptop (slides, terminal) |
| **Wendy** (backend B) | 3 Core flow (reading and first reader), 5 Out of range, 6 Benchmarks | Phone B |

Swap roles freely, but **decide before recording** and write the names into the script below.

## 4. Running order (target about 10 minutes)

Check the course's time limit first. If it is shorter, cut the scenes marked *optional* first.

| # | Scene | Time | On screen | Grading focus |
|---|---|---|---|---|
| 1 | Intro: the idea in one sentence | 0:00–0:40 | Phone A opening screen + title slide | Clarity |
| 2 | Architecture | 0:40–2:00 | Architecture slide | Depth |
| 3 | Core flow: drop → live pop-up → first reader | 2:00–5:00 | Both phones | **Functionality + Depth** |
| 4 | Anonymous notes, groups and group-only notes | 5:00–6:30 | Both phones | Functionality |
| 5 | Rules the server enforces: 5-note limit, recall, 100 m range | 6:30–8:00 | Phone A, then laptop (local) | **Functionality + Depth** |
| 6 | Proof: tests and benchmarks | 8:00–9:15 | Benchmark charts, terminal | **Depth** |
| 7 | Deployment and infrastructure as code *(optional, can merge into 2)* | 9:15–9:45 | `template.yaml`, AWS console | Depth |
| 8 | Wrap-up: limitations and future work | 9:45–10:15 | Title slide | Clarity |

## 5. Script

How to read the script:
- **[SCREEN]** is what the viewer sees.
- **[DO]** is the action to perform.
- **[SAY]** is the narration. Rephrase it in your own words; it doesn't need to be word for word. Knowing the *points* matters more than memorising the sentences.

---

### Scene 1: Intro (Eugene, about 40 s)

**[SCREEN]** Title slide ("LocDrop: Leave a note where you stand. Found only by those who come close."), then Phone A's opening screen.

**[SAY]**
> "Hi, we're Eugene, Vincent and Wendy, and this is LocDrop. LocDrop lets you leave a short note at a real place, and only people standing within 100 metres of it can read it. New notes pop up live on nearby phones. It runs entirely on AWS serverless services, and everything you see today is the real deployed app running on two phones."

> "We'll first show the architecture, then demo every feature live, and finish with the benchmarks that prove our design works under concurrency and at scale."

---

### Scene 2: Architecture (Vincent, about 80 s)

**[SCREEN]** Architecture slide (copy the diagram from the README into a slide, and use larger boxes so it is readable).

**[SAY]**, pointing at each box as you go:
> "The frontend is a React app with a MapLibre map, hosted on AWS Amplify. Amplify gives us HTTPS, which phones require before a website may use GPS."

> "Ordinary requests like login, write note and open note go through an **API Gateway HTTP API** to **11 Lambda functions**, one per action. There are no servers to manage, and we pay per request, about zero dollars a month at our usage."

> "All data lives in **one DynamoDB table**. We chose DynamoDB because it is serverless like Lambda, and it gives us two things we depend on: **conditional transactions**, which enforce our rules safely, and **Streams**, which drive the live pop-ups."

> "For live pop-ups, each phone keeps a **WebSocket** open to a second API Gateway, and reports its location. Whenever a note is created or removed, DynamoDB Streams triggers a **notify** Lambda. It finds connected phones within 100 metres and pushes them a message."

> "The whole stack, 15 Lambdas, two APIs, the table and the hosting, is defined in one AWS SAM template and deployed with a single command."

**Key point for depth:** the frontend never talks to the database directly, and **every rule is checked on the server**.

---

### Scene 3: Core flow (Eugene, Vincent, Wendy, about 3 min). The most important scene

**Before this scene:** both phones logged out on the opening screen, standing next to each other, location allowed.

**3a. Sign up and the live map (Eugene, Phone A; Wendy, Phone B)**

**[DO]** Both: *Create account* (Phone A `alice_demo`, Phone B `bob_demo`). Allow location.

**[SAY]** (Eugene):
> "We each create an account. The password is hashed with bcrypt on the server, and we get back a signed login token. Now the home screen: a tilted street map that follows us, the circle is our 100-metre reading range, and the green **● Live** badge means the WebSocket is connected."

**3b. Drop a note (Eugene, Phone A)**

**[DO]** Phone A: **+ Drop** → type *"Coffee here is great, try the oat latte ☕"* → turn on **Delete after first read 🔥** → **Drop**.

**[SAY]** (Eugene):
> "I'll drop a note right here. Up to 280 characters. I'm turning on 'delete after first read', so only the first person to open it gets to read it. When I press Drop, the server saves it at my GPS position."

**3c. Live pop-up (Vincent explains, Phone B reacts)**

**[DO]** Hold Phone B up to the camera. The **"New note nearby!"** banner appears within about a second, and a 🔥 pin appears. **Don't touch Phone B before the banner shows.**

**[SAY]** (Vincent):
> "Without refreshing, Bob's phone just got a pop-up. What happened: writing the note changed the DynamoDB table. **DynamoDB Streams** fired our **notify** Lambda, which looked up every connected phone within 100 metres and pushed a message over the **WebSocket**. Bob's phone draws the pin. End to end that takes about half a second on AWS. We measured it, and I'll show the numbers later."

> "Notice the pin shows that a note exists, who wrote it and how far away it is, but **not the text**. The text is only sent once you open it."

**3d. Read it: the first-reader rule (Wendy, Phone B)**

**[DO]** Phone B: **See it** → **Read note** → **Read it now** → *"Achievement unlocked: First reader"*. Show both phones: the pin disappears from both maps.

**[SAY]** (Wendy):
> "I'm 'See it' → 'Read note'. Because it's a delete-after-first-read note, the app asks me to confirm. When I press **Read it now**, the server does three checks: am I logged in, am I really within 100 metres (computed on the server from my coordinates, not trusted from the app), and am I allowed to see it."

> "Then one **DynamoDB transaction** marks the note as consumed, *only if it's still active*, and gives Alice her note slot back. If twenty people press Read at the same instant, the condition lets exactly one succeed, and the rest are told someone else got there first. We tested exactly that."

> "And the pin has disappeared from both phones: the same stream → notify → WebSocket path sent a 'note gone' message."

**3e. My notes (Eugene, Phone A)**

**[DO]** Phone A: open **My notes**. Show the note stamped **Read 🔥** and the counter **0 / 5**.

**[SAY]** (Eugene):
> "On Alice's side, My notes shows the note was read, and her active-note counter is back to zero out of five."

---

### Scene 4: Anonymous notes, groups and group-only notes (Eugene + Wendy, about 90 s)

**4a. Anonymous note**

**[DO]** Phone A: **+ Drop** → *"Guess who"* → turn on **Anonymous** → **Drop**. Phone B: the pop-up appears, and the pin shows **?**. Open it: no author shown.

**[SAY]** (Eugene):
> "Notes can be anonymous. The server strips the author's name before sending it to anyone else, so it isn't just hidden in the app."

**4b. Group-only note, invisible to non-members**

**[DO]** Phone A: 👥 (top bar) → **create a group** named *"CSC4160"* → read the **6-character code** aloud. Then **+ Drop** → *"Group meeting spot"* → **Group only** → choose *CSC4160* → **Drop**. Show Phone B: **no pop-up, no pin**.

**[SAY]** (Eugene):
> "Groups let friends share notes privately. I create a group and get a 6-character join code. Now a group-only note… and Bob, who isn't a member, sees nothing. The server filtered it out, both for the map and for the live pop-up."

**4c. Join and see it**

**[DO]** Phone B: 👥 → **Join** → enter the code → back to the map. Within a few seconds the group note's pin appears (the map refreshes on its own; if not, reopen the map). Open it.

**[SAY]** (Wendy):
> "I join with the code. Now that I'm a member, the same note appears on my map and I can open it. Membership is checked on the server every single time a note is listed or opened."

---

### Scene 5: Rules the server enforces (Vincent + Wendy, about 90 s)

**5a. Five-note limit and recall (Vincent narrates, Eugene drives Phone A)**

**Preparation:** Phone A should have 2 active notes after Scene 4 (anonymous + group; the first was consumed). Before recording, **decide whether to drop 3 quick notes live or to pre-drop them**. Live is more convincing, and takes about 30 seconds with short texts like "1", "2", "3".

**[DO]** Phone A: drop notes until **5 / 5**. Try a sixth → error: *"You already have 5 notes out there. Recall one in My notes to drop a new one."* → **My notes** → **Recall** one note → watch it vanish from Phone B → drop the sixth successfully.

**[SAY]** (Vincent):
> "Each person can have at most five active notes. Here's the sixth, and it's refused. This limit is harder than it looks: a simple 'read the count, check it, then write' breaks when many requests arrive together, because they all read the same old count. We put the check *inside* the write: a DynamoDB conditional update, 'add one only if the count is below five', in the same transaction as saving the note. I'll show you the benchmark where the naive version lets 50 notes through."

> "If I recall a note in My notes, the slot frees up, the note vanishes from Bob's map live, and now I can drop again."

**5b. Out of range (Wendy, laptop, local build)**

**[SCREEN]** Laptop, local build, two browser windows (alice / bob), 📍 Dev panel visible.

**[DO]** Window "bob": 📍 Dev → **150 m east (out of range)** → try to open alice's note → message: *"Move a bit closer: this note is 150 m away. You need to be within 100 m."* → switch to **90 m east** → opens fine.

**[SAY]** (Wendy):
> "To show the 100-metre rule without walking across campus on camera, we use our local development build, which has a fake-location panel. This panel doesn't exist in the deployed app. At 150 metres the server refuses; at 90 metres it opens. The distance is computed on the server with the haversine formula, so a modified app can't cheat by just claiming it's close: it would have to send fake coordinates, which is the limit of any browser-based GPS app."

---

### Scene 6: Proof: tests and benchmarks (Wendy + Vincent, about 75 s)

**[SCREEN]** One slide per benchmark with a chart (each `backend/bench/results/*-summary.md` file suggests which chart to draw). Optionally a 5-second clip of `npm test` finishing with all tests passing.

**[SAY]** (Vincent), A-8 chart:
> "A-8: fifty simultaneous write requests from one user, limit five. With our conditional transaction, exactly five succeeded in all 20 runs. With the naive read-then-write version, all fifty got through and the counter was corrupted in every run."

**[SAY]** (Wendy), B-7 chart:
> "B-7: twenty users open the same delete-after-first-read note at the same instant. In all 20 runs, exactly one got the text, nineteen were told it was gone, and the author's slot was released exactly once."

**[SAY]** (Wendy), B-8 chart (log scale):
> "B-8: finding nearby notes. A full table scan reads every note: at 50,000 notes that's 10.5 seconds. We store a **geohash**, a short code for a roughly 150-metre square, and query only our square and its 8 neighbours. That reads about 97 notes instead of 50,000 and takes 35 milliseconds, with identical results. Precision 7 was chosen because a 100-metre circle always fits inside those 9 squares."

**[SAY]** (Vincent), latency:
> "Latency: most endpoints answer in 7 to 37 milliseconds locally. Login is slower on purpose, around 130 milliseconds, because bcrypt is deliberately slow to protect passwords. Live pop-ups arrive in about half a second locally and up to 0.8 seconds on AWS. And getting a GPS fix on the device takes about as long as the whole server lookup."

> "All of this is backed by 98 automated backend tests."

---

### Scene 7: Deployment *(optional)* (Vincent, about 30 s)

**[SCREEN]** `backend/template.yaml` scrolled briefly, then the AWS Lambda console listing the `locdrop-prod` functions.

**[SAY]**
> "Everything is infrastructure as code: one SAM template, deployed with `npm run deploy`. The login-token secret is generated randomly and kept in SSM Parameter Store, never in git. Both APIs are rate-limited to 50 requests per second. Because AWS Academy Learner Lab can't create IAM roles or use CloudFront, our deploy script has a Learner Lab mode that reuses the lab's role and hosts on Amplify."

---

### Scene 8: Wrap-up (Eugene, about 30 s)

**[SCREEN]** Title slide with the live URL.

**[SAY]**
> "To sum up: LocDrop puts notes in real places, delivers them live, and enforces every rule on the server: the 100-metre range, groups, the five-note limit and the first-reader rule, using DynamoDB conditional transactions, geohash queries and a stream-driven WebSocket pipeline."

> "Limitations: it runs on Learner Lab, so it stops when the course ends; GPS indoors can be off by tens of metres; and from mainland China, connections to us-east-1 and the map tiles can be unreliable. That's why we built a radar view as a fallback when map tiles can't load. Next steps would be a permanent AWS account, push notifications when the app is closed, and notes that expire. Thanks for watching!"

## 6. Checklists

### A. Two or three days before

- [ ] Agree on who presents which scene (section 3) and put the names in this file.
- [ ] Make the slides: title, architecture, (optional) data model, one chart each for A-8, B-7, B-8 and latency, and a closing slide with the URL.
- [ ] Test screen mirroring of both phones into the recorder (QuickTime / scrcpy / OBS).
- [ ] Choose the location: outdoors or by a window gives better GPS. Quiet, good light, and a stable network (campus Wi-Fi or a phone hotspot).
- [ ] **Full rehearsal #1** with the timer. Note where it runs long or where someone hesitates.
- [ ] Fix whatever broke, then **full rehearsal #2**.

### B. Day of recording, about 1 hour before

- [ ] AWS Academy → **Start Lab** → copy fresh keys into `~/.aws/credentials`.
- [ ] `npm run lab:wake -- --learner-lab`, then **wait 5 minutes** (live pop-ups need time to catch up).
- [ ] `npm run smoke:aws -- --learner-lab` passes.
- [ ] `npm run smoke:live -- --aws` passes (live pop-ups work in the cloud).
- [ ] Open the live URL on both phones: map loads, **● Live** shows.
- [ ] Do a full dry run of Scene 3 with throwaway accounts, so that you know pop-ups work *right now*.
- [ ] Start the local backup: `npm run db:up`, `npm run db:init`, `npm run seed`, `npm run dev:api`, `npm run dev:web`. Open two browser windows (normal + private) logged in as `alice` / `bob` (password `password123`), and set the 📍 Dev panel for Scene 5b.
- [ ] Optionally pre-run `npm test` so you have the passing output ready to show.

### C. Five minutes before

- [ ] Phones: **Do Not Disturb on**, brightness up, battery > 50 %, font size normal, close other apps.
- [ ] Laptop: notifications off, close unrelated tabs and windows, hide bookmarks bar, zoom VS Code and terminal to at least 150 %.
- [ ] Choose **fresh usernames** (e.g. `alice_demo2`) if you already used `alice_demo` during the dry run.
- [ ] Both phones logged out, on the opening screen, side by side.
- [ ] Microphone check: record 10 seconds and play it back.
- [ ] Slides open on the architecture slide.

### D. While recording

- [ ] Say what you are about to do, do it, then say what happened.
- [ ] **Pause for a second** after each action, so the viewer sees the result before you talk over it.
- [ ] Keep hands out of the way of the phone screens.
- [ ] If something fails: **don't stop**. Say what's happening ("the pop-up is taking longer than usual; that's the connection to us-east-1"), refresh, and carry on. An honest recovery looks better than a hidden cut. If it fails badly, switch to the local backup and say so.

### E. After recording

- [ ] Watch the whole video once at normal speed: is every feature visible, every word audible?
- [ ] Check that every scene in the table in section 4 made it in.
- [ ] Check the length against the course limit.
- [ ] Export at 1080p, and give the file a clear name (e.g. `LocDrop-demo.mp4`).

## 7. Feature coverage checklist

Tick each item off when you watch the final video. Every line is something the graders can count as functionality.

- [ ] Create account / log in
- [ ] Live map with 100 m range ring and **● Live** indicator
- [ ] Drop a note (text, 280-character limit mentioned)
- [ ] Live pop-up on the second phone without refreshing
- [ ] Pin shows existence, author and distance, but not the text
- [ ] Open a note within range
- [ ] Delete after first read: first reader gets it, pin disappears on both phones
- [ ] My notes: status (Read 🔥 / Recalled) and counter
- [ ] Anonymous note (**?** pin, no author)
- [ ] Create group and get a join code
- [ ] Group-only note invisible to non-member
- [ ] Join group with code, then group note visible
- [ ] 5-note limit refused with a clear message
- [ ] Recall a note: it disappears live from the other phone and frees a slot
- [ ] Out-of-range open refused (150 m) vs allowed (90 m)
- [ ] *(If it happens naturally)* Radar fallback when map tiles fail

## 8. If something goes wrong

| Problem | Cause | Fix |
|---|---|---|
| Every action fails / 500 errors | Lab stopped or keys expired | Start Lab, fresh keys, `npm run lab:wake -- --learner-lab` |
| Notes work but no live pop-ups | Stream trigger switched off while lab was stopped | `npm run lab:wake -- --learner-lab`, wait 1–5 min, `npm run smoke:live -- --aws` |
| "Live" badge missing | WebSocket blocked or dropped | Reload the page; try a phone hotspot instead of campus Wi-Fi |
| Map is blank / radar view shows | Map tiles slow or blocked | Fine: say "this is our radar fallback for when map tiles can't load" and continue |
| Pin doesn't appear on Phone B | Phones too far apart, or weak GPS indoors | Stand closer, move to a window, reload |
| AWS unreachable for a long time | us-east-1 connection from China | Switch to the local backup (section 2) and say so on camera |
