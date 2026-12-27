# Sovereign Compute Federation

Created by Devin B. Royal

Copyright © 2026 Devin B. Royal. All Rights Reserved.

## Proprietary source snapshot

This repository contains proprietary JAVA1KIND™ source code created by Devin B. Royal. Publication of this source does not grant a licence to use, copy, modify, distribute, or create derivative works, except where a separate licence file in this repository expressly grants those rights.

Repository visibility at publication: **public**.

### Included source components

- `.` — source component `functional-platforms-20261212/projects/sovereign-compute` (8 files)

Runtime state, credentials, private keys, environment files, dependency directories, databases, logs, backups, and generated build caches were excluded from this snapshot.

---

## Project README

# Sovereign Compute Federation Platform — Federation Planner
Copyright © 2026 Devin B. Royal. All Rights Reserved.

Live: https://sovereign-compute.java1kind.xyz/

**Status: UNVERIFIED research initiative.** Recorded direction: federated computing and
orchestration; 34 tests reported in inventory with limited local verification only. This
platform is a functional **federation planning tool** for client evaluation. It computes a
deterministic placement plan from nodes (region, CPU/RAM, trust level) and workload
constraints you enter, and saves plans per tenant. **It does not execute workloads,
connect to, provision, or control any client infrastructure**, and it does not verify that
entered nodes exist or meet their stated trust level. See `AUDIT.md`.

## Run locally (no Docker required)
```bash
node tests.mjs        # plain-node test suite
./start.sh            # npx wrangler dev with local D1 (creates local schema note below)
```
`start.sh` runs `npx wrangler dev`. For a fresh local D1, create the tables once with
`npx wrangler d1 execute j1k-ai-bridge --local --command "<schema>"` using the
schema in `../../deploy_platform.py`, or point `wrangler.toml` at your own D1 database.

## Architecture
- Single Cloudflare Worker (`worker.js`) + D1 — free-tier 10-D1 account limit was reached
  (error 7406), so it shares the `j1k-ai-bridge` database with **all tables prefixed
  `sovereign_compute_`** (documented in `deploy-state.json`; no D1 was deleted), route
  `sovereign-compute.java1kind.xyz/*`.
- Auth: PBKDF2 password hashing, hashed session tokens, HttpOnly Secure SameSite=Lax
  cookie, CSRF header on mutations, login throttling, tenant isolation by `user_id`.
- API: `GET /health`, `POST /api/register|login|logout`, `GET /api/me`,
  `GET/POST /api/records`, `POST /api/run`, `GET /api/audit`.
- Core workflow `analyze()`: deterministic greedy placement — eligible nodes must meet
  minimum trust and allowed regions; replicas are spread (anti-affinity) or packed,
  respecting per-node CPU/RAM; unplaced replicas are reported with the reason
  (aggregate capacity vs fragmentation), plus concentration/headroom warnings.

Contact: Java1kind@programmer.net

Copyright © 2026 Devin B. Royal. All Rights Reserved.

---

Created by Devin B. Royal

Copyright © 2026 Devin B. Royal. All Rights Reserved.
