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

FROM nginx:1.27-alpine AS runtime
COPY deploy/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 80
