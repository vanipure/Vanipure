# Dockerfile for Render / Railway / Cloud Run
FROM node:20-slim

# Install FFmpeg with modern audio codecs
RUN apt-get update && \
    apt-get install -y --no-install-recommends ffmpeg ca-certificates && \
    rm -rf /var/lib/apt/lists/*

WORKDIR /app

# Copy package files
COPY package*.json ./

# Install all dependencies
RUN npm ci

# Copy full application code
COPY . .

# Build frontend production bundle
RUN npm run build

# Expose port (Render automatically injects PORT)
ENV PORT=3000
ENV NODE_ENV=production
EXPOSE 3000

# Start server
CMD ["npm", "start"]
