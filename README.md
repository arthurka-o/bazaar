# Moving sale

A static moving-sale catalogue, served at `bazaar.arthurka.eu` by GitHub Pages from `main`.
Open `index.html` locally, or put the folder on any static host.

- `data/seller.js` - name, city, contact links, currency, moving date.
- `data/i18n.js` - the interface strings for each language and the Polish item copy, keyed by item id.
- `data/items.js` - the catalogue: one object per item, with a template comment at the top.
- `images/items/` - item photos, 1600 px WebP. The name matches the `photos` list, e.g. `prusa-core-one-1.webp`.
- `assets/styles.css`, `assets/app.js` - the site.

Item ids are the share links: `index.html#item/walnut-desk`.
Add `?lang=pl` to a link to open it in Polish; the EN / PL switch remembers the choice.

Photos are optional: an item without photos gets a typographic placeholder. Contact links left empty fall back to a plain "message me" note.
