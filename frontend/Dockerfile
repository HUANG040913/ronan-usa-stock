# Stage 1: Build React + Vite PWA
FROM node:22-alpine AS builder

WORKDIR /app
COPY package.json package-lock.json* ./
RUN npm install --no-audit --no-fund

COPY . .
RUN npm run build

# Stage 2: Lightweight Caddy runtime serving SPA + reverse proxy to backend
FROM caddy:2-alpine

COPY --from=builder /app/dist /srv
