# Rank Office Snacks

[Open the live shelf](https://rank-office-snacks.andrevvli.chatgpt.site)

Rank 29 office snacks on a three-level virtual shelf. Drag a snack onto the board or select a package and choose S, A, B, C, D, F or Haven’t tried. Keyboard users can tab to a package and press Enter. Select a ranked snack to move it or return it to the shelf.

## Sharing

Drafts stay in the current browser. Share lets you publish a snapshot with a first and last name, update it, copy its link, download a PNG or remove a published list. Everyone with the site address can browse the published names and ratings. Names are self-reported.

Keep the browser data on the device you published from. It holds the private edit key. A public link alone cannot change a list, and clearing the browser data loses editing access. Resetting a draft leaves a published list intact.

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
