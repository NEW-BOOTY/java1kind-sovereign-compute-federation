// Copyright © 2026 Devin B. Royal. All Rights Reserved.
// Plain-node tests: node tests.mjs
import assert from "node:assert";
import worker, { analyze, hashPassword } from "./worker.js";

let passed = 0;
const ok = (name, fn) => Promise.resolve().then(fn).then(() => { passed++; console.log("PASS", name); });

const nodes = [
  { name: "dallas-core", region: "us-central", cpu: 32, ramGb: 128, trust: "sovereign" },
  { name: "frankfurt-edge", region: "eu-west", cpu: 16, ramGb: 64, trust: "trusted" },
  { name: "community-node", region: "us-central", cpu: 64, ramGb: 256, trust: "untrusted" },
];
const workload = { name: "api-service", replicas: 6, cpuPerReplica: 2, ramPerReplica: 4, minTrust: "trusted", allowedRegions: [], spread: true };

await ok("placement respects trust constraint", () => {
  const r = analyze({ nodes, workload });
  assert.equal(r.output.placements.length, 6);
  assert.ok(r.output.placements.every(p => p.node !== "community-node"), "untrusted node must be excluded");
  assert.equal(r.score, 100);
  assert.equal(r.output.planningOnly, true);
  assert.equal(r.output.executed, false);
});
await ok("spread balances replicas across eligible nodes", () => {
  const r = analyze({ nodes, workload });
  const counts = {};
  for (const p of r.output.placements) counts[p.node] = (counts[p.node] || 0) + 1;
  assert.deepEqual(Object.values(counts).sort(), [3, 3]);
});
await ok("region constraint excludes other regions", () => {
  const r = analyze({ nodes, workload: { ...workload, allowedRegions: ["eu-west"], replicas: 2 } });
  assert.ok(r.output.placements.every(p => p.region === "eu-west"));
  assert.ok(r.findings.some(f => /Single-region/.test(f.title)));
});
await ok("insufficient capacity leaves replicas unplaced with reason", () => {
  const r = analyze({ nodes, workload: { ...workload, replicas: 100 } });
  assert.ok(r.output.unplacedReplicas.length > 0);
  assert.ok(r.findings.some(f => /unplaced/.test(f.title)));
  assert.ok(r.score < 100);
});
await ok("no eligible nodes is an error finding, not a fake plan", () => {
  const r = analyze({ nodes, workload: { ...workload, minTrust: "sovereign", allowedRegions: ["eu-west"] } });
  assert.equal(r.output.placements.length, 0);
  assert.ok(r.findings.some(f => f.level === "error" && /No eligible/.test(f.title)));
});
await ok("deterministic: same input, same plan", () => {
  assert.deepEqual(analyze({ nodes, workload }), analyze({ nodes, workload }));
});
await ok("JSON text input accepted", () => {
  const r = analyze({ text: JSON.stringify({ nodes, workload }) });
  assert.equal(r.output.placements.length, 6);
});
await ok("invalid inputs throw", () => {
  assert.throws(() => analyze({ nodes: [], workload }), /Invalid/);
  assert.throws(() => analyze({ nodes: [nodes[0], nodes[0]], workload }), /duplicate/);
  assert.throws(() => analyze({ nodes: [{ ...nodes[0], trust: "gold" }], workload }), /trust/);
  assert.throws(() => analyze({ nodes, workload: { ...workload, replicas: 0 } }), /Invalid/);
  assert.throws(() => analyze({ text: "not json" }), /Invalid/);
  assert.throws(() => analyze({}), /Invalid/);
});
await ok("password hashing verifies and rejects wrong password", async () => {
  const { salt, hash } = await hashPassword("correct horse battery");
  assert.equal((await hashPassword("correct horse battery", salt)).hash, hash);
  assert.notEqual((await hashPassword("wrong password here", salt)).hash, hash);
});

