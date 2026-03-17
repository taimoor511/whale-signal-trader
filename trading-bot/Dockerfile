FROM node:20-alpine

WORKDIR /app

# Install dependencies
COPY package*.json ./
RUN npm ci --only=production

# Copy TypeScript config and source
COPY tsconfig.json ./
COPY src/ ./src/

# Build TypeScript
RUN npm run build

# Run as non-root user
RUN adduser -D -u 1000 trader && chown -R trader:trader /app
USER trader

CMD ["node", "dist/main.js"]
