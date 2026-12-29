#!/bin/zsh
set -eu
export WEB_ORIGIN=http://localhost:3013 API_INTERNAL_URL=http://127.0.0.1:4013 API_PORT=4013
for port in 3013 4013; do
  if lsof -nP -iTCP:$port -sTCP:LISTEN >/dev/null; then
    echo "Port $port is in use. Check $WEB_ORIGIN before starting another copy."
    exit 1
  fi
done
if [[ -z "${DATABASE_URL:-}" && -f .env.local ]] && grep -qx 'START_COMPOSE_DB=1' .env.local; then
  docker compose up -d --wait db
fi
DATABASE_URL=$(node -e '
  for (const file of [".env.local", ".env"]) {
    if (require("node:fs").existsSync(file)) process.loadEnvFile(file);
  }
  process.stdout.write(process.env.DATABASE_URL || "");
')
if [[ -z "$DATABASE_URL" ]]; then
  DATABASE_URL="postgresql://$(whoami)@127.0.0.1:5432/wedding_sprint13"
  export PATH="$(brew --prefix postgresql@17)/bin:$PATH"
  if ! pg_isready -q -d "$DATABASE_URL"; then
    brew services start postgresql@17
    for i in {1..30}; do
      pg_isready -q -d "$DATABASE_URL" && break
      sleep 1
    done
  fi
fi
export DATABASE_URL
echo 'SELECT 1' | prisma db execute --stdin --schema prisma/schema.prisma >/dev/null
(cd apps/api && exec node dist/main.js) &
api_pid=$!
trap 'kill "$api_pid" 2>/dev/null || true' EXIT
for i in {1..30}; do
  if curl -fs "$API_INTERNAL_URL/api/health" >/dev/null; then
    PORT=3013 npm run web
    exit 0
  fi
  kill -0 "$api_pid"
  sleep 1
done
echo 'API startup timed out.'
exit 1
