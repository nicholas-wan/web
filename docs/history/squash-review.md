# Desktop squash and homepage motion review

23 December 2026 · Desktop gameplay and interaction review

## Contact and recovery

23 December 2026 · Second review · [Play on localhost](http://localhost:4796/index#squash) · [Paired playback](http://localhost:4796/compare#serve)

| Check | What went wrong | What to watch |
| --- | --- | --- |
| [Next serve](http://localhost:4796/compare#serve) | A tap during the walk after a point disappeared. A held direction could change boxes at the end of the walk. | After 550 ms the server can enter a new choice. L then J queues a single length serve after the 2.45 s break. The point stays legible. A let preserves the box. |
| [Volley](http://localhost:4796/compare#volley) | Amber prepared for the bounce even when taking the ball early. The drawn stance could jump a metre in one frame. | Step through the contact. The feet and racket prepare for the interception. Drawing limits have no effect on court position or legal reach. |
| [Late return](http://localhost:4796/compare#chase) | Even an unreachable ball produced a red target and a ready call. | The forecast moves copies of both players through the rally checks. It accounts for fatigue, obstruction and the final step on a soft shot. A chase continues without a target if no strike is predicted. |
| [Third lob](http://localhost:4796/compare#lob) | Repeated high lobs led to long exchanges of routine length. | The bot takes a high ball early if balanced. In this example it takes a risk, catches the tin and loses the point. It uses a more conservative volley farther back. |

The referee also checks each segment of the ball path up to the first front wall impact. The old check could miss a glancing stroke between 10 ms samples. Unit cases cover a low graze, a clear high ball, and ascending and descending crossings of the 1.9 m cutoff.

**Forecast measurements.** Nine simulated matches per build used seeds 1731 through 2395 in steps of 83, rotating Club, Competitive and Pro. The script tapped a random shot 300–850 ms after the bot hit and sometimes aimed left or right. Each prediction was compared with a launch from the real contact using the actual stretch and no random error. The comparison requires an available pre-contact frame and two valid first bounces. A changed decision can alter later rallies, so the sample counts differ.

| Measure | First review | Second review |
| --- | ---: | ---: |
| Predicted landing more than 25 cm off at 60 fps | 107 of 549 | 0 of 524 |
| Misses with a false landing target at 60 fps | 38 of 38 | 0 of 37 |
| Largest one-frame stance change at 60 fps, metres | 1.00 | 0.16 |
| Predicted landing more than 25 cm off at variable 8–50 ms frames | 104 of 606 | 1 of 544 |
| Misses with a false landing target at variable frame times | 36 of 36 | 0 of 36 |

The remaining variable-rate outlier was a crosscourt return 1.2 m off. The guide estimates future contact using the latest frame time. Swing error and the exact timing of later frames still affect the outcome.

**Balance.** Repeating the 132-match protocol below, the varied player won 6, 6 and 1 of six matches on Club, Competitive and Pro. Random taps won 6, 1 and 0. These counts were unchanged. Holding only L won none of the 18 games on either build. Its longest rally fell from 51 to 50 shots on Club, 74 to 36 on Competitive and 58 to 25 on Pro. The bot can still make errors on an attack. The sample measures scripted play.

**Verification.** Windows PowerShell 5.1 checked 18 generated pages and Photo Detective. All 53 squash unit cases passed. The local checkout passed 88 unit and 383 Chromium checks. Headless Chrome opened the working game and all four comparisons. The game script measured 53,177 bytes against the 54,272 byte budget. Verify with the README build and test commands, including the browser checks in `hero-squash.spec.cjs`.

The release combines local game commits `69b1e55f` and `e255e0bf` on top of `22fc02cb`. Its base includes newer tests and excludes three unrelated local homepage commits, so its suite totals differ. The clean publishing build passed 90 unit and 379 Chromium checks. The generated squash module matches the localhost preview byte for byte.

## Serve and rally review

23 December 2026 · [Working game](http://localhost:4786/index#squash) · [Matched playback](http://localhost:4786/compare#box)

| What to check | Previous behaviour | Revised behaviour |
| --- | --- | --- |
| [Switch boxes](http://localhost:4786/compare#box) | A then J during the walk dropped the serve. The ball jumped ahead of the player. | The box lights, the player carries the ball and serves once on arrival. |
| [Queue a return](http://localhost:4786/compare#queue) | The keys stayed dark before the bot hit. An early direction could disappear. | K then J then A shows the current selection immediately and keeps the left aim. The seeded opening plays a crosscourt. |
| [Drop](http://localhost:4786/compare#drop) and [lob](http://localhost:4786/compare#lob) | The power ring filled with no change to either launch. | Holding K adds pace and length. Holding L trades height for depth. The diamond follows the charged shot. |
| [Let the return bounce twice](http://localhost:4786/compare#miss) | The ring tracked the ball without showing how much time remained. | An arc drains between bounces. On Club the break gives a suggestion based on the miss. |
| [Game over](http://localhost:4786/compare#result) | Only aggregate winners and errors were visible. | Both seeded matches ended 11–5. The shot table showed six drive winners, two boast winners and one drop winner. The totals exclude strokes awarded for interference. |

Pause used to clear a buffered choice and could continue charging a released key on resume. A pause now keeps the choice and freezes the charge. The previous winner still serves after changing difficulty on a rematch. The obstruction check at the second bounce now follows the same no-let rule on a return of serve as the swing check.

**Local measurements.** From x 1.2, height 0.6 and depth 3.6 metres, aimed left without random error, a tap and full hold on K travelled at 33 and 40 km/h. The first bounce moved from 1.06 to 1.44 m off the front wall. L went from 70 to 74 km/h and landed 1.38 and 0.94 m from the back glass. These are game measurements at one starting position.

The simulator played 132 matches per version at 40 updates per second. Each style ran six seeds starting at 1731 and increasing by 83, with a 400–700 ms delay before each return. The varied player held straight drives, played a boast every third length opportunity, answered a boast with a drop and a drop with a lob. The other runs tapped random keys, followed Club advice or held one shot throughout. These are tuning checks with scripted players.

| Games won before and after | Club | Competitive | Pro |
| --- | --- | --- | --- |
| Varied | 6 → 6 | 6 → 6 | 1 → 1 |
| Random taps | 6 → 6 | 1 → 1 | 0 → 0 |
| Coach | 6 → 6 | — | — |
| Held drive only | 1 → 1 | 0 → 0 | 0 → 0 |
| Held drop, lob, kill or boast only, six games each | 0 → 0 | 0 → 0 | 0 → 0 |

Club remains forgiving. Repeating lobs can still produce long rallies. The longest in the revised sample reached 74 shots. The shot table groups all serves and counts a volley under its chosen stroke. A let awards no winner or error.

Run the README's Windows PowerShell 5.1 clean check and unit tests, then the Chromium tests in `hero-squash.spec.cjs` and `hero-finds.spec.cjs`. The game styles stay in the on-demand module. Storing the rules as an array lets the existing build trim JavaScript indentation. The scoreboard also travels with the game. The combined build measured 60,808 bytes for the shared script and 51,648 for the game, within the existing 60 and 53 KiB limits.

**Verified locally on 23 December.** The clean build checked 18 pages and Photo Detective. All 81 unit tests and 382 Chromium tests passed. Headless Chrome also checked all six paired scenes, an 11–0 loss at 1024 × 640, the next server after a difficulty change and a paused swing resumed with a movement key. The paired views use the real game scripts on a shared clock with seeded inputs and muted audio. They are local review tools.

## Earlier reviews

[Open Play game in Chrome](http://localhost:4682/index#squash). The paired replays use the local review server on port 4682. Hover the lower-right amber point on a normal homepage visit or use the direct link and choose **Play game**.

## Loading and idle work

[Compare the reveal](http://localhost:4682/compare#speedup). Both previews start together. The control fades in as the desktop court forms. Clicking Play game is still the only way to fetch the game script.

Five fresh, isolated desktop Chrome contexts per revision at 1440 × 900. Three used the localhost connection. Two used simulated 80 ms latency and 8 Mbit/s download. These are local measurements. Production caching and network conditions can change the times.

| Check | Before | After |
| --- | --- | --- |
| Median from initiating hover to Play appearing, all five | 1,277 ms | 762 ms |
| Click to first court draw, three local runs | 56–57 ms | 54–59 ms |
| Click to first court draw, two slower connections | 161–179 ms | 164–184 ms |
| Game script requests before click, then after click | 0, then 1 | 0, then 1 |
| Waiting pose redraws in 780 ms | 47–48 | 9 |
| Hidden homepage redraws during 900 ms of play | 55 | 0 |
| Combined redraws in 600 ms paused | 72–74 | 0 |

The bottlenecks were the wait for the control and the work behind the dialog. Download times were similar. The first cold run still took 1.43 s to reveal Play. The remaining four took 0.74–0.81 s. First court draw excludes the 340 ms zoom. The game script is 30,596 bytes before compression, within 124 bytes of its budget. Keep it on demand. Tab to pause, resume with a game key after returning focus, and Escape to restore the homepage. The browser test counts actual canvas clears.

## Follow-up after d57ca67b

| Replay | What to inspect |
| --- | --- |
| [Play game](http://localhost:4682/launch) | A real pointer path in desktop Chrome. Pause over the back-left corner. The circular hit area used to dismiss a visible button. Both corners and the taller button now form a continuous path. Leaving during a slow request no longer discards the click. |
| [Controls](http://localhost:4682/compare#controls) | Check the gap above the front wall. W sits above A S D. U I sit above J K L. The movement keys respond to presses and the selected shot stays lit until contact. |
| [Opening stance](http://localhost:4682/compare#serve) | The server plants a wider stance, with the grip clear of the chest. The arm bends at the elbow. Wide contacts use a body lunge. A late volley can still produce a quick weight shift. |
| [Default direction](http://localhost:4682/compare#straight) | From the right, the same K now drops to the right. J, K, I and L follow the side of contact. A and D still choose the landing side. |
| [Working boast](http://localhost:4682/compare#angle) | Slow to 0.5×. From the right, U takes the right wall first, then crosses low through the middle of the front wall. Look for the first floor bounce on the left. The previous shot stayed right. |
| [T recovery](http://localhost:4682/compare#recover) | Pause around 3.2 seconds. After the same J, amber is about 7 cm from the T, previously 2.4 m. The player yields first and holds about 80 cm off the T when the opponent needs that hitting angle. |

### Why the boast changed

[England Squash](https://engsquash.accelerate.sport/es_blog_articles/coaching-the-boast/) describes distinct aiming cues for two-wall and three-wall boasts. [College Squash Association coach Theo Woodward](https://csasquash.com/2014/01/25/two-wall-boast-underrated-underplayed-shot-college-squash/) explains how a two-wall boast forces a diagonal chase. U defaults to that working boast. Use A on the left or D on the right for a short same-side bank. The solver estimates launch speed and lift, simulates the first bank and corrects launch elevation. Gravity, drag, spin and wall losses determine the bounce.

The opening U in Chrome moved the first bounce from x 4.85 m to 1.82 m across a 6.4 m court. It landed 0.78 m from the front wall. The 90-position test checks near wall, low middle of the front wall, then opposite floor in order. It also checks both explicit directions. The height and speed tuning are game design choices, not measured professional ball speeds.

### Difficulty and player movement

Club gives more reaction time. Competitive chases faster and punishes more loose balls. Pro retains the original pursuit speed and tactical aggression. Only winning a complete game on Competitive unlocks Pro. Only the `squash.pro` flag persists in browser storage. With storage blocked the unlock remains available in the current page. In an accelerated Chrome run, a Club win and a Competitive loss kept Pro locked. A Competitive win unlocked it and the choice worked again after reload.

In the final seeded simulation, a novice input pattern won 7 of 8 games on Club, 6 of 8 on Competitive and 2 of 8 on Pro. These small samples compare tuning. They cannot predict a person's win rate. A script selected J on 53% of returns, K on 21%, L on 13%, U on 7% and I on 6%, after 430–710 ms. Half included a directional key. Games ran at 40 updates per second with seeds 1731 + 83 × game index.

In eight Club games using only J, the share of live rally time within one metre of the T rose from 22% to 55%. At the instant of the bot's return it rose from 24% to 97%. The measurement radius stayed fixed. The players maintained at least 0.78 m between their simulated positions. A selected shot starts pursuit and WASD overrides idle recovery.

The pose review sampled 43,200 frames and 212 contacts. The two projected arm segments are each limited to 0.345 m at the player's depth. The unit test checks both segments over 1,500 combinations. This is a drawing constraint. The playable reach remains 1.56 m on a late lunge.

## What to inspect

| Scene | Where to look | What changed and why |
| --- | --- | --- |
| [Match view](http://localhost:4682/compare#layout) | Upper left, lower corners, below the baseline | Server, scores and rally count stay together. The call has a dedicated space. The player can read the keys without looking through the court. After the last point, T time and volleys replace the movement hints. |
| [Aim](http://localhost:4682/compare#aim) | Slow to 0.5× and watch the back corners | J selects a drive. Switching from D to A moves the red diamond across the court. The amber ring belongs to the incoming ball. The diamond predicts where your shot would first bounce if it went unreturned. A volley can take it away. |
| [Keyboard](http://localhost:4682/compare#keys) | Highlighted key and call | Change J to K before contact. The last chosen shot wins. A tap arms one return. Holding A or D keeps the direction available for the next ball. Shift and mouse swings have no role. |
| [Lob](http://localhost:4682/compare#lob) | Height above the T and distance from back glass | Both sides select L on the same feed. A good lob buys recovery time. Lift and speed now depend on contact position. The trajectory still comes from wall collisions, gravity, spin and drag. |
| [Tactics](http://localhost:4682/compare#tactics) | Right wall, then mint’s route back | The first bot drive aims about 12 cm from the side on this feed, previously about 40 cm. Mint clears the approach and hunts the T. A second predictable drive invites an earlier interception. A loose high ball can invite a kill or drop. |
| [Hover](http://localhost:4682/compare#preview) and [opening](http://localhost:4682/compare#startup) | Amber points, then the court | The dark loading cover delayed the field. Match its colour and shorten its fade. Let the four masks follow point brightness. Build line geometry on first use. The court preview uses a sampled serve. Only Play game fetches the engine. |
| [Globe](http://localhost:4682/compare#globe) | Hold near Tokyo, move vertically through the rim and reverse | Route selection no longer redirects the camera. The light stays on the sphere while the camera uses independent pointer axes. In the 35-step upward test, stalls or reversals fell from 29 to zero. |
| [Work](http://localhost:4682/compare#work), [Travel](http://localhost:4682/compare#travel) and [Cats](http://localhost:4682/compare#personal) | Switch to Full hero and step through each transition | Watch the field lend its lines, leave space for the picture, then take the same lines back. The court borrows nine contours including tin and service. |

## Reference and design decisions

I opened [Pro Squash Series](https://squashtour.itch.io/pro-squash-series) in desktop Chrome and inspected its match settings, serve toss, court, corner score display, key grouping and between-game statistics. The reference input session timed out during a drive attempt. I could inspect the subsequent results screen but could not verify that particular drive. The layout observations and its published controls informed this review. Direction and impact results below come from the local game.

- Keep the line figures and the amber and mint palette. Reserve red for your target. WASD moves. A and D also aim all five shots. J drives, K drops, L lobs, U boasts and I kills. A drive aimed to the opposite side becomes a crosscourt.
- A selected stroke starts assisted pursuit. Players can change their minds until contact. A late reach extends to 1.56 m in the last 140 ms before a second bounce. Contact quality still matters. A stretched kill can hit the tin.
- One game to 11, win by two. A let replays the same serve. A stroke awards a point. Calls stay visible for 2.45 seconds between rallies. The speaker controls the game only. Escape exits. The separate SquashBot link opens Projects.
- The simplified referee considers approach, swing clearance and access to the front wall. It cannot assess intent, appeals or every turning case. Steering into an opponent can still create close encounters. Well-timed drives are deliberately effective. An initial repeated-drive strategy exposed easy wins and very long rallies. The final anticipation trial completed 25 simulated games, with a longest rally of 104 shots. Human play can differ.

## Court and flight checks

The [WSF singles specification, Appendix 1 and section 5](https://polskisquash.pl/wp-content/uploads/2018/04/170118-court-specifications-small.1485261194.pdf#page=20) defines the geometry. Distances are in metres from the back glass toward the front. Perspective makes the back look wider. The important comparison is in court coordinates.

| Measurement | Applied value |
| --- | --- |
| Width × length | 6.40 × 9.75 m |
| Front and rear out lines | 4.57 m and 2.13 m, joined by sloping sides |
| Tin | Standard 0.48 m top edge. A lower professional tin is a separate option in the specification. |
| Service line | 1.78 m lower edge, serve clears 1.83 m |
| Short line and service boxes | 4.26 m to the near edge, 1.60 m internal squares |
| Line width and headroom | 50 mm stripe centres offset 25 mm from the measured edges, 5.64 m clear height |
| Ball | 40 mm physics diameter. A 2.8 px minimum core in drawing coordinates plus glow and trail keep it visible. |

The drawing uses thin strokes for legibility, so pixel stroke widths vary from a literal scale drawing. The figures share the court projection. Changes to lob height preserve the out lines and ceiling.

**Earlier lob trial.** Before the neutral direction change, a reviewer evaluated 4,200 seeded contacts split evenly across A, neutral and D. Median first bounce moved from 3.43 m to 1.67 m from the back glass. Median height crossing the T rose from 1.28 m to 3.38 m. The measurement uses the first flight sample beyond the short line on the return, assigning zero when the ball lands earlier. All revised shots cleared the T above reach. A player already at the front can still cut off an unusually low rising ball. The committed test checks 135 combinations of position, height and aim. On the paired feed the first bounces are now 3.39 m and 1.45 m from the glass. At 2.3 seconds compare the bot’s feet against the short line.

## Audit, 23 December 2026

A later pass on the same day audited the whole match against [Pro Squash Series](https://squashtour.itch.io/pro-squash-series), the 2025 World Squash rules and published match analysis (elite rallies average 13 to 16 shots). Where it disagrees with the sections above, this section and the [homepage contract](../contracts/home.md) hold. [The before and after](http://localhost:4684/) (`python lab/squash-audit/server.py`) runs both builds side by side with matched inputs.

**Method.** A headless copy of the game played whole games with scripted styles: one key on repeat, random keys, the coach's advice, and textbook squash (length, then a boast; counter-drop a boast; lob a drop). Each ran with keys pressed the instant the bot hit and again with a human delay of 0.4 to 0.7 s. Then, for three rounds, fresh reviewers who had not seen the code played two unlabelled builds in a browser, researched first, scored both and listed faults. Their findings were fixed before the next round.

**What the first measurement found.** Killing every ball won every game at every level. Lob rallies never ended (median 461 to 813 shots). The bot never made an error of its own. Driving every ball won Club 11 to 2.5 and Competitive 11.4 to 7.6. A varied player met a let about one rally in nine. The bot always served first and there was no choice of serve, no power, no fatigue and no advice.

**The game now** (wins out of 10 and average score, instant keys unless stated):

| Style | Club | Competitive | Pro |
| --- | --- | --- | --- |
| Textbook squash | 10, 11 to 1.0 | 10, 11 to 2.7 | 6, 9.3 to 7.8 |
| Textbook, human delay | 10, 11 to 1.1 | 10, 11 to 5.1 | 0, 6.2 to 11.1 |
| Coach's advice | 10, 11 to 2.9 | 9, 10.8 to 7.4 | 2, 8.1 to 10.4 |
| Coach's advice, human delay | 10, 11 to 3.9 | 7, 10.5 to 7.9 | 3, 6.7 to 10.3 |
| Random keys | 10, 11 to 5.1 | 2, 8.6 to 10.9 | 0, 4.4 to 11 |
| Drive every ball, held | 8, 10.6 to 6.2 | 1, 5.5 to 11 | 0, 1.3 to 11 |
| Kill, drop, boast or lob every ball (8 games each) | 2 of 32 | 0 of 32 | 0 of 32 |

Median rallies run 11 to 24 shots, games 2 to 5.5 minutes, and lets fall to about one rally in 60.

**Blind scores** (older build, then newer; every reviewer chose the newer build to ship):

| Round | Reviewer | Older | Newer |
| --- | --- | --- | --- |
| 1, original against round 1 | Play feel | 3.5 | 6 |
| 1 | Rules and QA | 5.5 | 7 |
| 1 | Interface | 6 | 7 |
| 2, round 1 against round 2 | Play and balance | 4.5 | 5.5 |
| 2 | Rules, interface, accessibility | 5.5 | 7 |
| 3, round 2 against round 3 | Play and balance | 5.5 | 6.5 |
| 3 | First-time player and design | 6 | 6.5 |

**What each round changed.** Round 1 ended soft-shot spam and endless rallies, removed the head start of an early key, the let on the return of serve and the Tab trap, and fixed the end card. Round 2 found that held drives with a four-rule script beat Pro 11 to 1: power now costs control, the bot returns a serve to length, late choices sprint harder, and the lob and hard serves can miss. Round 3 found the legend overlapping the court at 1024 px and an ambiguous coach line: the legend is capped, the coach lights one serve key, the power ring has its own colour and a fault lights the line it broke.

**After the rounds: players and the floating T.** On the owner's requests the players and rackets were redrawn from match photographs (human proportions, a real lunge, a teardrop racket) and the waiting player now floats toward the ball's side of the T. The floating T changed the balance, so the sprint, the bot's reading of soft shots and the Pro bot were retuned and the whole table measured again, 12 games a cell:

| Style | Club | Competitive | Pro |
| --- | --- | --- | --- |
| Textbook squash | 12, 11 to 1.3 | 12, 11.2 to 5.1 | 6, 9.4 to 9.5 |
| Textbook, human delay | 12, 11 to 1.7 | 9, 11.1 to 8.8 | 1, 5.0 to 10.8 |
| Coach's advice | 12, 11 to 2.4 | 6, 10.0 to 10.5 | 2, 6.9 to 10.8 |
| Coach's advice, human delay | 12, 11 to 4.2 | 6, 9.8 to 9.8 | 2, 5.5 to 10.5 |
| Random keys | 12, 11.4 to 6.3 | 1, 7.4 to 10.9 | 1, 5.8 to 10.6 |
| Drive every ball, held | 9, 9.8 to 7.7 | 0, 3.2 to 11 | 0, 2.2 to 11 |
| Kill, drop, boast or lob every ball (8 games each) | 1 of 32 | 0 of 32 | 0 of 32 |

These figures replace the table above. No blind round has scored the new players or the floating T.

**Still open after round 3.** At Club random keys still win (11 to 5.1), which the last play reviewer marked down. There is no contact-timing skill: any key pressed before the ball arrives is played. Reviewers also asked for coaching above Club, a per-shot table on the end card and red court lines at rest. These were left: the first two are deliberate (Club is the forgiving level, and the match rewards the choice of shot), and the script is at its 50 KB limit.

## Realism pass, 23 December 2026

[Before and after](http://localhost:4830/) (`node lab/squash-realism/serve.mjs`) · [Working game](http://localhost:4830/after/index#squash)

A later pass applied the research that compared the game's model with the real sport. The owner set the aim: realistic shot physics and accurate rules, and no extra drops from the bot ("drops are boring to play against the bot"). The [homepage contract](../contracts/home.md) holds the decisions.

**Method.** A headless copy of the game played 96 games a level for each scripted style, with the same seeds before and after each fix. Textbook is length with a boast every sixth shot, an occasional kill, a counter-drop to a boast and a lob to a drop. Coach follows the Club coach's advice at every level. Slow hands press 0.4 to 0.7 s after the bot's shot. A script is not a person: the figures show whether the levels kept their order, not how the game feels. The scripts are local (`lab/squash-realism/ladder.cjs`).

### Cut is backspin

The flight started every cut shot spinning the wrong way. A flat 8 m/s ball with a cut of 2 left the front wall 0.75 m/s upward. It now leaves 0.75 m/s downward. Clean taps from the same contact, distances from the front wall:

| Shot | First bounce | Second bounce |
| --- | --- | --- |
| Kill from mid-court | 3.25 m → 2.26 m | 5.91 m at 1.02 s → 5.08 m at 0.93 s |
| Kill from the back | 3.17 m → 2.21 m | 5.77 m at 1.11 s → 4.95 m at 1.01 s |
| Drop from the front | 1.31 m → 0.90 m | 2.27 m at 1.20 s → 2.19 m at 1.11 s |
| Drop from the back | 1.03 m → 0.75 m | 2.61 m at 1.65 s → 2.92 m at 1.66 s |
| Lob from mid-court | 8.32 m → 7.97 m | 9.52 m at 2.74 s → 9.65 m at 2.65 s |

A drop from deep arrives falling. The wall no longer slows that fall, so the ball comes off the floor higher (apex 0.29 m → 0.40 m).

| Scripted check (Club / Competitive / Pro) | Before | After |
| --- | --- | --- |
| Rally length, textbook, shots | 7.7 / 9.3 / 9.6 | 7.4 / 9.2 / 9.3 |
| Rally length, coach, shots | 9.0 / 11.4 / 12.6 | 9.2 / 11.6 / 12.7 |
| Games won of 96, textbook | 96 / 30 / 1 | 96 / 39 / 2 |
| Games won of 96, coach | 96 / 82 / 22 | 96 / 75 / 12 |
| Games won of 96, coach, slow hands | 95 / 67 / 12 | 96 / 54 / 4 |
| Games won of 96, random keys | 96 / 38 / 4 | 92 / 42 / 9 |
| Games won of 96, random keys, slow hands | 65 / 6 / 0 | 61 / 8 / 1 |
| Games won of 96, held drive only | 60 / 0 / 0 | 72 / 1 / 0 |
| Your kill winners, textbook | 217 / 141 / 85 | 240 / 200 / 106 |
| Your drop winners, coach | 116 / 204 / 154 | 86 / 138 / 101 |
| Bot kill winners, coach | 92 / 235 / 398 | 94 / 286 / 496 |
| Bot drop winners, coach | 13 / 81 / 110 | 12 / 54 / 108 |

One shot on repeat (kill, drop, boast or lob, 24 games each) won 2 of 96 games at Club and 1 above it before, and 3 and 0 after.

**Drop retunes tried and left out.** Half the cut, a wall height of 0.68 m with half the cut, and a wall height of 0.66 m. Coach drop winners at Competitive were 138 with no retune and 137, 165 and 147 with the three, against 204 before the fix. With slow hands they were 159, then 183, 152 and 164. That spread is the noise between runs. The lower heights raised drop faults from the back from 1.7% to 4.0% and 5.7%.

### Right-handed players

[Before and after](http://localhost:4830/#hand) · [Working game](http://localhost:4830/after/index#squash)

The owner saw the bot change racket hand between shots: the whole flat figure mirrored whenever the ball changed side, so both wings were forehands. Two redraws failed first. One reached the racket arm flat across the body ("is the player right or left handed? cant tell"). One narrowed the flat body side-on, which he called "still weird" because "the feet and head cant tell which direction the bot facing". He then asked for new figures in several variants, scored blind, and for consistency with the rest of the home page.

The figure is now a jointed body in the court's own space: hips and shoulders that turn, arms and legs solved in three dimensions, parts drawn far to near. It was drawn in three looks and scored blind by three fresh reviewers a round, from unlabelled sheets of stills. They were not told which figure was old or which hand the player uses.

| Overall, out of 10 | Round 1 | Round 2 | Round 3, in the real game beside the home page | Fit with the page |
|---|---|---|---|---|
| Line art: lit outline, tints of the player's colour (shipped) | | | 7.2 | 7.8 |
| Glass: the old look on the new body | 5.4 | 5.9 | 6.6 | 7.8 |
| Kit: skin, shirt, slate shorts, white shoes | 6.6 | 6.8 | 6.2 | 4.2 |
| Solid cut-out in the player's colour | 6.0 | | | |
| Flat body narrowed side-on | 4.4 | | | |
| Before | 3.5 | 3.6 | 4.0 | 6.7 |

Every reviewer in every round read the new body as right-handed with a backhand on the left and a forehand on the right, and said the figure before changes hands. The kit won while it was judged alone on a dark sheet. In round 3 each figure was shown on the court with a picture of the home page, and all three reviewers chose the line art: skin, navy and white appear nowhere else on the page. Stills cannot judge how a swing feels in motion.

**Faults fixed between rounds.** A backswing hugged to the chest; a racket that crossed the face on the way down (it now drops behind the body); a follow-through that came back over the head; a racket head on the lead foot at a low wide ball; a frog-legged ready stance; a blank head from behind (the cap now covers it); oversized shoes. After the rounds the owner caught one the reviewers missed: the trailing leg of a lunge bent backwards at the knee ("leg looks broken"). It now goes back until nearly straight. **Still listed in round 3:** at backhand contact the hitting arm is the far one and the body hides part of it, and the forehand finishes upright on the hitting side where a real one wraps across.

**Measured.** 48 scripted games, on the first drawn frame after each hit. The games play out hit for hit as before (6,413 rally hits: 3,129 on the right, 3,284 on the left; 836 serves), so only the drawing changed.

| Racket's sweet spot within 5 cm of the ball | Before | After |
|---|---|---|
| Ball on the right | 98.2% | 100% |
| Ball on the left | 97.7% | 100% |
| Serves | | 100% |
| Body turned the wrong way at contact | | 0% |

The arm and racket keep their lengths (0.69 m and 0.46 m). The game script is 57 KB at most (it was 53). The study is local: `lab/squash-realism/rig.js` holds all three looks, `ship.py` writes the source from it, `reach3.cjs` measures, `blind/` holds the reviewers' sheets and keys.

**Left for the owner.** A serve from the left box is drawn as a backhand, because the ball is held on the wall side. Real right-handers mostly serve forehand from both boxes.

## Lets and strokes, 24 December 2026

The owner asked whether the let and stroke logic is correctly tested. It was audited against the [World Squash Rules of Singles Squash](https://worldsquashofficiating.com/rules-of-squash/) (Sep 2025), rules 8 and 9.

| Situation | Rule | Game | Unit test |
|---|---|---|---|
| Opponent within 0.72 m of contact (swing prevented) | 8.9.2 stroke | Stroke | Was tested for the player. Added: the bot gets the stroke when the player crowds it |
| Opponent in the direct path to the front wall | 8.11.1, 9.1.2 stroke | Stroke | Tested, including a fast ball between samples and the 1.9 m head-height limit |
| Opponent in the path of a ball played off a side wall first | 8.11.2, 8.11.3, 9.1.3 let | Was Stroke, now Let | Added |
| Opponent 0.72 to 0.95 m from contact | 8.9.1 let if the swing is affected | Let | Tested |
| Ball dies while the way to it was blocked | 8.8 let | Let | Added, with the open miss beside it |
| The shot played was a fault | 8.6.2, 9.1.1 no let | Plays on, the fault loses the point | Tested |
| Let replays the serve from the same box; a stroke scores one point | 5.3, appendix 1 | Same | Tested |

Kept as game simplifications: no let on the return of serve, no judgement of a "winning return", no turning or further attempts, and nothing for a ball that hits a player after the front wall (rule 9.2).

Over 96 scripted games (1,519 points, four styles, three levels) points ended: two bounces 996, tin 470, down 21, out 15, let 10, stroke 7 before the change; two bounces 995, tin 471, down 21, out 15, let 9, stroke 8 after. Rerun with `node lab/squash-realism/calls-count.cjs`. `tools/site.ps1 quick` passed with 101 unit tests.

## The match he played, 24 December 2026

The owner played a lab build through the day, asked for changes as he went, and then asked for it to ship. What changed and why is in the [Home contract](../contracts/home.md). This section keeps the measurements.

### Blind scores against Pro Squash Series

Fresh reviewers saw both games as "Game A" and "Game B": contact sheets and a sheet of measured facts for each, with names and logos hidden. They saw stills only and heard nothing. Scores are out of 10 and strict (7 is good).

| Round | Build | Ours | Pro Squash Series |
|---|---|---|---|
| 1, two reviewers, night of 23 Dec | calls, power and sound only | 5.5 and 5.5 | 6.5 and 7 |
| 2, one reviewer, 24 Dec | this release (most sheets from midday, facts current) | 6.5 | 7.0 |

Round 2 by criterion, ours then theirs: hit feel 7 / 6, readability 8 / 5.5, player animation 5.5 / 7.5, ball flight 6.5 / 7, pace and tension 7.5 / 6.5, point-end payoff 7.5 / 5.5, between points 6 / 5.5, controls 7 / 7.5, feedback 6.5 / 7, game end 6 / 7, visual identity 6 / 8, authenticity 6.5 / 8. Its verdict: ours is the better game of hitting and reading a ball, theirs the better squash match.

What it ranked as missing in ours, in order: a loser's racket drawn on the ball it did not reach; a dead second and a half before each serve; ordinary drives with no weight at contact; bodies that snap from a lunge to upright and a serve with no wind-up; nobody reacting to a point; an empty room; a cramped front court; coaching text that is small and sometimes wrong for the moment. None of these is in this release.

### Against the professional game

Published figures, with ours and the reference game measured the same way from recordings of scripted play. Sources and confidence for each published figure are in the lab's `reviews/research-benchmarks.md`.

| Measure | Professional play | Ours | Pro Squash Series |
|---|---|---|---|
| Time between shots | 1.35 s men, 1.39 s women | 1.21 s Club, 1.13 s Competitive | 1.48 s |
| Shots in a rally | 15 men, 11 women | 7.5 | 6.3 to 7.7 |
| Drive speed to the front wall | 83 to 112 km/h, mean 101 (three players, 36 shots, not match play) | 73 to 88 tapped, 92 to 101 half, 114 full | not measured; it displays 44 to 184 |
| Lob speed | mean 79 km/h | 71 to 75 | not measured |
| Drop speed | mean 54 km/h | 35 to 41 | not measured |
| Rest between rallies | about 9 s | 2.5 s | 2.2 s, 4.1 s before the opponent's serve |
| Rallies ending in a referee's decision | 24% men, 20% women | about 4% | 9% (3 of 32 points) |
| Points won by an outright winner | 47% (one men's final) | about 65% | not measured |
| Player reviews | one a match in a best of three, one more in a deciding game, kept if overturned | one a game, one more at 10-10, kept if overturned | appeals exist; not captured |

Read with care: the scripted player is not a person, and short rallies are partly its doing in both games. The clear differences from the sport are that our rallies are about half as long, our drops are slow, decisions are rare by the sport's standard (the owner asked for few lets on 23 Dec), and points start four times sooner than on tour, which suits a game.

### Measurements behind the changes

- **Lets and strokes.** Before: 3 lets and no strokes in 563 scripted points, while in 53 of them the chaser was held against the other player for over 0.1 s and then lost the ball. After, over about 850 points: a let about every 28 points and a stroke about every 280.
- **Steering**, 24 scripted games with three kinds of player, before to after: a held key answered by moving the other way 20.5 s to 0; ignored 21.1 s to 0; carried back after letting go 1.61 m to 0. A player who never touches W/A/S/D gets identical games.
- **Standing still.** Waiting for a serve, each player's velocity turned round 210 times in 3.5 s and it walked 0.47 m on the spot. Now 0 and 0.
- **Balance**, 480 scripted games with no W/A/S/D, share of points at Club / Competitive / Pro: 68.5 / 41.3 / 25.8% before the let change, 70.0 / 44.3 / 26.3% after. Points the player used to lose behind the bot are now replayed.
- **Nick.** A player who tries gets a full nick in about one game in two; about one good try in three lands. A player who never tries sees a stray one in at most one game in five.
- **Out.** One ball out in about 1.8 games, and the warning names the right wall 96% of the time.
- **Sound.** A tapped drive plays at about -22 LUFS and a full one at about -15.5. In a long rally the background stays at least 16 dB under a tapped drive.
- **Replay and review.** 258 scripted checks in the lab: a replay leaves the match byte for byte as it was, each ruling of the video referee, and an overturn that takes a game ball back.
- **Size.** 125.8 KB built and 44 KB gzipped, against 55 KB and 20 KB. Press Play to the first frame on a slow profile went from about 0.72 s to about 0.83 s on the build before the replay was added.

## Verification and handoff

1. Run `powershell.exe -NoProfile -File tools/site.ps1 check` on Windows. The clean verification covered 18 generated pages. Keep the existing budgets. The game is near its 30 KiB limit and the common hero script is near 60 KiB.
2. From `tools/tests/browser`, run `npm run test:unit`. The local equivalent passed 54 tests. Start a server serving the built site, then run the desktop cases in `hero-squash.spec.cjs` and `hero-finds.spec.cjs`. The desktop hero and squash suites cover 16 Chrome checks, including the direct link, slow load, back corner, keyboard rows and actual front-wall pixels at three window sizes. The final review is desktop only. Touch retains the illustration and link.
3. In Chrome Network, hover the court, tab to the button, then activate it. Check for one request for `hero-projects.js` only at activation. Re-enter without another request. Force a failed download and verify Retry game. The original dark cover was reproducible. Four solid black circles were not independently reproduced.
4. Test all ten shot and side combinations with direction selected both before and after the shot. Before the latest direction changes, 20 opening-return trials at 1440 × 900 put the predicted bounce within four screen pixels of the unreturned trajectory. Treat this as an opening-feed check. A moving or stretched receiver can change the forecast.
5. Try the speaker at rest, during a rally, while paused and after re-entry. In desktop Chrome a tab-local Web Audio analyser confirmed racket, wall, floor, glass and tin output, silence on mute and pause, and context closure on exit. The sounds are synthesized. No device volume changes are required.
6. The Chrome run missed eleven serves, reached 0–11 and restarted at 0–0. Repeat to check both totals, game ball, final call and Play again. Use the unit fixtures for deuce, lets and strokes. T time counts live rally time within one metre of the T, excluding pauses. Volleys count actual player strikes before the first bounce.

**Code map.** `assets/js/hero-finds.js` owns the shared geometry, launch, focus and exit. `assets/js/hero-projects.js` owns flight, contact, tactics, score, sound and painting. `hero-travel.js` separates steering from selection. `main.js` and `assets/css/custom.css` govern startup and presentation. The current decisions are also recorded in `docs/contracts/home.md`.
