# syntax=docker/dockerfile:1.7

ARG NODE_VERSION=20.19.0

FROM node:${NODE_VERSION}-bookworm-slim AS base
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1

FROM base AS deps
RUN apt-get update \
  && apt-get install -y --no-install-recommends openssl ca-certificates curl \
  && rm -rf /var/lib/apt/lists/*
COPY package.json package-lock.json* ./
RUN npm ci

FROM base AS builder
ENV NODE_ENV=production
COPY --from=deps /app/node_modules ./node_modules
COPY . .
ARG PRISMA_GENERATE_DATABASE_URL="postgresql://placeholder:placeholder@localhost:5432/placeholder?schema=public"
ARG PRISMA_GENERATE_SHADOW_DATABASE_URL="postgresql://placeholder:placeholder@localhost:5432/placeholder_shadow?schema=public"
RUN DATABASE_URL="$PRISMA_GENERATE_DATABASE_URL" \
  SHADOW_DATABASE_URL="$PRISMA_GENERATE_SHADOW_DATABASE_URL" \
  npx prisma generate
RUN DATABASE_URL="$PRISMA_GENERATE_DATABASE_URL" \
  SHADOW_DATABASE_URL="$PRISMA_GENERATE_SHADOW_DATABASE_URL" \
  NOTE_OWNER_SECRET="docker-build-placeholder" \
  npm run build

FROM node:${NODE_VERSION}-bookworm-slim AS runner
RUN apt-get update \
  && apt-get install -y --no-install-recommends openssl ca-certificates curl \
  && rm -rf /var/lib/apt/lists/*
WORKDIR /app
ENV NODE_ENV=production \
  NEXT_TELEMETRY_DISABLED=1 \
  PORT=80 \
  SKIP_PRISMA_MIGRATE=1
RUN groupadd --system --gid 1001 nodejs \
  && useradd --system --uid 1001 nextjs
COPY --from=builder /app/.next/standalone ./
COPY --from=builder /app/.next/static ./.next/static
COPY --from=builder /app/public ./public
COPY --from=builder /app/package.json ./package.json
COPY --from=builder /app/package-lock.json ./package-lock.json
COPY --from=builder /app/node_modules ./node_modules
RUN npm prune --omit=dev --no-audit --no-fund
COPY --from=builder /app/prisma ./prisma
COPY --from=builder /app/entrypoint.sh ./entrypoint.sh
RUN chmod +x /app/entrypoint.sh
USER nextjs
ENTRYPOINT ["./entrypoint.sh"]
EXPOSE 80
CMD ["node", "server.js"]
