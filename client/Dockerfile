FROM node:22-bookworm-slim AS builder
WORKDIR /app

COPY package.json package-lock.json* tsconfig.base.json ./
COPY shared/package.json shared/tsconfig.json ./shared/
COPY client/package.json client/tsconfig.json ./client/
COPY server/package.json ./server/

RUN npm install --workspace=@fitledger/shared --workspace=@fitledger/client --include-workspace-root

COPY shared ./shared
COPY client ./client

RUN npm run build -w shared && npm run build -w client

FROM nginx:1.27-alpine AS runner
COPY client/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=builder /app/client/dist /usr/share/nginx/html

EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]
