FROM node:24-bookworm-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY tsconfig.json tsconfig.build.json ./
COPY src ./src
RUN npm run build

FROM node:24-bookworm-slim
ENV NODE_ENV=production HOST=0.0.0.0 PORT=4000
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY --from=build /app/dist ./dist
COPY scripts/apply-chat-schema.mjs ./scripts/apply-chat-schema.mjs
COPY sql/schema.sql ./sql/schema.sql
USER node
EXPOSE 4000
CMD ["sh", "-c", "node scripts/apply-chat-schema.mjs && node dist/server.js"]
