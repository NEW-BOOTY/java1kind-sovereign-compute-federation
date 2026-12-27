// Copyright © 2026 Devin B. Royal. All Rights Reserved.
// JAVA1KIND functional platform template — replace CONFIG and analyze().
const CONFIG = {
  slug: "sovereign-compute", name: "Sovereign Compute Federation Platform",
  tagline: "Plan where federated workloads may run — by region, capacity, and trust — before anything executes.",
  status: "UNVERIFIED research initiative. Recorded direction: federated computing and orchestration; 34 tests reported in inventory with limited local verification only. This site is a functional federation PLANNING tool built for client evaluation; it is not the unverified original system and makes no claim that system is production-ready.",
  limitations: "Planning tool only: it computes a deterministic placement plan from the nodes and constraints you enter and saves it to your workspace. It does NOT execute workloads, connect to, provision, or control any client infrastructure, and it does not verify that entered nodes exist or meet their stated trust level.",
  workflowTitle: "Federation planner", inputLabel: "Nodes and workload", inputHelp: "Register nodes, define the workload, compute a placement plan.",
  accent: "#d4a72c", variant: 7,
};
// Federation planner — real deterministic placement computation.
// Input: {nodes:[{name,region,cpu,ramGb,trust}], workload:{name,replicas,cpuPerReplica,ramPerReplica,minTrust,allowedRegions,spread}}
// Also accepts {text:"<JSON of the above>"} for API clients.
export const TRUST_RANK = { untrusted: 0, standard: 1, trusted: 2, sovereign: 3 };
function num(v, label, min, max) {
  const n = Number(v);
  if (!Number.isFinite(n) || n < min || n > max) throw new Error(`Invalid: ${label} must be a number between ${min} and ${max}.`);
  return n;
}
export function analyze(input) {
  let data = input;
  if (input && typeof input.text === "string" && !input.nodes) {
    try { data = JSON.parse(input.text); } catch { throw new Error("Invalid: input text is not valid JSON."); }
  }
  const nodesIn = data?.nodes, w = data?.workload;
  if (!Array.isArray(nodesIn) || nodesIn.length < 1 || nodesIn.length > 50) throw new Error("Invalid: register between 1 and 50 nodes.");
  if (!w || typeof w !== "object") throw new Error("Invalid: a workload definition is required.");
  const seen = new Set();
  const nodes = nodesIn.map((n, i) => {
    const name = String(n?.name || "").trim().slice(0, 80);
    const region = String(n?.region || "").trim().toLowerCase().slice(0, 40);
    const trust = String(n?.trust || "").trim().toLowerCase();
    if (!name) throw new Error(`Invalid: node ${i + 1} needs a name.`);
    if (seen.has(name.toLowerCase())) throw new Error(`Invalid: duplicate node name "${name}".`);
    seen.add(name.toLowerCase());
    if (!region) throw new Error(`Invalid: node "${name}" needs a region.`);
    if (!(trust in TRUST_RANK)) throw new Error(`Invalid: node "${name}" trust must be untrusted, standard, trusted, or sovereign.`);
    return { name, region, trust, cpu: num(n.cpu, `node "${name}" CPU`, 0.1, 100000), ramGb: num(n.ramGb, `node "${name}" RAM GB`, 0.1, 1000000),
             usedCpu: 0, usedRamGb: 0, replicas: 0 };
  });
  const workload = {
    name: String(w.name || "workload").trim().slice(0, 80) || "workload",
    replicas: Math.floor(num(w.replicas, "replicas", 1, 500)),
    cpuPerReplica: num(w.cpuPerReplica, "CPU per replica", 0.01, 100000),
    ramPerReplica: num(w.ramPerReplica, "RAM GB per replica", 0.01, 1000000),
    minTrust: String(w.minTrust || "standard").trim().toLowerCase(),
    allowedRegions: Array.isArray(w.allowedRegions) ? w.allowedRegions.map(r => String(r).trim().toLowerCase()).filter(Boolean).slice(0, 50) : [],
    spread: w.spread !== false,
  };
  if (!(workload.minTrust in TRUST_RANK)) throw new Error("Invalid: minimum trust must be untrusted, standard, trusted, or sovereign.");
  const eligible = nodes.filter(n => TRUST_RANK[n.trust] >= TRUST_RANK[workload.minTrust] &&
    (workload.allowedRegions.length === 0 || workload.allowedRegions.includes(n.region)));
  const placements = [], unplaced = [];
  for (let r = 1; r <= workload.replicas; r++) {
    const fits = eligible.filter(n => n.cpu - n.usedCpu >= workload.cpuPerReplica && n.ramGb - n.usedRamGb >= workload.ramPerReplica);
    if (!fits.length) { unplaced.push(r); continue; }
    // Deterministic choice: spread -> fewest replicas first; then most free CPU; then name A-Z.
    fits.sort((a, b) => (workload.spread ? a.replicas - b.replicas : 0) ||
      (b.cpu - b.usedCpu) - (a.cpu - a.usedCpu) || a.name.localeCompare(b.name));
    const pick = fits[0];
    pick.usedCpu += workload.cpuPerReplica; pick.usedRamGb += workload.ramPerReplica; pick.replicas++;
    placements.push({ replica: r, node: pick.name, region: pick.region, trust: pick.trust });
  }
  const findings = [];
  if (!eligible.length) findings.push({ level: "error", title: "No eligible nodes", detail: `No registered node meets minimum trust "${workload.minTrust}"${workload.allowedRegions.length ? " in allowed regions " + workload.allowedRegions.join(", ") : ""}.` });
  if (unplaced.length) {
    const aggCpu = eligible.reduce((a, n) => a + n.cpu, 0), needCpu = workload.replicas * workload.cpuPerReplica;
    findings.push({ level: "error", title: `${unplaced.length} replica(s) unplaced`, detail: aggCpu < needCpu
      ? `Eligible capacity is insufficient in aggregate: ${aggCpu} CPU available vs ${needCpu} CPU required.`
      : "Aggregate capacity suffices but no single eligible node had room for the remaining replicas (fragmentation or RAM limits). Add nodes or reduce per-replica size." });
  }
  const usedRegions = [...new Set(placements.map(p => p.region))];
  if (placements.length && usedRegions.length === 1) findings.push({ level: "warning", title: "Single-region concentration", detail: `All placed replicas land in region "${usedRegions[0]}" — a regional outage would affect the whole workload.` });
  for (const n of nodes) {
    if (n.replicas && (n.cpu - n.usedCpu) / n.cpu < 0.2) findings.push({ level: "warning", title: `Low headroom on ${n.name}`, detail: `${n.name} would run above 80% CPU under this plan.` });
  }
  const excluded = nodes.filter(n => !eligible.includes(n));
  if (excluded.length) findings.push({ level: "info", title: `${excluded.length} node(s) excluded by constraints`, detail: excluded.map(n => `${n.name} (${n.region}, ${n.trust})`).join("; ") });
  if (!findings.length) findings.push({ level: "info", title: "Plan satisfies all constraints", detail: "Every replica placed within trust, region, and capacity limits with headroom to spare." });
  const score = Math.round(100 * placements.length / workload.replicas);
  const nodeReport = nodes.map(n => ({ name: n.name, region: n.region, trust: n.trust, cpu: n.cpu, ramGb: n.ramGb,
    plannedReplicas: n.replicas, plannedCpu: +n.usedCpu.toFixed(3), plannedRamGb: +n.usedRamGb.toFixed(3),
    cpuUtilizationPct: +(100 * n.usedCpu / n.cpu).toFixed(1), ramUtilizationPct: +(100 * n.usedRamGb / n.ramGb).toFixed(1) }));
  return {
    summary: `Placement plan for "${workload.name}": ${placements.length}/${workload.replicas} replicas placed across ${new Set(placements.map(p => p.node)).size} node(s) in ${usedRegions.length} region(s). Planning only — nothing was executed.`,
    score, findings,
    output: { kind: "federation-placement-plan", planningOnly: true, executed: false, workload, placements, unplacedReplicas: unplaced, nodes: nodeReport },
  };
}
const enc = new TextEncoder();
const b64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf)));
const unb64 = (s) => Uint8Array.from(atob(s), c => c.charCodeAt(0));
async function sha256(s) { return b64(await crypto.subtle.digest("SHA-256", enc.encode(s))); }
export async function hashPassword(pw, saltB64) {
  const salt = saltB64 ? unb64(saltB64) : crypto.getRandomValues(new Uint8Array(16));
  const key = await crypto.subtle.importKey("raw", enc.encode(pw), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", salt, iterations: 100000, hash: "SHA-256" }, key, 256);
  return { salt: b64(salt.buffer), hash: b64(bits) };
}
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const json = (o, status = 200, extra = {}) => new Response(JSON.stringify(o), { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff", ...extra } });
function cookie(req, name) { const m = (req.headers.get("Cookie") || "").match(new RegExp(name + "=([^;]+)")); return m ? decodeURIComponent(m[1]) : null; }
async function audit(db, userId, action, detail) { try { await db.prepare("INSERT INTO sovereign_compute_audit_log(user_id,action,detail,created_at) VALUES(?,?,?,?)").bind(userId || null, action, String(detail || "").slice(0, 500), new Date().toISOString()).run(); } catch {} }
async function currentUser(req, db) {
  const tok = cookie(req, "session"); if (!tok) return null;
  const th = await sha256(tok);
  const row = await db.prepare("SELECT u.id,u.email,u.name,s.csrf FROM sovereign_compute_sessions s JOIN sovereign_compute_users u ON u.id=s.user_id WHERE s.token_hash=? AND s.expires_at>?").bind(th, new Date().toISOString()).first();
  return row || null;
}
function heroSvg() {
  // Original orbital-federation artwork: sovereign core ring, member nodes, trust arcs.
  const cx = 400, cy = 215;
  const ring = (r, n, phase, color, rad) => Array.from({length:n},(_,i)=>{
    const a = phase + i*2*Math.PI/n, x = cx + r*Math.cos(a), y = cy + r*0.62*Math.sin(a);
    return `<line x1="${cx}" y1="${cy}" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}" stroke="#8a7a3a" stroke-width="1.4" opacity=".65"/><circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${rad}" fill="#101014" stroke="${color}" stroke-width="3"/><circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="3.5" fill="${color}"/>`;
  }).join("");
  return `<svg viewBox="0 0 800 430" role="img" aria-label="Sovereign Compute Federation orbital node artwork"><defs><radialGradient id="g" cx=".5" cy=".5" r=".75"><stop offset="0" stop-color="#2a2210"/><stop offset=".55" stop-color="#141318"/><stop offset="1" stop-color="#08080a"/></radialGradient></defs><rect width="800" height="430" fill="url(#g)"/>
  <ellipse cx="${cx}" cy="${cy}" rx="300" ry="186" fill="none" stroke="#d4a72c" stroke-width="1.6" stroke-dasharray="7 9" opacity=".8"/>
  <ellipse cx="${cx}" cy="${cy}" rx="195" ry="121" fill="none" stroke="#c9c9d1" stroke-width="1.3" opacity=".55"/>
  <ellipse cx="${cx}" cy="${cy}" rx="105" ry="65" fill="none" stroke="#d4a72c" stroke-width="1.3" opacity=".7"/>
  ${ring(300,7,0.4,"#d4a72c",13)}${ring(195,5,1.1,"#e8e8ec",10)}${ring(105,3,2.2,"#c0272d",8)}
  <circle cx="${cx}" cy="${cy}" r="34" fill="#0b0b0e" stroke="#d4a72c" stroke-width="4"/><circle cx="${cx}" cy="${cy}" r="17" fill="none" stroke="#c0272d" stroke-width="3"/>
  <text x="${cx}" y="${cy+5}" text-anchor="middle" fill="#f5e7bd" font-family="Georgia,serif" font-size="15">SOVEREIGN</text>
  <text x="44" y="66" fill="#f5e7bd" font-family="Georgia,serif" font-size="34">Federation planner</text>
  <text x="46" y="98" fill="#c9c9d1" font-family="system-ui" font-size="17">Region · capacity · trust — planned, not executed</text></svg>`;
}
function page() {
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(CONFIG.name)} — JAVA1KIND™</title><style>
*{box-sizing:border-box}body{margin:0;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;background:#08080a;color:#ececf1}
a{color:#e9c766}header{display:flex;justify-content:space-between;align-items:center;padding:18px 28px;border-bottom:1px solid #2b2718}
.brand{font-weight:800;letter-spacing:.04em}.brand span{color:${CONFIG.accent}}main{max-width:1120px;margin:auto;padding:28px}
.hero{display:grid;grid-template-columns:.92fr 1.08fr;gap:28px;align-items:center}.hero svg{width:100%;height:auto;border:1px solid #3a331d;border-radius:18px}
h1{font-family:Georgia,serif;font-size:clamp(34px,5vw,58px);line-height:1.05;margin:.2em 0}.tag{font-size:20px;color:#cfcfd8;line-height:1.5}
.card{background:#121216;border:1px solid #2e2a1c;border-left:4px solid #d4a72c;border-radius:16px;padding:22px;margin:18px 0}.grid{display:grid;grid-template-columns:1fr 1fr;gap:18px}
input,textarea,select{width:100%;padding:12px;margin:7px 0 13px;background:#0b0b0e;color:#fff;border:1px solid #444;border-radius:9px}
button{background:${CONFIG.accent};color:#111;border:0;padding:12px 18px;border-radius:9px;font-weight:750;cursor:pointer}button.secondary{background:#26262e;color:#fff;border:1px solid #555}
.badge{display:inline-block;border:1px solid #c0272d;color:#ffb3b8;border-radius:999px;padding:4px 10px;font-size:13px}
pre{white-space:pre-wrap;background:#0b0b0e;padding:14px;border-radius:10px;overflow:auto}.muted{color:#aaaab5}.err{color:#ff9aa2}.ok{color:#9fe8b1}
footer{padding:28px;text-align:center;color:#999;border-top:1px solid #2b2718}@media(max-width:820px){.hero,.grid{grid-template-columns:1fr}}
</style></head><body>
<header><div class="brand">JAVA1KIND<span>™</span></div><nav><a href="#workspace">Workspace</a> · <a href="mailto:Java1kind@programmer.net">Contact</a></nav></header>
<main>
<section class="hero"><div><span class="badge">UNVERIFIED initiative · functional planning platform</span><h1>${esc(CONFIG.name)}</h1><p class="tag">${esc(CONFIG.tagline)}</p>
<p>${esc(CONFIG.status)}</p><p class="muted"><strong>Limitations:</strong> ${esc(CONFIG.limitations)}</p>
<p><a href="#workspace"><button>Open your workspace</button></a></p></div><div>${heroSvg()}</div></section>
<section id="workspace" class="grid">
<div class="card"><h2>Account</h2><div id="who" class="muted">Not signed in.</div>
<label>Name<input id="name" autocomplete="name"></label><label>Email<input id="email" type="email" autocomplete="email"></label>
<label>Password<input id="password" type="password" autocomplete="current-password"></label>
<button id="register">Create account</button> <button id="login" class="secondary">Sign in</button> <button id="logout" class="secondary">Sign out</button>
<p id="authmsg"></p></div>
<div class="card"><h2>${esc(CONFIG.workflowTitle)}</h2>
<p class="muted">Register the federation nodes you are considering, define one workload, and compute a placement plan that respects trust, region, and capacity constraints. <strong>Planning only — this does not execute workloads on your infrastructure.</strong></p>
<div id="nodes"></div>
<button id="addnode" class="secondary" type="button">Add node</button> <button id="example" class="secondary" type="button">Load example federation</button>
<h3>Workload</h3>
<label>Workload name<input id="wname" value="api-service"></label>
<div class="grid"><label>Replicas<input id="wreplicas" type="number" min="1" max="500" value="6"></label>
<label>Minimum trust<select id="wtrust"><option>untrusted</option><option selected>standard</option><option>trusted</option><option>sovereign</option></select></label>
<label>CPU per replica<input id="wcpu" type="number" step="0.1" min="0.01" value="2"></label>
<label>RAM GB per replica<input id="wram" type="number" step="0.1" min="0.01" value="4"></label></div>
<label>Allowed regions (comma-separated, blank = any)<input id="wregions" placeholder="us-central, eu-west"></label>
<label><input id="wspread" type="checkbox" checked style="width:auto"> Spread replicas across nodes (anti-affinity)</label>
<p><button id="run">Compute placement plan and save</button></p><p id="runmsg"></p><pre id="result">Your placement plan will appear here.</pre></div>
</section>
<section class="card"><h2>Saved workspace history</h2><button id="refresh" class="secondary">Refresh history</button><div id="history" class="muted">Sign in to see your saved work.</div></section>
<section class="card"><h2>Audit trail</h2><div id="audit" class="muted">Sign in to see your audit trail.</div></section>
</main><footer>Copyright © 2026 Devin B. Royal. All Rights Reserved.<br>Support: <a href="mailto:Java1kind@programmer.net">Java1kind@programmer.net</a></footer>
<script>
let csrf=null;const $=id=>document.getElementById(id);
async function api(path,opts={}){opts.headers={...(opts.headers||{}),"Content-Type":"application/json"};if(csrf&&opts.method&&opts.method!=="GET")opts.headers["X-CSRF"]=csrf;const r=await fetch(path,opts);const d=await r.json().catch(()=>({}));if(!r.ok)throw new Error(d.error||("HTTP "+r.status));return d}
function msg(id,t,ok){$(id).textContent=t;$(id).className=ok?"ok":"err"}
async function me(){try{const d=await api("/api/me");csrf=d.csrf;$("who").textContent="Signed in as "+d.user.email;await refresh()}catch{csrf=null;$("who").textContent="Not signed in."}}
async function auth(kind){try{const d=await api("/api/"+kind,{method:"POST",body:JSON.stringify({name:$("name").value,email:$("email").value,password:$("password").value})});csrf=d.csrf;msg("authmsg","Signed in as "+d.user.email,true);await me()}catch(e){msg("authmsg",e.message)}}
$("register").onclick=()=>auth("register");$("login").onclick=()=>auth("login");
$("logout").onclick=async()=>{try{await api("/api/logout",{method:"POST",body:"{}"});csrf=null;msg("authmsg","Signed out.",true);await me()}catch(e){msg("authmsg",e.message)}};
function nodeRow(n={}){const d=document.createElement("div");d.className="noderow";d.innerHTML='<div class="grid"><label>Node name<input class="nname" placeholder="node-a"></label><label>Region<input class="nregion" placeholder="us-central"></label><label>CPU<input class="ncpu" type="number" step="0.5" min="0.1" value="16"></label><label>RAM GB<input class="nram" type="number" step="1" min="0.1" value="64"></label><label>Trust level<select class="ntrust"><option>untrusted</option><option selected>standard</option><option>trusted</option><option>sovereign</option></select></label></div><button type="button" class="secondary nremove">Remove node</button><hr>';
d.querySelector(".nname").value=n.name||"";d.querySelector(".nregion").value=n.region||"";if(n.cpu)d.querySelector(".ncpu").value=n.cpu;if(n.ramGb)d.querySelector(".nram").value=n.ramGb;if(n.trust)d.querySelector(".ntrust").value=n.trust;
d.querySelector(".nremove").onclick=()=>d.remove();$("nodes").appendChild(d)}
$("addnode").onclick=()=>nodeRow();
$("example").onclick=()=>{$("nodes").innerHTML="";[{name:"dallas-core",region:"us-central",cpu:32,ramGb:128,trust:"sovereign"},{name:"frankfurt-edge",region:"eu-west",cpu:16,ramGb:64,trust:"trusted"},{name:"oregon-edge",region:"us-west",cpu:16,ramGb:64,trust:"standard"},{name:"community-node",region:"us-central",cpu:8,ramGb:32,trust:"untrusted"}].forEach(nodeRow);msg("runmsg","Example federation loaded. Compute the plan when ready.",true)};
nodeRow({name:"node-a",region:"us-central",cpu:16,ramGb:64,trust:"trusted"});nodeRow({name:"node-b",region:"eu-west",cpu:16,ramGb:64,trust:"standard"});
$("run").onclick=async()=>{try{const nodes=[...document.querySelectorAll(".noderow")].map(d=>({name:d.querySelector(".nname").value,region:d.querySelector(".nregion").value,cpu:Number(d.querySelector(".ncpu").value),ramGb:Number(d.querySelector(".nram").value),trust:d.querySelector(".ntrust").value}));
const workload={name:$("wname").value,replicas:Number($("wreplicas").value),cpuPerReplica:Number($("wcpu").value),ramPerReplica:Number($("wram").value),minTrust:$("wtrust").value,allowedRegions:$("wregions").value.split(",").map(x=>x.trim()).filter(Boolean),spread:$("wspread").checked};
const d=await api("/api/run",{method:"POST",body:JSON.stringify({nodes,workload})});
$("result").textContent=d.result.summary+"\n\n"+d.result.findings.map(f=>"["+f.level+"] "+f.title+" — "+f.detail).join("\n")+"\n\n"+JSON.stringify(d.result.output,null,2);
msg("runmsg","Placement plan saved to your workspace. Nothing was executed.",true);await refresh()}catch(e){msg("runmsg",e.message)}};
async function refresh(){try{const d=await api("/api/records");$("history").innerHTML=d.records.length?d.records.map(r=>"<p><strong>"+new Date(r.created_at).toLocaleString()+"</strong> — "+String(r.title).replace(/</g,"&lt;")+"</p><pre>"+String(r.result).replace(/</g,"&lt;").slice(0,1200)+"</pre>").join(""):"No saved work yet.";
const a=await api("/api/audit");$("audit").innerHTML=a.events.map(e=>"<p>"+new Date(e.created_at).toLocaleString()+" — "+String(e.action).replace(/</g,"&lt;")+"</p>").join("")||"No events yet."}catch(e){$("history").textContent=e.message}}
$("refresh").onclick=refresh;me();
</script></body></html>`;
}
export default {
  async fetch(req, env) {
    const url = new URL(req.url), db = env.DB;
    const sec = { "X-Content-Type-Options": "nosniff", "Referrer-Policy": "same-origin", "X-Frame-Options": "DENY" };
    try {
      if (url.pathname === "/health") { await db.prepare("SELECT 1").first(); return json({ status: "ok", service: CONFIG.slug, platform: CONFIG.name, time: new Date().toISOString() }, 200, sec); }
      if (url.pathname === "/" && req.method === "GET") return new Response(page(), { headers: { "Content-Type": "text/html; charset=utf-8", ...sec } });
      if (!url.pathname.startsWith("/api/")) return json({ error: "Not found" }, 404, sec);
      let body = {}; if (req.method === "POST") { const t = await req.text(); if (t.length > 200000) return json({ error: "Request too large" }, 413, sec); body = t ? JSON.parse(t) : {}; }
      if (url.pathname === "/api/register" || url.pathname === "/api/login") {
        const email = String(body.email || "").trim().toLowerCase(), pw = String(body.password || "");
        if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || pw.length < 10) return json({ error: "Use a valid email and a password of at least 10 characters." }, 400, sec);
        let user;
        if (url.pathname.endsWith("register")) {
          const ex = await db.prepare("SELECT id FROM sovereign_compute_users WHERE email=?").bind(email).first();
          if (ex) return json({ error: "Account already exists. Sign in instead." }, 409, sec);
          const { salt, hash } = await hashPassword(pw);
          const r = await db.prepare("INSERT INTO sovereign_compute_users(email,name,salt,pass_hash,created_at) VALUES(?,?,?,?,?)").bind(email, String(body.name || "").slice(0, 120), salt, hash, new Date().toISOString()).run();
          user = { id: r.meta.last_row_id, email };
          await audit(db, user.id, "register", email);
        } else {
          const row = await db.prepare("SELECT * FROM sovereign_compute_users WHERE email=?").bind(email).first();
          const recent = row ? await db.prepare("SELECT COUNT(*) c FROM sovereign_compute_audit_log WHERE user_id=? AND action='login_failed' AND created_at>?").bind(row.id, new Date(Date.now() - 900000).toISOString()).first() : null;
          if (recent && recent.c >= 8) return json({ error: "Too many failed sign-ins. Try again in 15 minutes." }, 429, sec);
          const ok = row && (await hashPassword(pw, row.salt)).hash === row.pass_hash;
          if (!ok) { if (row) await audit(db, row.id, "login_failed", email); return json({ error: "Invalid email or password." }, 401, sec); }
          user = { id: row.id, email: row.email };
          await audit(db, user.id, "login", email);
        }
        const token = b64(crypto.getRandomValues(new Uint8Array(32)).buffer).replaceAll("+", "-").replaceAll("/", "_");
        const csrf = b64(crypto.getRandomValues(new Uint8Array(24)).buffer).replaceAll("+", "-").replaceAll("/", "_");
        await db.prepare("INSERT INTO sovereign_compute_sessions(user_id,token_hash,csrf,expires_at,created_at) VALUES(?,?,?,?,?)").bind(user.id, await sha256(token), csrf, new Date(Date.now() + 7 * 864e5).toISOString(), new Date().toISOString()).run();
        return json({ user, csrf }, 200, { ...sec, "Set-Cookie": `session=${encodeURIComponent(token)}; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=604800` });
      }
      const user = await currentUser(req, db);
      if (!user) return json({ error: "Sign in required." }, 401, sec);
      if (req.method === "POST" && req.headers.get("X-CSRF") !== user.csrf) return json({ error: "CSRF check failed. Refresh and sign in again." }, 403, sec);
      if (url.pathname === "/api/me") return json({ user: { id: user.id, email: user.email, name: user.name }, csrf: user.csrf }, 200, sec);
      if (url.pathname === "/api/logout") { await db.prepare("DELETE FROM sovereign_compute_sessions WHERE token_hash=?").bind(await sha256(cookie(req, "session"))).run(); await audit(db, user.id, "logout", ""); return json({ ok: true }, 200, { ...sec, "Set-Cookie": "session=; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=0" }); }
      if (url.pathname === "/api/records" && req.method === "GET") {
        const r = await db.prepare("SELECT id,title,input,result,created_at FROM sovereign_compute_records WHERE user_id=? ORDER BY id DESC LIMIT 50").bind(user.id).all();
        return json({ records: r.results }, 200, sec);
      }
      if (url.pathname === "/api/records" && req.method === "POST") {
        const title = String(body.title || "").trim().slice(0, 160);
        if (!title) return json({ error: "Invalid: a record title is required." }, 400, sec);
        const r = await db.prepare("INSERT INTO sovereign_compute_records(user_id,title,input,result,created_at) VALUES(?,?,?,?,?)").bind(user.id, title, JSON.stringify(body.input ?? {}).slice(0, 50000), JSON.stringify(body.result ?? { note: String(body.note || "").slice(0, 5000) }).slice(0, 100000), new Date().toISOString()).run();
        await audit(db, user.id, "record_saved", title);
        return json({ id: r.meta.last_row_id }, 200, sec);
      }
      if (url.pathname === "/api/run" && req.method === "POST") {
        const result = analyze(body);
        const title = result.summary.slice(0, 160);
        const r = await db.prepare("INSERT INTO sovereign_compute_records(user_id,title,input,result,created_at) VALUES(?,?,?,?,?)").bind(user.id, title, JSON.stringify(body).slice(0, 50000), JSON.stringify(result).slice(0, 100000), new Date().toISOString()).run();
        await audit(db, user.id, "workflow_run", title);
        return json({ id: r.meta.last_row_id, result }, 200, sec);
      }
      if (url.pathname === "/api/audit") {
        const r = await db.prepare("SELECT action,detail,created_at FROM sovereign_compute_audit_log WHERE user_id=? ORDER BY id DESC LIMIT 50").bind(user.id).all();
        return json({ events: r.results }, 200, sec);
      }
      return json({ error: "Not found" }, 404, sec);
    } catch (e) {
      const status = /too short|invalid|required|missing/i.test(e.message) ? 400 : 500;
      return json({ error: status === 400 ? e.message : "Server error. Your saved work was not changed." }, status, sec);
    }
  }
};
// Copyright © 2026 Devin B. Royal. All Rights Reserved.
