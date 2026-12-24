// Contrôles statiques du lot des dix corrections (DEC-VITRINE-033), sur le site construit (dist/).
// Écrits avant les corrections : ils échouent sur v1.0.1 et passent une fois le lot appliqué (DEC-0412).
// Usage : node controles/statiques.mjs [--json fichier]   (après `npm run build` ou `controles/lancer.sh`)
import { readFileSync, existsSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { config } from './config.mjs';

const dist = config.dist;
if (!existsSync(dist)) { console.error(`Site construit introuvable : ${dist}`); process.exit(2); }

// --- Lecture du site construit -------------------------------------------------------------------
function pagesHtml(dossier) {
  const liste = [];
  for (const nom of readdirSync(dossier)) {
    const chemin = join(dossier, nom);
    if (statSync(chemin).isDirectory()) liste.push(...pagesHtml(chemin));
    else if (nom === 'index.html') liste.push(chemin);
  }
  return liste;
}
const adresse = (fichier) => '/' + relative(dist, fichier).split(sep).slice(0, -1).map((s) => s + '/').join('');
const pages = pagesHtml(dist).map((f) => ({ url: adresse(f), html: readFileSync(f, 'utf8') })).sort((a, b) => a.url.localeCompare(b.url));
const page = (url) => pages.find((p) => p.url === url);

const bloc = (html, ouverture, fermeture) => {
  const i = html.search(ouverture);
  if (i < 0) return '';
  const j = html.indexOf(fermeture, i);
  return j < 0 ? html.slice(i) : html.slice(i, j + fermeture.length);
};
const navigation = (html) => bloc(html, /<nav class="nav"/, '</nav>');
const pied = (html) => bloc(html, /<footer class="pied"/, '</footer>');
const liens = (html) => [...html.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/g)].map((m) => ({ attributs: m[1], texte: m[2], href: (m[1].match(/\bhref="([^"]*)"/) || [])[1] }));
const meta = (html, cle, valeur) => {
  const re = new RegExp(`<meta[^>]*\\b${cle}="${valeur}"[^>]*>`, 'i');
  const balise = (html.match(re) || [])[0];
  return balise ? (balise.match(/\bcontent="([^"]*)"/) || [])[1] ?? '' : undefined;
};
const sansBalises = (s) => s.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
const noindex = (html) => /noindex/i.test(meta(html, 'name', 'robots') ?? '');

function existeDansDist(chemin) {
  const propre = decodeURI(chemin.split('#')[0].split('?')[0]);
  if (propre === '' ) return true;
  const cible = join(dist, propre);
  if (existsSync(cible) && statSync(cible).isFile()) return true;
  return existsSync(join(cible, 'index.html'));
}

// --- Contrôles ----------------------------------------------------------------------------------
const resultats = [];
const controle = (id, libelle, ecarts) => resultats.push({ id, libelle, ok: ecarts.length === 0, ecarts });
const accueil = page('/')?.html ?? '';

// P — Inventaire : le nombre de pages attendu par la note.
controle('P', `Le site construit compte ${config.pagesAttendues} pages`,
  pages.length === config.pagesAttendues ? [] : [`${pages.length} pages trouvées : ${pages.map((p) => p.url).join(', ')}`]);

// C1 — « Parlons de votre prochain projet. » est un lien-bouton vers /nous-contacter/, dans l'encart du premier écran.
{
  const encart = bloc(accueil, /<div class="heros__encart"/, '</section>');
  const cta = liens(encart).find((l) => sansBalises(l.texte) === 'Parlons de votre prochain projet.');
  const ecarts = [];
  if (!cta) ecarts.push('Accueil : « Parlons de votre prochain projet. » n\'est pas un lien dans l\'encart du premier écran');
  else {
    if (cta.href !== '/nous-contacter/') ecarts.push(`lien vers ${cta.href} au lieu de /nous-contacter/`);
    if (!/class="[^"]*\bbouton\b/.test(cta.attributs)) ecarts.push('le lien n\'a pas le style bouton du site');
  }
  controle('C1', 'Accueil : appel « Parlons de votre prochain projet. » en bouton vers /nous-contacter/', ecarts);
}

// C2 — Les six blocs d'expertise de l'accueil mènent chacun à sa page, qui existe.
{
  const attendus = {
    'Développement web': '/notre-expertise/developpement-web/',
    'Audit & conseils': '/notre-expertise/audit-conseils/',
    'Marketing & SEO': '/notre-expertise/marketing-seo/',
    'Consulting & accompagnement': '/notre-expertise/consulting-accompagnement/',
    'Pilotage de projets et gouvernance du SI': '/nos-prestations/pilotage-gouvernance/',
    'DevOps & Cloud': '/notre-expertise/devops-cloud/',
  };
  const section = bloc(accueil, /expertises complémentaires/, '</section>');
  const ecarts = [];
  for (const [titre, href] of Object.entries(attendus)) {
    const lien = liens(section).find((l) => sansBalises(l.texte).replace(/&amp;/g, '&').includes(titre));
    if (!lien) ecarts.push(`« ${titre} » : aucun lien`);
    else if (lien.href !== href) ecarts.push(`« ${titre} » : lien vers ${lien.href} au lieu de ${href}`);
    if (!existeDansDist(href)) ecarts.push(`${href} : page absente du site`);
  }
  controle('C2', 'Accueil : les six blocs d\'expertise sont cliquables vers leur page', ecarts);
}

// C4 — Actualités : hors du menu et du pied de page, page servie, noindex, absente du plan du site, non bloquée par robots.txt.
const plan = existsSync(join(dist, 'sitemap.xml')) ? readFileSync(join(dist, 'sitemap.xml'), 'utf8') : null;
{
  const ecarts = [];
  for (const p of pages) {
    if (liens(navigation(p.html)).some((l) => l.href?.startsWith('/actualites'))) ecarts.push(`${p.url} : « Actualités » dans le menu`);
    if (liens(pied(p.html)).some((l) => l.href?.startsWith('/actualites'))) ecarts.push(`${p.url} : « Actualités » dans le pied de page`);
  }
  const actualites = page('/actualites/');
  if (!actualites) ecarts.push('/actualites/ : page absente');
  else if (!noindex(actualites.html)) ecarts.push('/actualites/ : directive noindex absente du HTML');
  if (plan && /\/actualites\//.test(plan)) ecarts.push('/actualites/ présente dans le plan du site');
  const robots = existsSync(join(dist, 'robots.txt')) ? readFileSync(join(dist, 'robots.txt'), 'utf8') : '';
  if (/^\s*Disallow:\s*\/(actualites)?\s*$/mi.test(robots)) ecarts.push('robots.txt bloque /actualites/ : le noindex ne serait pas lu');
  controle('C4', 'Actualités : hors menu et pied de page, page active en noindex, hors plan du site, non bloquée', ecarts);
}

// C5 — Aucun lien vide ni icône sans destination ; bloc « Suivez-nous » retiré.
{
  const ecarts = [];
  for (const p of pages) {
    if (/Suivez-nous/.test(p.html)) ecarts.push(`${p.url} : bloc « Suivez-nous » présent`);
    if (/<span[^>]*role="img"/.test(pied(p.html))) ecarts.push(`${p.url} : icône de réseau sans lien dans le pied de page`);
    for (const l of liens(p.html)) if (l.href === undefined || l.href === '' || l.href === '#') ecarts.push(`${p.url} : lien vide « ${sansBalises(l.texte).slice(0, 40)} »`);
  }
  controle('C5', 'Aucun lien vide ; bloc « Suivez-nous » retiré', [...new Set(ecarts)]);
}

// C6 — Le pied de page de chaque page mène à « Nos prestations ».
{
  const ecarts = pages.filter((p) => !liens(pied(p.html)).some((l) => l.href === '/nos-prestations/' && /Nos prestations/.test(l.texte))).map((p) => `${p.url} : lien « Nos prestations » absent du pied de page`);
  controle('C6', 'Pied de page : lien « Nos prestations »', ecarts);
}

// C7 — Aucune mention « nouvelle prestation », même masquée.
{
  const ecarts = pages.filter((p) => /nouvelle prestation/i.test(p.html)).map((p) => `${p.url} : mention « nouvelle prestation »`);
  controle('C7', 'Aucune mention « (nouvelle prestation) »', ecarts);
}

// C8 — Le statut de l'organisation est facultatif dans tous les formulaires (accueil, contact, pages de détail).
{
  const ecarts = [];
  for (const p of pages) {
    const select = (p.html.match(/<select[^>]*name="statut-juridique"[^>]*>/) || [])[0];
    if (!select) continue;
    if (/\brequired\b/.test(select)) ecarts.push(`${p.url} : statut juridique obligatoire`);
    if (/Statut de votre organisation\s*\*/.test(p.html)) ecarts.push(`${p.url} : astérisque d'obligation sur le statut`);
  }
  if (!/name="statut-juridique"/.test(accueil)) ecarts.push('/ : formulaire de l\'accueil introuvable');
  if (!/name="statut-juridique"/.test(page('/nous-contacter/')?.html ?? '')) ecarts.push('/nous-contacter/ : formulaire introuvable');
  controle('C8', 'Formulaire : statut juridique facultatif', [...new Set(ecarts)]);
}

// C9 — Titre, description et image de partage sur toutes les pages ; l'image existe sur le site.
{
  const ecarts = [];
  for (const p of pages) {
    const titre = sansBalises((p.html.match(/<title>([\s\S]*?)<\/title>/) || [])[1] ?? '');
    if (!titre) ecarts.push(`${p.url} : <title> vide`);
    if (!meta(p.html, 'name', 'description')) ecarts.push(`${p.url} : meta description absente`);
    for (const cle of ['og:title', 'og:description', 'og:image', 'og:url', 'og:type']) if (!meta(p.html, 'property', cle)) ecarts.push(`${p.url} : ${cle} absent`);
    if (!meta(p.html, 'name', 'twitter:card')) ecarts.push(`${p.url} : twitter:card absent`);
    const image = meta(p.html, 'property', 'og:image');
    if (image) {
      if (!image.startsWith(config.site + '/')) ecarts.push(`${p.url} : og:image n'est pas une adresse absolue du site (${image})`);
      else if (!existeDansDist(image.slice(config.site.length))) ecarts.push(`${p.url} : og:image ${image} absente du site`);
    }
    const url = meta(p.html, 'property', 'og:url');
    if (url && url !== config.site + p.url) ecarts.push(`${p.url} : og:url ${url} au lieu de ${config.site + p.url}`);
  }
  controle('C9', 'Balises de partage (titre, description, image) sur toutes les pages', ecarts);
}

// C10 — /sitemap.xml existe et liste exactement les pages indexables, en adresses absolues.
{
  const ecarts = [];
  if (!plan) ecarts.push('/sitemap.xml absent');
  else {
    if (!/<urlset[^>]*xmlns="http:\/\/www\.sitemaps\.org\/schemas\/sitemap\/0\.9"/.test(plan)) ecarts.push('sitemap.xml : espace de noms sitemaps.org absent');
    const listees = [...plan.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]).sort();
    const attendues = pages.filter((p) => !noindex(p.html)).map((p) => config.site + p.url).sort();
    for (const u of attendues) if (!listees.includes(u)) ecarts.push(`sitemap.xml : ${u} manquante`);
    for (const u of listees) if (!attendues.includes(u)) ecarts.push(`sitemap.xml : ${u} en trop (absente ou non indexable)`);
  }
  controle('C10', 'Plan du site : pages indexables seulement', ecarts);
}

// C11 — Accueil : bloc « Des expertises mobilisées » sans fournisseur cité, texte validé (DEC-VITRINE-035, v1.1.1).
{
  const texte = sansBalises(accueil).replace(/&#39;|&rsquo;/g, '’');
  const ecarts = [];
  if (/Merradis/i.test(accueil)) ecarts.push('/ : mention de Merradis Group dans l\'accueil');
  for (const phrase of [
    'Des expertises mobilisées selon votre projet.',
    'Pour vos besoins en hébergement, cloud, infrastructure et cybersécurité, nous nous appuyons sur les solutions et les acteurs du marché les plus adaptés à vos enjeux.',
    'Un interlocuteur unique pilote la démarche et coordonne les expertises nécessaires à la réussite de votre projet.',
  ]) if (!texte.includes(phrase)) ecarts.push(`/ : phrase attendue absente « ${phrase.slice(0, 60)}… »`);
  controle('C11', 'Accueil : bloc « Des expertises mobilisées » sans fournisseur cité', ecarts);
}

// L — Aucun lien interne cassé (liens, images, feuilles de style, icônes).
{
  const ecarts = [];
  for (const p of pages) {
    for (const m of p.html.matchAll(/\b(?:href|src)="(\/[^"]*)"/g)) {
      if (m[1].startsWith('//')) continue;
      if (!existeDansDist(m[1])) ecarts.push(`${p.url} → ${m[1]}`);
    }
  }
  controle('L', 'Aucun lien interne cassé', [...new Set(ecarts)]);
}

// --- Restitution --------------------------------------------------------------------------------
let echecs = 0;
for (const r of resultats) {
  console.log(`${r.ok ? 'OK    ' : 'ÉCHEC '} ${r.id.padEnd(4)} ${r.libelle}`);
  if (!r.ok) { echecs++; for (const e of r.ecarts.slice(0, 8)) console.log(`         - ${e}`); if (r.ecarts.length > 8) console.log(`         … et ${r.ecarts.length - 8} autres`); }
}
console.log(`\n${resultats.length - echecs}/${resultats.length} contrôles statiques au vert (${pages.length} pages).`);
const sortie = process.argv.indexOf('--json');
if (sortie > 0) writeFileSync(process.argv[sortie + 1], JSON.stringify({ pages: pages.map((p) => p.url), resultats }, null, 2));
process.exit(echecs ? 1 : 0);
