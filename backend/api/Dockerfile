# Express API (backend/api). Configuration comes from the environment (see .env.example); no secrets are baked in.
FROM node:24-bookworm-slim
ENV NODE_ENV=production
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund && mkdir -p uploads && chown node:node uploads
COPY src ./src
COPY scripts/create-account.js ./scripts/create-account.js
USER node
EXPOSE 4000
CMD ["node", "src/server.js"]
