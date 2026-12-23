FROM node:24-slim

WORKDIR /app

RUN apt-get update && apt-get install -y --no-install-recommends curl ca-certificates && rm -rf /var/lib/apt/lists/*

COPY backend/package.json backend/package-lock.json* ./
RUN npm install --no-audit --no-fund --foreground-scripts

COPY backend/src ./src
COPY backend/migrations ./migrations
COPY backend/seeds ./seeds
COPY backend/scripts ./scripts
COPY backend/cloudflare.config.ts backend/tsconfig.json backend/docker-entrypoint.sh ./
COPY public/ /public-assets/

RUN sed -i 's/\r$//' /app/docker-entrypoint.sh && chmod +x /app/docker-entrypoint.sh

ENV NODE_ENV=development
ENV APP_ENV=docker
ENV ALLOW_DEMO_OTP=true
ENV DEMO_OTP_CODE=123456
ENV XDG_CONFIG_HOME=/app/.cloudflare/xdg
ENV PORT=8787

EXPOSE 8787

HEALTHCHECK --interval=10s --timeout=5s --start-period=25s --retries=6 \
  CMD curl -fsS http://127.0.0.1:8787/v1/health || exit 1

ENTRYPOINT ["/app/docker-entrypoint.sh"]
