FROM node:22-alpine AS build
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci
COPY . .

# Vite incorporates these public URLs into the static files at build time.
ARG VITE_PRODUCTS_CSV_URL
ARG VITE_CATEGORIES_CSV_URL
ARG VITE_HOME_CSV_URL
ARG VITE_THEME_CSV_URL
ARG VITE_SOCIALS_CSV_URL
ARG VITE_BANK_CSV_URL
ARG VITE_SUPABASE_URL
ARG VITE_SUPABASE_ANON_KEY
ARG VITE_ORDER_ENDPOINT_URL
ARG VITE_TURNSTILE_SITE_KEY
RUN npm run build

FROM node:22-alpine AS runtime
WORKDIR /app
ENV NODE_ENV=production PORT=80 ORDER_RATE_LIMIT_FILE=/app/data/order-rate-limits.sqlite
COPY --from=build --chown=node:node /app/dist ./dist
COPY --chown=node:node deploy/server.mjs deploy/order-rate-limit.mjs ./deploy/
COPY --chown=node:node supabase/functions/create-order/handler.mjs ./supabase/functions/create-order/handler.mjs
RUN mkdir -p /app/data && chown node:node /app/data
USER node
EXPOSE 80
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s CMD node -e "fetch('http://127.0.0.1:80/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "deploy/server.mjs"]
