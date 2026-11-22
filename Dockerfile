# ==============================================================
# BUNKER IMPORTS — Dockerfile de Producción
# Multi-stage / imagen ligera oficial de Node.js (Alpine)
# ==============================================================

FROM node:20-alpine AS base

# Instalar dependencias del sistema mínimas si fueran requeridas
RUN apk add --no-cache tzdata
ENV TZ=America/Argentina/Buenos_Aires

WORKDIR /app

# Definir variables de entorno por defecto
ENV NODE_ENV=production
ENV PORT=5000

# 1. Copiar manifiestos de paquetes e instalar dependencias de producción
COPY package*.json ./
RUN npm ci --omit=dev --ignore-scripts && npm cache clean --force

# 2. Copiar el código fuente y activos estáticos de la aplicación
COPY server.js ./
COPY src-backend/ ./src-backend/
COPY admin/ ./admin/
COPY src/ ./src/
COPY index.html ./
COPY README.md ./
COPY .env.example ./

# 3. Crear directorios persistentes de uploads y logs con permisos del usuario no-root
RUN mkdir -p /app/uploads/users /app/uploads/licenses /app/uploads/delivery-receipts /app/uploads/receipts /app/logs \
    && chown -R node:node /app

# 4. Cambiar a usuario sin privilegios por seguridad
USER node

# 5. Declarar volúmenes persistentes para que uploads y logs no se pierdan al reiniciar
VOLUME ["/app/uploads", "/app/logs"]

# 6. Puerto expuesto
EXPOSE 5000

# 7. Healthcheck nativo del contenedor
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD wget --no-verbose --tries=1 --spider http://localhost:5000/api/health || exit 1

# 8. Comando de arranque
CMD ["node", "server.js"]

