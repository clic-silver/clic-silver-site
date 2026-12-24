// Réglages des contrôles (DEC-VITRINE-033, règle « rien en dur ») : défauts dans .env.example, surcharge par .env puis par l'environnement.
import { readFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const racine = join(dirname(fileURLToPath(import.meta.url)), '..');

function lire(fichier) {
  const chemin = join(racine, fichier);
  if (!existsSync(chemin)) return {};
  const valeurs = {};
  for (const ligne of readFileSync(chemin, 'utf8').split('\n')) {
    const m = ligne.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m) valeurs[m[1]] = m[2];
  }
  return valeurs;
}

const env = { ...lire('.env.example'), ...lire('.env'), ...process.env };

// Le domaine public vient de la configuration Astro (DEC-VITRINE-027), pas d'une copie.
const astro = readFileSync(join(racine, 'astro.config.mjs'), 'utf8').match(/site:\s*'([^']+)'/);

export const config = {
  port: Number(env.CONTROLES_PORT),
  captures: join(racine, env.CONTROLES_CAPTURES),
  playwright: env.CONTROLES_PLAYWRIGHT || 'playwright',
  pagesAttendues: Number(env.CONTROLES_PAGES_ATTENDUES),
  site: astro ? astro[1].replace(/\/$/, '') : '',
  dist: join(racine, 'dist'),
};
