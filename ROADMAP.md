# Flipwire Roadmap

A plan for what to build next, in order. Each phase is split into small
steps that can be built and tested one at a time, like the MVP was.

**Legend:** ✅ done · 🔜 next · ⬜ planned · 💡 idea (not committed yet)

---

## Phase 0: MVP ✅
- ✅ Runner with gravity flip on tap / Space
- ✅ Procedural platforms that are always beatable
- ✅ Speed that ramps up over about a minute
- ✅ Score + high score saved on the device
- ✅ Start screen, game over screen, tap to retry
- ✅ Polish: sharp on phones, trail, dust, crash burst, "turn your phone" screen

## Phase 1: Sound ✅
- ✅ Sounds generated with code (no audio files): flip, land, crash, start, every-100 "ding", new best
- ✅ Mute button (start + game over screens) and the **M** key; the setting is remembered

---

## Before Phase 2: a safety net
- ✅ **Set up Git (version control).** It saves a snapshot of the project
  after each step, so if a new feature breaks something we can see exactly
  what changed and roll back. Strongly recommended before big changes
  like Phase 2. Takes a couple of minutes.
- ✅ **Turn the test robot into a saved script.** Run it with `npm test`. Right now I rebuild it
  each time. Saved, it can play 1,000 generated levels in seconds and
  prove every new obstacle type is still beatable.

## Phase 2: Variety & difficulty ⬜
The order matters: the first step is the foundation the others plug into.

1. ✅ **Difficulty level.** One number that rises from 0 to 1 as your score
   climbs. Everything below reads it: how often obstacles appear, how
   tight the flip windows are, and the top speed (which can then go past
   600, re-tested at each new speed).
2. ✅ **Seeded randomness.** The level generator gets a "seed" (a starting
   number), so the same seed always builds the same level. Invisible to
   players, but it's what makes the Daily Challenge and racing friends
   possible later (Phase 4). Much easier to do now than to retrofit.
3. ✅ **Steps up and down on the same lane.** A step *down* is a small drop.
   A step *up* is a **wall**: hit it and you're blocked while the screen
   keeps scrolling. Flip away in time or get pushed off the left edge.
4. ✅ **Spikes.** Short rows of spikes on some platforms. Touch them and it's
   game over. Placed only where they can be avoided, by flipping over them
   or landing past them.
5. ⬜ **Speed boost pads** (Mario Kart style). Glowing arrows on a platform:
   run over one for a short burst of speed, bonus points and a whoosh
   sound. Optional risk/reward: faster means less time to react. Usually
   placed on the safer route.
6. ✅ **Middle lane sections.** (from 400 pts, mint-edged; done before boosts) Every now and then, a third row of platforms
   appears in the middle. Because gravity flips, you can run on **top** of a
   middle platform (gravity down) or **underneath** it (gravity up), so
   flipping from the floor might stop at the middle instead of going all
   the way up. That creates choices and shortcuts.
7. ⬜ **Tune the difficulty curve.** Introduce things one at a time
   (for example: walls from 150 pts, spikes from 300, boosts from 400,
   middle lane from 600), then mix them as the score climbs.

Each step ends with the robot proving levels are still beatable, plus you
testing on your phone.

## Phase 3: Make it a real app (Capacitor) ⬜
1. ⬜ Install Capacitor and create the iOS and Android projects
2. ⬜ App icon and splash screen (drawn in the same clean style)
3. ⬜ Lock to landscape, full screen, hide the status bar
4. ⬜ Native haptics (vibration that works on iPhone too)
5. ⬜ Native storage for high score and settings (swap in `storage.ts`)
6. ⬜ Pause automatically when the app goes to the background, plus a pause button
7. ⬜ Install on your own phone

**What you'll need:**
- iPhone: **Xcode** (free, Mac App Store, large download) and a free Apple ID
  to install on your own phone. Publishing on the App Store costs
  **$99/year** (Apple Developer Program).
- Android: **Android Studio** (free). Publishing on Google Play is a one-time **$25**.

---

## Phase 4: Playing with other people 💡
"Multiplayer" can mean very different amounts of work, so here are the
options from easiest to hardest. Most fun-per-effort is at the top.

| Option | What it is | Needs a server? | Effort |
|---|---|---|---|
| **Daily Challenge** | Everyone gets the same level each day (same seed). Compare scores with friends. | No (sharing by screenshot/text) | Small |
| **Ghost race** | Race a see-through replay of your own best run. | No | Medium |
| **Same-phone 2-player** | Two runners on the same level, one phone: left half of the screen controls player 1, right half player 2. Last one alive wins. | No | Medium |
| **Online leaderboards** | Global and friends' high scores via Game Center (iPhone) / Google Play Games, or your own small backend. | Yes (or Apple/Google's) | Medium |
| **Challenge a friend** | Send a link; your friend plays your exact level against your ghost. | Yes (small) | Medium–large |
| **Live online racing** | Real-time races against strangers or friends. Needs matchmaking, a game server, handling lag and cheating, and ongoing server costs. | Yes (always on) | Large |

**Suggested path:** Daily Challenge → Ghost race → Leaderboards → Challenge a
friend. Each one reuses the last (seeds → recorded runs → online scores), so
nothing is wasted, and you get "playing with friends" early. Live racing is
best left until the game has players who'd use it.

---

## More ideas 💡
**Keep players coming back**
- 💡 Unlockable runner colors and trail styles, earned by score milestones
- 💡 Missions: "flip 50 times in one run", "use 3 boosts", "reach 500 without a boost"
- 💡 Collectible coins along risky routes, spent on cosmetics (no real money)

**Make it feel even better**
- 💡 Near-miss bonus: extra points for flipping at the last possible moment
- 💡 Generated background music whose tempo rises with your speed
- 💡 Color themes that shift every 1,000 points (the world "levels up")
- 💡 Power-ups: shield (survive one hit), slow-motion for 3 seconds

**Friendlier for everyone**
- 💡 First-run tutorial: three gentle prompts instead of a text hint
- 💡 Settings screen: sound volume, vibration on/off, reduced motion (less shake/flashing)
- 💡 Colorblind-friendly check of the palette (spikes vs. platforms vs. boosts)
