FROM node:22-alpine AS builder
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY tsconfig*.json ./
COPY src ./src
RUN npm run build

FROM node:22-alpine AS runner
RUN apk add --no-cache postgresql16-client tzdata && \
    cp /usr/share/zoneinfo/America/Sao_Paulo /etc/localtime && \
    echo "America/Sao_Paulo" > /etc/timezone && \
    mkdir -p /backups/daily /backups/deleted_stores && \
    chown -R node:node /backups
WORKDIR /app
ENV NODE_ENV=production
COPY --chown=node:node package*.json ./
USER node
RUN npm ci --omit=dev && npm cache clean --force
COPY --chown=node:node --from=builder /app/dist ./dist
EXPOSE 3333
CMD ["node", "dist/main.js"]
