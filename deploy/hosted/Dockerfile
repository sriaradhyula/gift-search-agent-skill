FROM node:24-bookworm-slim
WORKDIR /app
COPY LICENSE NOTICE package.json ./
COPY deploy/hosted/package*.json ./deploy/hosted/
RUN npm ci --prefix deploy/hosted --omit=dev --ignore-scripts
COPY deploy/hosted/server.js deploy/hosted/live-proxy.js deploy/hosted/registration.json ./deploy/hosted/
COPY server/dashboard-assets.js server/hosted-session.js ./server/
COPY docs/ ./docs/
USER node
EXPOSE 8080
CMD ["node", "deploy/hosted/server.js"]
