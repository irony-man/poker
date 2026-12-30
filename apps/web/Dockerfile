# Next.js web — NEXT_PUBLIC_* baked in at build time
FROM node:22-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
COPY packages/engine/package.json ./packages/engine/
COPY packages/gadha-engine/package.json ./packages/gadha-engine/
COPY packages/teenpatti-engine/package.json ./packages/teenpatti-engine/
COPY packages/protocol/package.json ./packages/protocol/
COPY packages/db/package.json ./packages/db/
COPY apps/server/package.json ./apps/server/
COPY apps/web/package.json ./apps/web/
RUN npm ci

FROM node:22-alpine AS build
WORKDIR /app
ARG NEXT_PUBLIC_SITE_URL=https://pokr.site
# production is indexable; staging sends noindex on every response.
ARG SITE_ENV=production
ARG NEXT_PUBLIC_ADMIN_URL=
ARG NEXT_PUBLIC_TASK_TRACKER_URL=
ARG NEXT_PUBLIC_API_URL=http://localhost:4000
ARG NEXT_PUBLIC_WS_URL=ws://localhost:4000/ws
ARG NEXT_PUBLIC_ASSETS_URL=
ARG NEXT_PUBLIC_GA_MEASUREMENT_ID=
ARG NEXT_PUBLIC_GA_ENABLE_IN_DEV=
ARG NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION=
ARG NEXT_PUBLIC_BING_SITE_VERIFICATION=
ARG NEXT_PUBLIC_YANDEX_VERIFICATION=
ARG NEXT_PUBLIC_GOOGLE_CLIENT_ID=
ARG NEXT_PUBLIC_INSTAGRAM_ENABLED=
ARG NEXT_PUBLIC_LEGAL_OPERATOR_NAME=
ARG NEXT_PUBLIC_LEGAL_CONTACT_EMAIL=
ARG NEXT_PUBLIC_LEGAL_JURISDICTION=
# In-compose Nest host for Next /api rewrites (baked at build — not the public site URL).
ARG API_REWRITE_TARGET=http://server:4000
ENV NEXT_PUBLIC_SITE_URL=$NEXT_PUBLIC_SITE_URL \
    SITE_ENV=$SITE_ENV \
    NEXT_PUBLIC_ADMIN_URL=$NEXT_PUBLIC_ADMIN_URL \
    NEXT_PUBLIC_TASK_TRACKER_URL=$NEXT_PUBLIC_TASK_TRACKER_URL \
    NEXT_PUBLIC_API_URL=$NEXT_PUBLIC_API_URL \
    NEXT_PUBLIC_WS_URL=$NEXT_PUBLIC_WS_URL \
    NEXT_PUBLIC_ASSETS_URL=$NEXT_PUBLIC_ASSETS_URL \
    NEXT_PUBLIC_GA_MEASUREMENT_ID=$NEXT_PUBLIC_GA_MEASUREMENT_ID \
    NEXT_PUBLIC_GA_ENABLE_IN_DEV=$NEXT_PUBLIC_GA_ENABLE_IN_DEV \
    NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION=$NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION \
    NEXT_PUBLIC_BING_SITE_VERIFICATION=$NEXT_PUBLIC_BING_SITE_VERIFICATION \
    NEXT_PUBLIC_YANDEX_VERIFICATION=$NEXT_PUBLIC_YANDEX_VERIFICATION \
    NEXT_PUBLIC_GOOGLE_CLIENT_ID=$NEXT_PUBLIC_GOOGLE_CLIENT_ID \
    NEXT_PUBLIC_INSTAGRAM_ENABLED=$NEXT_PUBLIC_INSTAGRAM_ENABLED \
    NEXT_PUBLIC_LEGAL_OPERATOR_NAME=$NEXT_PUBLIC_LEGAL_OPERATOR_NAME \
    NEXT_PUBLIC_LEGAL_CONTACT_EMAIL=$NEXT_PUBLIC_LEGAL_CONTACT_EMAIL \
    NEXT_PUBLIC_LEGAL_JURISDICTION=$NEXT_PUBLIC_LEGAL_JURISDICTION \
    API_REWRITE_TARGET=$API_REWRITE_TARGET
COPY --from=deps /app ./
COPY packages/engine ./packages/engine
COPY packages/gadha-engine ./packages/gadha-engine
COPY packages/teenpatti-engine ./packages/teenpatti-engine
COPY packages/protocol ./packages/protocol
COPY apps/web ./apps/web
COPY config ./config
# Minimal stubs so workspace graph resolves
RUN mkdir -p packages/db/src apps/server/src \
  && echo 'export {};' > packages/db/src/index.ts \
  && echo 'export {};' > apps/server/src/index.ts \
  && printf '{"compilerOptions":{"outDir":"dist","rootDir":"src","module":"NodeNext","moduleResolution":"NodeNext","target":"ES2022","skipLibCheck":true},"include":["src"]}' > packages/db/tsconfig.json \
  && cp packages/db/tsconfig.json apps/server/tsconfig.json
RUN npm run build -w @poker/protocol -w @poker/engine -w @poker/gadha-engine -w @poker/teenpatti-engine && npm run build -w @poker/web

FROM node:22-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV PORT=3000
ENV HOSTNAME=0.0.0.0
COPY --from=build /app/package.json ./
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/packages/engine ./packages/engine
COPY --from=build /app/packages/gadha-engine ./packages/gadha-engine
COPY --from=build /app/packages/teenpatti-engine ./packages/teenpatti-engine
COPY --from=build /app/packages/protocol ./packages/protocol
COPY --from=build /app/apps/web ./apps/web
EXPOSE 3000
WORKDIR /app/apps/web
CMD ["npx", "next", "start", "-p", "3000", "-H", "0.0.0.0"]
