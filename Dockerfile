FROM node:24-bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg ca-certificates && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY package*.json ./
RUN npm ci --no-fund --no-audit
COPY . .
ENV NEXT_TELEMETRY_DISABLED=1
RUN npm run build
RUN chown -R node:node .next && chmod -R a+rX /app
USER node
ENV NODE_ENV=production
EXPOSE 3000
CMD ["npm","start"]
