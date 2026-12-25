# Squash contracts

The squash match on its own page, `/squash`: `squash.html`, `squash.css`, `squash.js` and the match in `hero-projects.js`. What the match itself does, and why, is dated in [home.md](home.md), where it lived until 25 December 2026. New decisions about the match go here.

- 25 Dec 2026. **Two players** (owner: "where is the 2 player option on my real website? i thought it should be on the choose difficulty page").
  - **Place and words.** One row under the three levels of "Choose a level": "Two players", Host a match, Join a match. `squash.js` adds it round the popup. Tab goes on from Pro to the row and back to Club; arrows, 1 to 3 and Enter stay with the levels. C in a pause opens the popup without the row. A phone never sees it.
  - **The link** is `/squash#CODE`, six letters. What follows a # is never sent to a server, so no log has the code. Opening it goes straight to joining. The guest's address bar keeps the code, so a reload comes back into the same score. Leaving clears it.
  - **The host's browser runs the match.** The guest sends keys and draws what the host sends, turned round, so each is the amber "You". A host could cheat. Fine between friends. A hidden host tab goes on.
  - **What is different from the bot's game.** No levels, coach or personal bests. A review a game each. A replay or a review stops both screens, and a key from either ends it. Escape pauses both. The match goes on when a window loses the keyboard. "Two players" and "Rival" stand where the level and "Bot" were. The marker says "your rival" with 40 clips of her own, `*rival*.mp3` beside the others.
  - **Leaving** goes back to the first screen. A guest who leaves, or drops, can come back by the link while the host waits, paused. When the host leaves, the guest is told "The other player left." at once. A dropped line has about 20 seconds.
  - **The pause box says who is missing** and offers no Resume then: the match cannot go on alone.
  - **Files.** `hero-projects.js` is unchanged. `squash-duo.js` is a second, complete game, 289 KB built and about 92 KB gzipped, fetched only on Host, Join or a match link. Playing the bot fetches nothing new: keep it so, a test checks it.
  - **Rebuild it after every change to `hero-projects.js`:** `node tools/squash-duo/make.mjs`, then commit `assets/js/squash-duo.js`. A unit test fails until that is done. The script holds the changes as exact pieces of the game's text. If one is gone it lists it and writes nothing: bring that piece up to date there. `match.js` is the two-player half of the match, `lobby.js` the lobby and the connection. Never edit `squash-duo.js`.
  - **On and off.** `data-relay` in `squash.html` is the one place for the relay's address, `wss://` and the host only. Empty, there is no row, a match link does nothing and nothing is fetched. The build refuses any other form.
  - **What the relay sees.** `tools/squash-relay` is the Worker as deployed. Messages and the players' addresses pass through and are not kept. It stores the code, the host's key and the time until the room closes. Limits: 40 matches at once, 3 hours each, 15 minutes with nobody joining, 20 seconds after the host is gone.
  - **The other player is a stranger to the page.** The lobby strips markup from everything that arrives, and the host takes only the game's keys. Keep both: the scores are written with `innerHTML`.
  - Tests run `worker.js` in plain Node (`local.mjs`) and never call the real relay.
  - Not proved: two real machines over the internet, and how it feels and sounds. With 200 ms each way a guest sees a key half a second late.
- 25 Dec 2026, night. **A page of its own** (owner: "make a separate url for squash game so it doesnt clog main page and loading").
  - `/squash` is in the sitemap and marks Projects in the bar, where SquashBot sits. `/#squash` and `/index#squash` go there by an inline line in the homepage's head, before anything is drawn. Keep that line: the old links are out.
  - **First screen.** The word Squash, the court with a serve playing, Play game, SquashBot and one line. The court is drawn in the HTML, so it is there before any script, and Play game says Loading until `squash.js` runs. The canvas takes its size from that drawing, so nothing moves when it starts. Keep both on the projection in `lens()`.
  - **Loading.** `squash.js` asks for `hero-projects.js` straight away, since a visitor here came to play. Pressing Play game before it lands says Loading and opens the match when it does. After a failure the button says Retry game. The marker's clips come later still, one by one, in a match with the sound and the voice on.
  - **A page opened in the background** is told it is visible before its first layout. Nothing is drawn until `fit()` has a size, and the court's own size is watched as well as the page's.
  - **Playing.** Play game opens the match over the whole window with the level popup. Exit game, or Escape when paused, comes back to the first screen with Play game focused. The site's bar is the way home.
  - **Touch screens** get the court and "The match is played on a keyboard. Open this page on a laptop." They never fetch the match. Without JavaScript the page says so.
  - **Reduced motion** shows the serve landed and still. The match can be played from here: pressing Play is a choice. On the homepage it was not offered.
  - **The voice credit** is a small link at the foot of the first screen, to `assets/audio/marker/LICENSE.txt`. The voice's licence asks for it: keep it reachable from this page.
  - The browser bar on a phone takes the page's near-black, `#020912`, not the site teal.
  - `hero-projects.js` still finds the names it was written for: `#intro`, `window.heroPictures.projects(HERO)`, `s` and `full`. The lab's trials patch that file by exact text, so change `squash.js` round it, not the file.
  - The share picture, `images/squash/share.jpg`, is the first screen at 1200 by 630.
