FROM node:24-slim

WORKDIR /app

RUN apt-get update && apt-get install -y --no-install-recommends curl ca-certificates && rm -rf /var/lib/apt/lists/*

COPY backend/package.json backend/package-lock.json ./
RUN npm ci --no-audit --no-fund --foreground-scripts

COPY --chown=node:node backend/src ./src
COPY --chown=node:node backend/migrations ./migrations
COPY --chown=node:node backend/seeds ./seeds
COPY --chown=node:node backend/scripts ./scripts
COPY --chown=node:node backend/cloudflare.config.ts backend/tsconfig.json backend/docker-entrypoint.sh ./
COPY --chown=node:node public/ /public-assets/

RUN sed -i 's/\r$//' /app/docker-entrypoint.sh \
 && chmod +x /app/docker-entrypoint.sh \
 && mkdir -p /app/.cloudflare \
 && chown node:node /app/.cloudflare

USER node

ENV NODE_ENV=production
ENV APP_ENV=docker
ENV ALLOW_DEMO_OTP=true
ENV DEMO_OTP_CODE=123456
ENV XDG_CONFIG_HOME=/app/.cloudflare/xdg
ENV PORT=8787

EXPOSE 8787

HEALTHCHECK --interval=10s --timeout=5s --start-period=25s --retries=6 \
  CMD curl -fsS http://127.0.0.1:8787/v1/health || exit 1

ENTRYPOINT ["/app/docker-entrypoint.sh"]
