#!/bin/sh
set -e

echo "Synchronisation du schéma de base de données…"
n=0
until npx prisma db push --skip-generate; do
  n=$((n + 1))
  if [ "$n" -ge 10 ]; then
    echo "Base de données injoignable après $n tentatives, abandon."
    exit 1
  fi
  echo "Base non prête, nouvel essai dans 3 s ($n/10)…"
  sleep 3
done

echo "Initialisation des données de référence…"
node prisma/seed.js

echo "Démarrage de l'API…"
exec node src/index.js
