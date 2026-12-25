FROM node:22-slim

WORKDIR /app

# Copy package manifests first for better Docker layer caching
COPY package*.json ./
RUN npm install --legacy-peer-deps

# Copy application source and build the frontend bundle
COPY . .
RUN npm run build

ENV NODE_ENV=production
ENV PORT=8080

EXPOSE 8080

CMD ["node", "server.ts"]
