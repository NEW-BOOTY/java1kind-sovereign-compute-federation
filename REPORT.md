# Report — Sovereign Compute Federation Platform
Copyright © 2026 Devin B. Royal. All Rights Reserved.

Date: 2026-12-12. Live: https://sovereign-compute.java1kind.xyz/ · Worker `j1k-sovereign-compute`. $0 spent.

## Audit outcome
UNVERIFIED (see `AUDIT.md`): no auditable source located in workspace, memory, or Bridge
root listing; recorded direction is federated computing/orchestration with node governance
as a scheduling input, 34 tests reported — limited. Evidence supports a federation
**planner** only; the site labels UNVERIFIED status and "planning tool — does not execute
workloads on client infrastructure" in the hero, status, limitations, workflow card, and
every result (`planningOnly:true, executed:false`).

## Built
- Template-based Worker with unique orbital-federation SVG hero (sovereign core ring,
  member-node orbits, red accent; black/gold/silver), structured node-row + workload form,
  example-federation loader.
- Real deterministic `analyze()`: trust-rank + allowed-region eligibility, CPU/RAM capacity,
  spread (anti-affinity) or pack placement with deterministic tie-breaking, unplaced-replica
  reasons (aggregate capacity vs fragmentation), single-region concentration and low-headroom
  warnings, per-node utilization report.
- Auth/persistence per spec: PBKDF2, hashed sessions, HttpOnly Secure SameSite=Lax cookie,
  CSRF on mutations, login throttling, tenant isolation by `user_id`; API health/register/
  login/logout/me/records (GET+POST)/run/audit.
- D1: dedicated creation failed with error 7406 (free-tier 10-D1 account limit). Per parent
  instruction, shares `j1k-ai-bridge` (58d33597-3961-4ebb-9952-b5b03ff490b4) with **all
  tables prefixed `sovereign_compute_`**; documented in `deploy-state.json`, README, and
  `wrangler.toml`. No D1 deleted. Route `sovereign-compute.java1kind.xyz/*`
  (85c529848d484483bb58224258c65d27), proxied AAAA DNS (a04d5661c1a512c6a6aec4ee0647e881).

## Tests
`node tests.mjs` — 10/10 pass: trust constraint, spread balance, region constraint,
insufficient capacity, no-eligible-nodes error finding, determinism, JSON-text input,
invalid-input throws, PBKDF2 verify/reject, tenant isolation + CSRF 403 + error 400 +
health through the real fetch handler against an in-memory D1 fake.

## Live verification (2026-12-12)
- `GET /health` → 200 `{"status":"ok","service":"sovereign-compute",...}`.
- `GET /` → 200, 15,849 bytes via curl (3/3); contains UNVERIFIED labeling, "does not
  execute workloads on your infrastructure", copyright footer. (Python urllib GET /
  intermittently disconnected — VM egress artifact; curl and all API calls succeeded.)
- Fresh client A registered → ran planner (3 nodes incl. untrusted, minTrust=trusted,
  6 replicas) → 200, 6/6 placed alternating dallas-core/frankfurt-edge, untrusted node
  excluded, score 100 → error case (no nodes) → 400 with clear message → logout 200 →
  login again 200 → saved plan persists in records (1 record) → fresh client B records
  = 0 (tenant isolation) → audit trail shows register/workflow_run/logout/login.

## Package
ZIP: `~/workspace/functional-platforms-20261212/zips/sovereign-compute.zip`
(worker.js, tests.mjs, README.md, start.sh, wrangler.toml, deploy-state.json, AUDIT.md,
REPORT.md). SHA-256 recorded in the delivery report to the parent agent and reproducible
with `sha256sum` on the ZIP.

Copyright © 2026 Devin B. Royal. All Rights Reserved.
