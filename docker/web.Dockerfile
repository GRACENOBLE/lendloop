# Dev image for the `web` service in docker-compose.yml: Node and pnpm only. The repo is
# mounted at /app at run time, and dependencies install into a volume on start.
FROM node:22-bookworm-slim

# The pnpm major that wrote pnpm-lock.yaml (its supply-chain policy runs on install).
RUN npm install --global pnpm@12.4.1

ENV NEXT_TELEMETRY_DISABLED=1

WORKDIR /app
EXPOSE 3000
