# Flipwire Product Roadmap

Flipwire is live at **https://jcsnguyen01.github.io/flipwire/** and friends
are playing it. This roadmap groups ideas into phases by **goal**: each phase
answers one question about the game. Phases are in a suggested order, but
you can pull any idea forward.

**Legend:** ✅ done · 🔜 suggested next · ⬜ planned · ⏸️ on hold · 💡 idea
**Size:** **S** = one short session · **M** = a few small steps · **L** = several sessions

---

## ✅ Done so far
- **MVP:** tap/Space to flip gravity, always-beatable random levels, rising
  speed, score + saved best, start and game over screens, polish (trail,
  dust, crash effects, sharp on phones, "turn your phone" screen)
- **Sound:** code-generated effects and music that speeds up with you, mute button + **M** key
- **Safety net:** Git, automated tests (a robot plays 900+ levels to prove
  they're beatable)
- **Variety:** difficulty that rises with score, seeded levels, steps down,
  walls (from 150 pts), three-row middle sections (from 200), spikes (from 300),
  swinging lifts over spike pits (from 450), moving gates (from 600),
  no-flip zones (from 350), crumbling platforms (from 250), tunnels (from 500), four world themes (a new one every 500 pts)
- **Online:** public on GitHub, auto-deploys to GitHub Pages after tests pass
- **Friendlier:** link preview + icons, Share your score, Pause

---

## Phase 1: First impressions 🔜
*Goal: a friend who opens the link for the first time gets it, enjoys it and
shares it.* These are mostly small, and they matter most right now because
new people are trying the game.

| | Idea | Size | Why |
|---|---|---|---|
| ✅ | **Nice link preview** (+ icon for the browser tab and home screen) | S | When you text the link, show a picture and "Flipwire: tap to flip gravity" instead of a bare URL. More friends tap it. |
| ⏸️ | **First-run tutorial** | S | On hold: the game explains itself for now. Already built and saved on the `idea/tutorial` branch (tips for flip, walls, middle platforms, spikes), ready if new players get stuck. |
| ✅ | **Share your score** | S | A "Share" button on game over: *"I scored 1,234 in Flipwire. Beat me!"* plus the link. Uses the phone's own share menu. |
| ✅ | **Pause** | S | A pause button, and auto-pause when you switch apps or get a text. Today a notification can cost you a run. |
| ⬜ | **Add to Home Screen + works offline** | M | An icon on the phone's home screen, opens full screen and plays without internet (a "PWA"). Almost an app, without the app store. |
| ✅ | **Update the deploy tools** | S | Clears the Node.js 20 warning in GitHub Actions. Housekeeping. |

## Phase 2: More variety and challenge
*Goal: runs stay surprising, and good players have something to master.*
(Speed boosts are **not** in solo mode: they belong to Race mode in Phase 3.)

| | Idea | Size | Why |
|---|---|---|---|
| ⏸️ | **Tune the difficulty curve** | M | Play-test with friends, then adjust when each obstacle starts and how fast it ramps. |
| ⏸️ | **Near-miss bonus** | S | Extra points and a sound for flipping at the last possible moment. Rewards skill and risk. |
| ✅ | **Lifts and gates** (lifts from 450 pts, gates from 600) | M | Lifts swing big, out of reach and down into spike pits; gates sweep across your flip. The level designer test-flies every flip so each one stays fair. |
| ✅ | **Crumbling platforms** (from 250 pts) | M | Cracked platforms shake and fall about a second after you land, so you can't wait around. |
| ✅ | **No-flip zones** (from 350 pts) | S | A frosted band with padlocks where flipping is locked. It sits before the danger at the end of your platform, so you must flip before you enter. |
| ✅ | **Tunnels** (from 500 pts) | M | Floor and ceiling close in, leaving a tight gap. Quick, precise flips back and forth. |
| ✅ | **World themes** | M | Every 500 points the world changes: Night → Neon → Sunset → Deep Sea, then round again. You see the new colors coming; danger stays pink. |
| ✅ | **Music that speeds up** | M | A code-made beat: its tempo follows your speed (96 → 140 BPM), hi-hats and a sparkly melody join as you speed up, and each world has its own chords. |
| 💡 | **New background look** | M | Redesign the background (beyond the dots), e.g. layered scenery per world. Ideas to be decided. |

## Phase 3: Play with friends
*Goal: friends compete with each other, not just alongside each other.*
Built in this order; each step reuses the one before.

| | Idea | Size | Server? | Why |
|---|---|---|---|---|
| ⬜ | **Challenge link** | S–M | No | "Beat my 1,234 on this exact level": the link carries the level's seed and your score. Possible today because of seeds. |
| ⬜ | **Race mode: rules and boosts, tried on one screen** | M | No | A second version of the game for racing. Prototype it with 2 players on one phone/laptop first (left half vs right half of the screen), so the rules can be tuned before anything goes online. |
| ⬜ | **Party race online** | L | Yes (live) | Send a **party link**; friends who open it join the same race on the same level. Last one standing wins. |
| 💡 | **Ghost race** | M | No | Race a see-through replay of your own best run (or a friend's). |
| 💡 | **Friends leaderboard** | M–L | Yes (small) | Everyone's best solo and race results in one list. |

### Race mode: how it's different from solo
- **Same level for everyone** (same seed), all runners on screen together,
  each in their own color.
- **The screen follows the leader.** Fall too far behind and the left edge
  pushes you out. Hit a wall, spikes or fall, and you're out too.
- **Last one standing wins.** A short round, then a results screen and "Race again".
- **Speed boost pads live here.** Mario Kart-style arrows on the platforms.
  In solo they'd only make things harder, but in a race a boost pushes you
  ahead and drags the screen forward, putting pressure on everyone behind.
  Usually on the riskier route, so grabbing one is a choice.
- **Online party:** one player taps "Create party" and shares the link (or a
  4-letter code); friends open it and appear in a lobby; the host taps Start.
  Needs a small live server to pass runner positions between phones many
  times a second. Free or cheap hosted services exist for this, and we'd
  pick one when we get there.

## Phase 4: Reasons to come back
*Goal: players return tomorrow, not just today.*

| | Idea | Size | Why |
|---|---|---|---|
| ⬜ | **Daily Challenge** | M | Everyone gets the same level each day (seeds already make this possible). Compare scores with friends. |
| ⬜ | **Stats screen** | S | Total runs, flips, distance, best streak. People love their own numbers. |
| 💡 | **Missions** | M | "Flip 50 times in one run", "Reach 500 without touching a middle platform". Small goals beyond high score. |
| 💡 | **Unlockable looks** | M | Runner colors and trail styles earned at score milestones. |
| 💡 | **Coins on risky routes** | M | Collect them to spend on looks (never real money). Adds a risk/reward choice. |

## Phase 5: A real app
*Goal: Flipwire on the App Store and Google Play.*

| | Idea | Size | Why |
|---|---|---|---|
| ⬜ | **Wrap with Capacitor** | M | Turns the web game into iPhone and Android apps. |
| ⬜ | **Icon, splash screen, landscape lock, full screen** | S | Feels like a real app from the moment it opens. |
| ⬜ | **Native vibration and storage** | S | Vibration that works on iPhone too; scores stored safely. |
| ⬜ | **Install on your own phone** | S | Free with Xcode (iPhone) or Android Studio. |
| 💡 | **Publish to the stores** | M | Apple: $99/year. Google Play: $25 one time. Needs screenshots, a description and a privacy note. |
| 💡 | **Game Center / Play Games leaderboards** | M | Apple's and Google's built-in leaderboards and achievements. |

## Phase 6: Learn from players
*Goal: decide what to build next from what players actually do.*

| | Idea | Size | Why |
|---|---|---|---|
| 💡 | **Feedback button** | S | A link on the start screen to a simple form ("What should we add?"). |
| 💡 | **Privacy-friendly stats** | M | Anonymous counts like "where do most runs end?" to find the parts that feel unfair. No personal data. |
| 💡 | **Settings screen** | S | Volume, vibration on/off, reduced motion (less shake and flashing). |
| 💡 | **Colorblind check** | S | Make sure spikes, walls, middle platforms and boosts are told apart by shape too, not only color. |

---

## How to pick what's next
A good rule: **finish Phase 1 first.** It's small, and it makes the link you
already shared work better for every new friend. After that, choose by what
you want more of: *more fun to play* (Phase 2), *more competition*
(Phase 3) or *more reasons to return* (Phase 4). The **Challenge link** in
Phase 3 is a great early pick: small, no server needed, and very shareable.

Every feature still follows the same routine: build in small steps, prove
with the test robot that levels stay beatable, try it on your phone, then
push it live.
