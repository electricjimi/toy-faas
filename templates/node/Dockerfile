FROM node:20-slim
WORKDIR /app
RUN npm install --no-save js-yaml
COPY wrapper.js .
COPY function/ ./function/
RUN cd function && [ -f package.json ] && npm install --production || true
EXPOSE 8080
CMD ["node", "wrapper.js"]
