FROM node:20-slim AS build
WORKDIR /app

COPY package.json package-lock.json ./
COPY dashboard/package.json ./dashboard/
RUN mkdir -p api gateway
COPY api/package.json ./api/
COPY gateway/package.json ./gateway/

RUN npm install --workspace=dashboard

COPY tsconfig.base.json ./
COPY dashboard/ ./dashboard/

RUN cd dashboard && npx vite build

FROM nginx:alpine
COPY --from=build /app/dashboard/dist /usr/share/nginx/html
COPY dashboard/nginx.conf /etc/nginx/conf.d/default.conf
EXPOSE 3001
CMD ["nginx", "-g", "daemon off;"]
