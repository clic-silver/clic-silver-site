#!/usr/bin/env bash
# Contrôles du lot des dix corrections (DEC-VITRINE-033), hors du site publié.
# Construit le site dans l'image Node épinglée du Dockerfile (Node 22.23.4), extrait dist/, le sert en local, puis lance
# les contrôles statiques et navigateur. Réglages : .env (défauts dans .env.example).
# Usage : controles/lancer.sh [préfixe des captures, ex. avant | apres]
set -euo pipefail
cd "$(dirname "$0")/.."
set -a; source .env.example; [ -f .env ] && source .env; set +a
image="${VITRINE_NOM}-controles"

docker build -q --target construction -t "$image" . >/dev/null
conteneur=$(docker create "$image")
rm -rf dist && docker cp "$conteneur":/app/dist ./dist >/dev/null && docker rm "$conteneur" >/dev/null

python3 -m http.server "$CONTROLES_PORT" --bind 127.0.0.1 --directory dist >/dev/null 2>&1 &
serveur=$!
trap 'kill $serveur 2>/dev/null' EXIT
for _ in $(seq 20); do curl -fs -o /dev/null "http://127.0.0.1:$CONTROLES_PORT/" && break; sleep 0.25; done

statut=0
node controles/statiques.mjs || statut=1
echo
node controles/navigateur.mjs --base "http://127.0.0.1:$CONTROLES_PORT" ${1:+--captures "$1"} || statut=1
exit $statut
