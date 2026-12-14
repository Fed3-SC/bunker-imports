# Imagen de producción en dos etapas. La configuración llega por variables
# de entorno: .env, logs, uploads y tests quedan afuera (.dockerignore).

ARG NODE_VERSION=22-alpine

# Dependencias de producción
FROM node:${NODE_VERSION} AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts && npm cache clean --force

# Imagen final
FROM node:${NODE_VERSION} AS runtime

RUN apk add --no-cache tzdata
ENV TZ=America/Argentina/Buenos_Aires \
    NODE_ENV=production \
    PORT=5000

WORKDIR /app

COPY --from=deps --chown=node:node /app/node_modules ./node_modules
COPY --chown=node:node package.json server.js index.html ./
COPY --chown=node:node src-backend/ ./src-backend/
COPY --chown=node:node src/ ./src/
COPY --chown=node:node admin/ ./admin/

# Se montan como volúmenes en docker-compose
RUN mkdir -p uploads/users uploads/licenses uploads/receipts uploads/delivery-receipts logs \
    && chown -R node:node uploads logs

USER node

EXPOSE 5000

# Con node porque la imagen alpine no trae curl
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||5000)+'/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["node", "server.js"]
