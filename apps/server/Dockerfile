# Monorepo-aware production image for the game server
FROM node:22-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
COPY packages/engine/package.json ./packages/engine/
COPY packages/ludo-engine/package.json ./packages/ludo-engine/
COPY packages/snakes-engine/package.json ./packages/snakes-engine/
COPY packages/memory-engine/package.json ./packages/memory-engine/
COPY packages/courtpiece-engine/package.json ./packages/courtpiece-engine/
COPY packages/gadha-engine/package.json ./packages/gadha-engine/
COPY packages/teenpatti-engine/package.json ./packages/teenpatti-engine/
COPY packages/protocol/package.json ./packages/protocol/
COPY packages/db/package.json ./packages/db/
COPY apps/server/package.json ./apps/server/
COPY apps/web/package.json ./apps/web/
RUN npm ci

FROM node:22-alpine AS build
WORKDIR /app
COPY --from=deps /app ./
COPY packages ./packages
COPY apps/server ./apps/server
COPY config ./config
RUN npm run build -w @poker/protocol -w @poker/engine -w @poker/ludo-engine -w @poker/snakes-engine -w @poker/memory-engine -w @poker/courtpiece-engine -w @poker/gadha-engine -w @poker/teenpatti-engine -w @poker/db -w @poker/server \
  && npm prune --omit=dev

FROM node:22-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV PORT=4000
ENV DATA_DIR=/app/data
RUN mkdir -p /app/data
COPY --from=build /app/package.json ./
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/packages/engine ./packages/engine
COPY --from=build /app/packages/ludo-engine ./packages/ludo-engine
COPY --from=build /app/packages/snakes-engine ./packages/snakes-engine
COPY --from=build /app/packages/memory-engine ./packages/memory-engine
COPY --from=build /app/packages/courtpiece-engine ./packages/courtpiece-engine
COPY --from=build /app/packages/gadha-engine ./packages/gadha-engine
COPY --from=build /app/packages/teenpatti-engine ./packages/teenpatti-engine
COPY --from=build /app/packages/protocol ./packages/protocol
COPY --from=build /app/packages/db ./packages/db
COPY --from=build /app/apps/server ./apps/server
COPY --from=build /app/config ./config
EXPOSE 4000
WORKDIR /app/apps/server
CMD ["node", "dist/main.js"]
