# The relay for the squash match for two

Passes messages between the two players of a match, and knows nothing of the game. `worker.js` and `wrangler.toml` are what is deployed (25 Dec 2026, afternoon: four-letter codes): change them only together with a deploy. The page finds it through `data-relay` in `squash.html`.

- `worker.js`: a Cloudflare Worker with two Durable Objects. `Door` hands out codes and counts the open rooms. `Room` is one match.
- `wrangler.toml`: names, the pages that may use it (`ORIGINS`), limits per address.
- `local.mjs`: runs `worker.js` in plain Node. The tests use it, so CI needs no Cloudflare login.
- `test.mjs`: tries every rule below, against `local.mjs` or wrangler's local mode.

## Deploy and take down

From this folder, signed in to Cloudflare. Needs wrangler 4.36 or newer.

    npx wrangler deploy
    npx wrangler delete

Before taking it down, empty `data-relay` in `squash.html` and publish the site, so that nobody is offered a match that cannot start.

## Limits

| | |
| --- | --- |
| Pages | Only those in `ORIGINS`. Others get 403. A program that is not a browser can claim any origin |
| Codes | Four letters of 20: 160,000 (six until 25 Dec 2026, and a six-letter code is still let in). Connections, and so guesses, 30 a minute per address; a code only opens a match that is waiting for its second player |
| Matches | 40 open at once, 6 opened a minute per address |
| Messages | 90 a second and 8,192 characters each, or that player is cut off. The host sends about 30 a second |
| Rooms end | 20 s after the host is gone, 15 min with nobody to play, 3 h at most. The code and key are then deleted |
| Stored | The code, the host's key, the time. No names, no addresses, no messages |

Rate limits are counted per Cloudflare location, so they are a brake, not a wall: one determined person could fill the 40 rooms, and matches for two would wait until those lapse.

The free plan has 100,000 Durable Object requests a day, and 20 incoming messages count as one ([prices](https://developers.cloudflare.com/durable-objects/platform/pricing/), read 25 Dec 2026): roughly 18 hours of play a day. Past a limit the relay refuses until midnight UTC, and nothing is charged.

## Test

    node tools/squash-relay/test.mjs
    node tools/squash-relay/test.mjs <path of wrangler/bin/wrangler.js>
