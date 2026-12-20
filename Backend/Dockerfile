# Supported Node LTS
FROM node:22-alpine

ENV NODE_ENV=production
WORKDIR /usr/src/app

# Dependency layer (reproducible install, no dev dependencies)
COPY package*.json ./
RUN npm ci --omit=dev && npm cache clean --force

# Application source, owned by the unprivileged "node" user
COPY --chown=node:node . .
RUN mkdir -p uploads && chown node:node uploads

# Do not run as root
USER node

EXPOSE 5000
HEALTHCHECK --interval=30s --timeout=5s --retries=3 \
  CMD wget -qO- http://localhost:5000/api/health || exit 1

CMD ["node", "server.js"]
