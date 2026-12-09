FROM node:22-bookworm-slim
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends openssl && rm -rf /var/lib/apt/lists/*
COPY package*.json ./
COPY apps/server/package.json apps/server/
COPY apps/web/package.json apps/web/
COPY packages/shared/package.json packages/shared/
RUN npm ci
COPY apps apps
COPY packages packages
COPY prisma prisma
RUN npm run db:generate -w @dreams/server
CMD ["sh", "-c", "npm run db:migrate -w @dreams/server && npm run seed -w @dreams/server && exec node --import tsx apps/server/src/index.ts"]
