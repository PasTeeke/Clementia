# syntax=docker/dockerfile:1
FROM node:24-alpine

ENV NODE_ENV=production
RUN apk add --no-cache tini wget

WORKDIR /app

RUN apk add --no-cache openssl openssl-dev libc6-compat

# Dépendances de production (prisma est en dependencies pour rester disponible au runtime)
COPY package*.json ./
RUN npm ci --omit=dev || npm install --omit=dev

# Génération du client Prisma (nécessite un accès réseau au build pour les moteurs)
COPY prisma ./prisma
RUN npx prisma generate

COPY src ./src
COPY public ./public
COPY docker-entrypoint.sh ./

RUN chmod +x docker-entrypoint.sh && mkdir -p /app/uploads && chown -R node:node /app
USER node

EXPOSE 4000

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD wget -qO- http://127.0.0.1:4000/api/health || exit 1

# tini = PID 1 pour une bonne gestion des signaux (arrêt propre)
ENTRYPOINT ["/sbin/tini", "--"]
CMD ["./docker-entrypoint.sh"]
