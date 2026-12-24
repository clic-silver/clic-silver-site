// Contrôles en navigateur du lot des dix corrections (DEC-VITRINE-033) : débordement horizontal des 20 pages à 360, 375, 768
// et 1280 px (C3), bouton d'appel visible au premier écran mobile (C1), captures. Hors du site publié.
// Usage : node controles/navigateur.mjs --base <origine> [--captures <préfixe>] [--json fichier]
// La liste des pages vient du site construit (dist/), l'origine peut être le serveur local ou la production (lecture seule).
import { readdirSync, statSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { createRequire } from 'node:module';
import { config, racine } from './config.mjs';

const arg = (nom) => { const i = process.argv.indexOf(nom); return i > 0 ? process.argv[i + 1] : undefined; };
const base = (arg('--base') ?? `http://127.0.0.1:${config.port}`).replace(/\/$/, '');
const prefixe = arg('--captures');
const { chromium } = createRequire(join(racine, 'package.json'))(config.playwright);

function pages(dossier) {
  const liste = [];
  for (const nom of readdirSync(dossier)) {
    const chemin = join(dossier, nom);
    if (statSync(chemin).isDirectory()) liste.push(...pages(chemin));
    else if (nom === 'index.html') liste.push('/' + relative(config.dist, chemin).split(sep).slice(0, -1).map((s) => s + '/').join(''));
  }
  return liste.sort();
}
if (!existsSync(config.dist)) { console.error(`Site construit introuvable : ${config.dist}`); process.exit(2); }
const adresses = pages(config.dist);
const largeurs = [360, 375, 768, 1280];
const ecranMobile = { width: 375, height: 667 };

const navigateur = await chromium.launch();
const resultats = [];

// C3 — Aucun débordement horizontal ; on nomme les éléments qui dépassent, sans leurs descendants.
{
  const ecarts = [];
  for (const largeur of largeurs) {
    const contexte = await navigateur.newContext({ viewport: { width: largeur, height: 900 } });
    const onglet = await contexte.newPage();
    for (const url of adresses) {
      await onglet.goto(base + url, { waitUntil: 'load' });
      const mesure = await onglet.evaluate(() => {
        const vue = document.documentElement.clientWidth;
        const depassent = [...document.body.querySelectorAll('*')].filter((e) => {
          const r = e.getBoundingClientRect();
          if (r.width === 0 || r.right <= vue + 0.5) return false;
          for (let p = e.parentElement; p && p !== document.body; p = p.parentElement) if (getComputedStyle(p).overflowX !== 'visible') return false;
          return true;
        });
        const racines = depassent.filter((e) => !depassent.some((a) => a !== e && a.contains(e)));
        const nom = (e) => e.tagName.toLowerCase() + (e.className && typeof e.className === 'string' ? '.' + e.className.trim().split(/\s+/).join('.') : '') + (e.textContent.trim() ? ` « ${e.textContent.trim().replace(/\s+/g, ' ').slice(0, 40)} »` : '');
        return { vue, page: document.documentElement.scrollWidth, elements: racines.slice(0, 3).map((e) => `${nom(e)} : +${Math.round(e.getBoundingClientRect().right - vue)} px`) };
      });
      if (mesure.page > mesure.vue) ecarts.push(`${url} à ${largeur} px : largeur ${mesure.page} px pour ${mesure.vue} px visibles (+${mesure.page - mesure.vue}) — ${mesure.elements.join(' ; ') || 'élément non identifié'}`);
    }
    await contexte.close();
  }
  resultats.push({ id: 'C3', libelle: `Aucun débordement horizontal (${adresses.length} pages × ${largeurs.join(', ')} px)`, ok: ecarts.length === 0, ecarts });
}

// C1 — Le bouton d'appel de l'accueil est entièrement visible au premier écran sur mobile (375 × 667).
{
  const contexte = await navigateur.newContext({ viewport: ecranMobile });
  const onglet = await contexte.newPage();
  await onglet.goto(base + '/', { waitUntil: 'load' });
  const cta = onglet.locator('.heros a', { hasText: 'Parlons de votre prochain projet.' });
  const ecarts = [];
  if (await cta.count() === 0) ecarts.push('aucun lien « Parlons de votre prochain projet. » dans le premier écran');
  else {
    const boite = await cta.first().boundingBox();
    if (!boite || boite.y < 0 || boite.y + boite.height > ecranMobile.height) ecarts.push(`bouton hors du premier écran (bas à ${boite ? Math.round(boite.y + boite.height) : '?'} px pour ${ecranMobile.height} px)`);
  }
  if (prefixe) { mkdirSync(config.captures, { recursive: true }); await onglet.screenshot({ path: join(config.captures, `${prefixe}-accueil-premier-ecran-375.png`) }); }
  await contexte.close();
  resultats.push({ id: 'C1v', libelle: 'Accueil : bouton d\'appel visible au premier écran mobile (375 × 667)', ok: ecarts.length === 0, ecarts });
}

// Captures avant / après, page entière, à 375 et 1280 px.
if (prefixe) {
  const capturees = ['/', '/nos-prestations/', '/nous-contacter/', '/actualites/'];
  for (const largeur of [375, 1280]) {
    const contexte = await navigateur.newContext({ viewport: { width: largeur, height: 900 } });
    const onglet = await contexte.newPage();
    for (const url of capturees) {
      await onglet.goto(base + url, { waitUntil: 'load' });
      const nom = url === '/' ? 'accueil' : url.replace(/\//g, '');
      await onglet.screenshot({ path: join(config.captures, `${prefixe}-${nom}-${largeur}.png`), fullPage: true });
    }
    await contexte.close();
  }
}
await navigateur.close();

let echecs = 0;
for (const r of resultats) {
  console.log(`${r.ok ? 'OK    ' : 'ÉCHEC '} ${r.id.padEnd(4)} ${r.libelle}`);
  if (!r.ok) { echecs++; for (const e of r.ecarts.slice(0, 12)) console.log(`         - ${e}`); if (r.ecarts.length > 12) console.log(`         … et ${r.ecarts.length - 12} autres`); }
}
console.log(`\n${resultats.length - echecs}/${resultats.length} contrôles navigateur au vert (origine : ${base}).`);
const sortie = arg('--json');
if (sortie) writeFileSync(sortie, JSON.stringify({ base, resultats }, null, 2));
process.exit(echecs ? 1 : 0);
