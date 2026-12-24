// Plan du site /sitemap.xml (DEC-VITRINE-033, correction 10), généré à la construction, sans dépendance :
// toutes les pages du site, pages de détail comprises, sauf celles de pagesNonIndexees.
import type { APIRoute } from 'astro';
import { prestations, expertises } from '../data/pages-detail';
import { pagesNonIndexees } from '../data/site';

const pagesFixes = Object.keys(import.meta.glob('./**/*.astro'))
  .filter((f) => !f.includes('['))
  .map((f) => f.replace(/^\./, '').replace(/(index)?\.astro$/, '').replace(/\/?$/, '/'));
const pagesDetail = [
  ...prestations.map((p) => `/nos-prestations/${p.slug}/`),
  ...expertises.map((p) => `/notre-expertise/${p.slug}/`),
];

export const GET: APIRoute = ({ site }) => {
  const adresses = [...pagesFixes, ...pagesDetail]
    .filter((chemin) => !pagesNonIndexees.includes(chemin))
    .sort()
    .map((chemin) => `  <url><loc>${new URL(chemin, site).href}</loc></url>`);
  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${adresses.join('\n')}\n</urlset>\n`;
  return new Response(xml, { headers: { 'Content-Type': 'application/xml; charset=utf-8' } });
};
