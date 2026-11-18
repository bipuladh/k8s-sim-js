# Build stage
FROM node:20-alpine AS builder

WORKDIR /app

RUN corepack enable

# Root deps
COPY package*.json ./
RUN npm ci

# Admin UI deps (pnpm)
COPY admin-ui/package.json admin-ui/pnpm-lock.yaml admin-ui/.npmrc ./admin-ui/
RUN pnpm install --dir admin-ui --frozen-lockfile

COPY . .

# Build admin UI into public/admin, then Nest
RUN pnpm --dir admin-ui run build
RUN npm run build

# Production stage
FROM node:20-alpine

WORKDIR /app

COPY package*.json ./
RUN npm ci --omit=dev && npm cache clean --force

COPY --from=builder /app/dist ./dist
COPY --from=builder /app/public ./public

EXPOSE 8443

CMD ["node", "dist/main"]
