import { Router } from 'express';
import { getDatabase } from '../db/connection.js';

export const seoRouter = Router();

function escapeHtml(str: string): string {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

seoRouter.get('/listing/:slug', (req, res) => {
  const db = getDatabase();
  const row = db
    .prepare(
      `SELECT id, slug, title, description, price, currency, city, locality, state, images, status
       FROM listings
       WHERE (slug = ? OR id = ?) AND status = 'ACTIVE'
       LIMIT 1`
    )
    .get(req.params.slug, req.params.slug) as any;

  if (!row) {
    res.status(404).send('<!doctype html><html><head><title>Listing Not Found | TrustNest</title></head><body><h1>Listing not found</h1></body></html>');
    return;
  }

  let firstImage = '';
  try {
    const imgs = JSON.parse(row.images || '[]');
    if (Array.isArray(imgs) && imgs.length > 0) firstImage = String(imgs[0]);
  } catch {
    // ignore malformed json
  }

  const title = escapeHtml(`${row.title} in ${row.locality}, ${row.city} | TrustNest`);
  const description = escapeHtml((row.description || '').slice(0, 160));
  const location = escapeHtml([row.locality, row.city, row.state].filter(Boolean).join(', '));
  const jsonLd = JSON.stringify({
    '@context': 'https://schema.org',
    '@type': 'RealEstateListing',
    name: row.title,
    description: row.description,
    url: `https://rajgahoi.github.io/trustnest/#/listing/${row.slug || row.id}`,
    image: firstImage || undefined,
    offers: {
      '@type': 'Offer',
      price: row.price,
      priceCurrency: row.currency || 'INR',
      availability: 'https://schema.org/InStock',
    },
  });

  res.status(200).type('html').send(`<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${title}</title>
  <meta name="description" content="${description}" />
  <meta property="og:type" content="website" />
  <meta property="og:title" content="${title}" />
  <meta property="og:description" content="${description}" />
  ${firstImage ? `<meta property="og:image" content="${escapeHtml(firstImage)}" />` : ''}
  <script type="application/ld+json">${jsonLd}</script>
</head>
<body>
  <main>
    <h1>${escapeHtml(row.title)}</h1>
    <p>${location}</p>
    <p>Price: ${escapeHtml(String(row.currency || 'INR'))} ${escapeHtml(String(row.price))}</p>
    <p>${escapeHtml(row.description || '')}</p>
  </main>
</body>
</html>`);
});
