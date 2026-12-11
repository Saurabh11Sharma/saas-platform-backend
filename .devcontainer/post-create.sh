#!/usr/bin/env bash
set -euo pipefail

npm install --global npm@11.6.2
test "$(npm --version)" = "11.6.2"
node --version
npm --version
npm ci --no-audit --no-fund
