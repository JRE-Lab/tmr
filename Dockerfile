# TMR — multi-stage: build the React SPA, then run the API serving it.

# Stage 1: build the SPA (web/ -> web/dist)
FROM node:20-slim AS web
WORKDIR /web
COPY web/package.json web/package-lock.json ./
RUN npm install --no-audit --no-fund
COPY web/ ./
RUN npm run build

# Stage 2: runtime — Fastify API + the built SPA
FROM node:20-slim
WORKDIR /app
COPY package.json package-lock.json ./
# npm install (not ci) so the build is robust to cross-platform lock drift.
RUN npm install --no-audit --no-fund
COPY . .
COPY --from=web /web/dist ./web/dist

ENV PORT=3020
ENV HOST=0.0.0.0
ENV BATCHDATA_SANDBOX=true
EXPOSE 3020

CMD ["npx", "tsx", "src/server/main.ts"]
