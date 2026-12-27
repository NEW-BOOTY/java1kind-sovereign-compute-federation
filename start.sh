#!/usr/bin/env bash
# Copyright © 2026 Devin B. Royal. All Rights Reserved.
# No-Docker run path: plain tests + wrangler dev with local D1.
set -euo pipefail
cd "$(dirname "$0")"
node tests.mjs
exec npx wrangler dev
# Copyright © 2026 Devin B. Royal. All Rights Reserved.
