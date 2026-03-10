FROM node:20-slim
WORKDIR /app

# Copy workspace root files needed for install
COPY package.json package-lock.json ./
COPY api/package.json ./api/
# We need dummy workspace dirs for npm to work
RUN mkdir -p gateway dashboard

COPY gateway/package.json ./gateway/
COPY dashboard/package.json ./dashboard/

RUN npm install --workspace=api

COPY tsconfig.base.json ./
COPY api/ ./api/

EXPOSE 3002
CMD ["npx", "tsx", "api/src/index.ts"]
