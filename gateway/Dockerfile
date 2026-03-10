FROM node:20-slim
WORKDIR /app

COPY package.json package-lock.json ./
COPY gateway/package.json ./gateway/
RUN mkdir -p api dashboard
COPY api/package.json ./api/
COPY dashboard/package.json ./dashboard/

RUN npm install --workspace=gateway

COPY tsconfig.base.json ./
COPY gateway/ ./gateway/

EXPOSE 3000
CMD ["npx", "tsx", "gateway/src/index.ts"]
