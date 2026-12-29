# Rank Office Snacks

[Open the live shelf](https://rank-office-snacks.andrevvli.chatgpt.site)

Rank 29 office snacks on a three-level virtual shelf. Drag a snack onto the board or select a package and choose S, A, B, C, D, F or Haven’t tried. Keyboard users can tab to a package and press Enter. Select a ranked snack to move it or return it to the shelf.

## Sharing

Start rating privately or set your first and last name. Saving a name publishes your ratings as soon as you have at least one. Changes then publish automatically. Anyone with the site address can see published names and ratings. Names are self-reported. Private drafts from the previous version stay private until the name is saved again.

Open **Coworkers’ lists** to see other lists, edit your name, copy your link or download a PNG. Choose your name and **Remove public list** to stop publishing and keep a private draft. Resetting the board removes your public ratings and keeps your name, so future ratings will publish again. Keep the browser data on the device you published from. It holds the private edit key and pending changes. Clearing that data loses editing access.

## Office averages

The **Office averages** view ranks all snacks by mean score. S = 5, A = 4, B = 3, C = 2, D = 1 and F = 0. The letter beside each average is the nearest tier, with ties rounded up. Each published list contributes at most one score per snack. Haven’t tried and missing ratings are excluded. Unrated snacks appear last.

## Local development

Use Node.js 24 or later. No dependency installation is needed.

```sh
npm test
npm run dev
```

The local server uses SQLite. The hosted API runs on a Cloudflare Worker with a D1 database bound as DB. The frontend and API share one origin. The local preview uses its own database.

Open [localhost:5173](http://localhost:5173). The command builds once on startup. Restart it after editing browser files.

## Production

Run `npm run build` to assemble the browser files and API in `dist/server/index.js`. Apply the SQL under `drizzle/` to D1 before deploying the Worker with its DB binding. The live deployment uses the hosting service’s D1 binding. Access credentials and private hosting metadata are excluded from this repository. There are no client API keys.

This is an open, informal poll. Names are unverified and a visitor can publish from more than one browser. New list creation is rate limited. The database stores a temporary hash derived from the network address for this purpose.

## Photography

The LUNA Blueberry Bliss, GoMacro Oatmeal Chocolate Chip and Barebells Marshmallow Peanut Road wrappers were partially hidden. Their flavors are estimates. Product pictures are local WebP cutouts with a transparent background. For packaging on white backdrops, the cutouts use generated transparency masks over the original photographs.

See [SOURCES.md](SOURCES.md) for product image credits. Photographs and trademarks remain the property of their respective owners. No affiliation or endorsement is implied.
