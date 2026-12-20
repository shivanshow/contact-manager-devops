FROM node:22-bookworm-slim

ENV NODE_ENV=production
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci --omit=dev

COPY --chown=node:node src ./src
COPY --chown=node:node db ./db
RUN chown -R node:node /app

USER node

EXPOSE 3002

CMD ["sh", "-c", "npm run migrate && exec npm start"]
