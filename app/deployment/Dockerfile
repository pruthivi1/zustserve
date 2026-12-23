FROM node:24-bookworm-slim@sha256:57701ab7c5e907b8a28c043c4ae5dad66156fc2016bc05602f07d688cf2c0202
WORKDIR /app/app
COPY package*.json ./
RUN npm ci --omit=dev --ignore-scripts && mkdir -p /app/data && chown node:node /app/data
COPY backend/ ./backend/
COPY frontend/ ./frontend/
COPY scripts/ ./scripts/
ENV HOST=0.0.0.0 PORT=4173 DATA_DIR=/app/data
USER node
EXPOSE 4173
CMD ["node","backend/server.mjs"]
