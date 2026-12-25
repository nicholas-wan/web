# Squash contracts

The squash match on its own page, `/squash`: `squash.html`, `squash.css`, `squash.js` and the match in `hero-projects.js`. What the match itself does, and why, is dated in [home.md](home.md), where it lived until 25 December 2026. New decisions about the match go here.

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