// --- Tenant isolation through the real fetch handler with an in-memory D1 fake ---
function fakeDb() {
  const t = { users: [], sessions: [], records: [], audit_log: [] };
  let seq = 0;
  const stmt = (sql, args = []) => ({
    bind: (...a) => stmt(sql, a),
    async first() {
      if (sql.includes("SELECT 1")) return { 1: 1 };
      if (sql.includes("FROM sovereign_compute_users WHERE email")) return t.users.find(u => u.email === args[0]) || null;
      if (sql.includes("COUNT(*)")) return { c: 0 };
      if (sql.includes("FROM sovereign_compute_sessions")) {
        const s = t.sessions.find(x => x.token_hash === args[0] && x.expires_at > args[1]);
        if (!s) return null;
        const u = t.users.find(x => x.id === s.user_id);
        return { id: u.id, email: u.email, name: u.name, csrf: s.csrf };
      }
      return null;
    },
    async all() {
      if (sql.includes("FROM sovereign_compute_records")) return { results: t.records.filter(r => r.user_id === args[0]) };
      if (sql.includes("FROM sovereign_compute_audit_log")) return { results: t.audit_log.filter(r => r.user_id === args[0]) };
      return { results: [] };
    },
    async run() {
      const id = ++seq;
      if (sql.startsWith("INSERT INTO sovereign_compute_users")) t.users.push({ id, email: args[0], name: args[1], salt: args[2], pass_hash: args[3] });
      else if (sql.startsWith("INSERT INTO sovereign_compute_sessions")) t.sessions.push({ id, user_id: args[0], token_hash: args[1], csrf: args[2], expires_at: args[3] });
      else if (sql.startsWith("INSERT INTO sovereign_compute_records")) t.records.push({ id, user_id: args[0], title: args[1], input: args[2], result: args[3], created_at: args[4] });
      else if (sql.startsWith("INSERT INTO sovereign_compute_audit_log")) t.audit_log.push({ id, user_id: args[0], action: args[1], detail: args[2], created_at: args[3] });
      else if (sql.startsWith("DELETE FROM sovereign_compute_sessions")) t.sessions = t.sessions.filter(x => x.token_hash !== args[0]);
      return { meta: { last_row_id: id } };
    },
  });
  return { prepare: (sql) => stmt(sql), _t: t };
}
const env = { DB: fakeDb() };
async function call(path, { method = "GET", body, cookie, csrf } = {}) {
  const headers = { "Content-Type": "application/json" };
  if (cookie) headers.Cookie = cookie;
  if (csrf) headers["X-CSRF"] = csrf;
  const res = await worker.fetch(new Request("https://sovereign-compute.java1kind.xyz" + path,
    { method, headers, body: body ? JSON.stringify(body) : undefined }), env);
  return { status: res.status, data: await res.json().catch(() => ({})), cookie: (res.headers.get("Set-Cookie") || "").split(";")[0] };
}
await ok("tenant isolation: second client cannot see first client's plan", async () => {
  const a = await call("/api/register", { method: "POST", body: { name: "A", email: "a@example.com", password: "password-a-123" } });
  assert.equal(a.status, 200);
  const run = await call("/api/run", { method: "POST", cookie: a.cookie, csrf: a.data.csrf, body: { nodes, workload } });
  assert.equal(run.status, 200);
  assert.equal(run.data.result.output.placements.length, 6);
  const mine = await call("/api/records", { cookie: a.cookie });
  assert.equal(mine.data.records.length, 1);
  const b = await call("/api/register", { method: "POST", body: { name: "B", email: "b@example.com", password: "password-b-123" } });
  const theirs = await call("/api/records", { cookie: b.cookie });
  assert.equal(theirs.data.records.length, 0, "tenant B must not see tenant A records");
  const noCsrf = await call("/api/run", { method: "POST", cookie: a.cookie, body: { nodes, workload } });
  assert.equal(noCsrf.status, 403);
  const bad = await call("/api/run", { method: "POST", cookie: a.cookie, csrf: a.data.csrf, body: { nodes: [], workload } });
  assert.equal(bad.status, 400);
  const health = await call("/health");
  assert.equal(health.status, 200);
});
console.log(`\n${passed} tests passed`);
// Copyright © 2026 Devin B. Royal. All Rights Reserved.
