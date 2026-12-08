# Dev image for the `web` service in docker-compose.yml: Node and pnpm only. The repo is
# mounted at /app at run time, and dependencies install into a volume on start.
FROM node:22-bookworm-slim@sha256:be979e5523c76fa4d5ca4ebd3099078f220aa47ec39c48ad5b5df9314debd6eb

# Keep in step with packageManager in package.json (pnpm's supply-chain policy runs on install).
RUN npm install --global pnpm@12.4.1

ENV NEXT_TELEMETRY_DISABLED=1

WORKDIR /app
EXPOSE 3000
