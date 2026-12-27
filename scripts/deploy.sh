#!/bin/sh
# Puts the game online: first the backend, then the page. Source maps go to Sentry, so its stack traces show real code,
# and are deleted before the page is uploaded. Needs the Sentry CLI (sentry auth login).
set -eu
cd "$(dirname "$0")/.."
export VITE_RELEASE="big-mouth@$(git rev-parse --short HEAD)"
npx convex deploy --yes
npx @convex-dev/static-hosting deploy --skip-convex --build-command "npm run build:release"
