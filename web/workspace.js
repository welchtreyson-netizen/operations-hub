import { icon as I, esc as E, modal, el } from "./ui.js";
const money = (n) =>
  (n / 100).toLocaleString("en-US", { style: "currency", currency: "USD" });
const count = (xs, fn) => xs.filter(fn).length;
const sum = (rows, fn) => rows.reduce((s, row) => s + fn(row), 0);
const select = (id, choices, value) =>
  `<select id="${id}">${choices.map((o) => `<option ${o === value ? "selected" : ""}>${E(o)}</option>`).join("")}</select>`;
const button = (act, id, label, cls = "outline") =>
  `<button data-act="${act}" data-id="${id}" class="${cls}">${label}</button>`;
const pending = (d) => d.stage !== "Won" && d.stage !== "Lost";
const stamp = (iso) =>
  new Date(iso).toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
const categories = ["Search", "Social", "Direct"];
const pill = (v, c = "") => `<span class="pill ${c}">${E(v)}</span>`;
const stats = (rows) =>
  `<section class="metrics compact">${rows.map(([k, v, i]) => `<div class="metric"><div class="row">${k}${I(i)}</div><strong>${v}</strong></div>`).join("")}</section>`;
const tone = (health) =>
  ["Healthy", "Protected"].includes(health)
    ? "good"
    : ["High", "Missing", "Alert"].includes(health)
      ? "danger"
      : "amber";
const dataLogo = (name, icon) =>
  `<span class="square ${name}">${I(icon)}</span>`;
function paths(visits) {
  return `<div class="steps">${visits.map((v) => `<div><strong>${v.channel}</strong><span>${E(v.campaign || "No campaign")}</span><small>${v.date}</small></div>`).join("")}</div>`;
}
export const nav = [
  ["Overview", "squares-four"],
  ["Attribution", "chart-pie-slice"],
  ["CRM", "users-three"],
  ["Agent hub", "robot"],
  ["Security", "shield-check"],
  ["Load balancer", "hard-drives"],
  ["Imports", "tray-arrow-down"],
  ["Activity", "clock-counter-clockwise"],
];
export const hints = {
  "Load balancer":
    "Manage simulated servers and route a one-second burst. No real network traffic.",
  "Agent hub":
    "Run local rules and review their proposed changes. All actions are simulated.",
  Security:
    "Simulated devices and access policies. No connection to real systems.",
  CRM: "Track deals, visits and next steps. All customers are fictional.",
  Imports: "Check incoming data before changing the dashboard.",
  Activity: "Recent checks, decisions and import history on this device.",
};
export function sidebar(s, hasImport, tab) {
  return nav
    .map(([name, icon]) => {
      const badge =
        name === "Agent hub"
          ? s.queue.length
          : name === "Imports" && hasImport
            ? 1
            : 0;
      return `<button data-act="tab" data-id="${name}" aria-pressed="${tab === name}">${I(icon)}${name}${badge ? "<b>" + badge + "</b>" : ""}</button>`;
    })
    .join("");
}
export function shortcuts(s) {
  const deals = s.deals.filter(pending);
  return `<div class="links">${[
    ["Agent hub", "robot", s.queue.length + " to review"],
    [
      "Security",
      "shield-check",
      count(s.devices, (d) => d.health === "Healthy") +
        " of " +
        s.devices.length +
        " healthy",
    ],
    ["CRM", "users-three", money(sum(deals, (d) => d.value)) + " open"],
    ["Attribution", "path", s.attribution.tracked + " tracked orders"],
  ]
    .map(([name, icon, info]) =>
      button(
        "tab",
        name,
        I(icon) +
          "<span><b>" +
          name +
          "</b><small>" +
          info +
          "</small></span>" +
          I("caret-right"),
        "shortcut",
      ),
    )
    .join("")}</div>`;
}
function queue(s, securityOnly = false) {
  const rows = s.queue.filter(
    (f) => !securityOnly || group(s, f.agent).group === "Security",
  );
  return `<section class="panel queue"><div class="row"><h2>${securityOnly ? "Security findings" : "Review queue"} <small>${rows.length}</small></h2><small>Approval required</small></div>
 ${rows.map((f) => `<div class="finding"><div>${pill(f.priority, tone(f.priority))}</div><div class="subject"><strong>${E(f.name)}</strong><p>${E(f.reason)}</p></div><div class="subject"><strong>${E(f.action)}</strong><p>${group(s, f.agent).name}</p></div>${button("review", f.id, "Review " + I("caret-right"))}</div>`).join("") || '<p class="empty">No recommendations waiting. Run a check to refresh the queue.</p>'}</section>`;
}
const group = (s, id) => s.agents.find((a) => a.id === id);
export function agentHub(s) {
  return `<div class="row sectionTitle"><h2>Agents <small>${s.agents.length} on demand</small></h2>${button("run", "all", I("play") + "Run all checks", "primary")}</div>
 <div class="agentGrid">${s.agents
   .map(
     (a) => `<section class="panel agent">
 <div class="row">${dataLogo(a.id, a.icon)}${pill(a.group)}</div><h2>${a.name}</h2><p>${a.detail}</p>
 <small>Last run · ${stamp(s.runs[a.id].time)}</small>
 <div class="row"><b>${count(s.queue, (f) => f.agent === a.id)} pending</b>${button("run", a.id, I("play") + "Run")}</div></section>`,
   )
   .join("")}</div>
 ${queue(s)}${events(s, 5)}`;
}
export function events(s, limit = 100) {
  return `<section class="panel events"><h2>Workspace activity</h2><div class="eventsBody">${s.events
    .slice(0, limit)
    .map(
      (e) =>
        `<div><small>${stamp(e.time)}</small><strong>${E(e.actor)}</strong><span>${E(e.detail)}</span></div>`,
    )
    .join("")}</div></section>`;
}
export function security(s) {
  const admins = s.users.filter((u) => u.admin);
  return `${stats([
    [
      "Device agents",
      count(s.devices, (d) => d.health !== "Missing") +
        " / " +
        s.devices.length,
      "desktop",
    ],
    [
      "Healthy devices",
      count(s.devices, (d) => d.health === "Healthy"),
      "heartbeat",
    ],
    [
      "Isolated",
      count(s.devices, (d) => d.health === "Isolated"),
      "shield-check",
    ],
    [
      "Admin MFA",
      count(admins, (u) => u.mfa) + " / " + admins.length,
      "fingerprint",
    ],
  ])}
 <div class="row sectionTitle"><h2>Security center</h2><div class="flex">${button("alert", "", I("warning-circle") + "Simulate alert")}${button("run", "Security", I("arrows-clockwise") + "Run checks", "primary")}</div></div>
 <div class="split"><section class="panel"><div class="row"><h2>Endpoint protection</h2><small>Synthetic fleet</small></div>
 <div class="scroll"><table><thead><tr><th>Device</th><th>Platform</th><th>Agent status</th></tr></thead><tbody>${s.devices.map((d) => `<tr><th>${I("desktop")} ${d.name}</th><td>${d.os}</td><td>${pill(d.health, tone(d.health))}</td></tr>`).join("")}</tbody></table></div></section>
 <section class="panel"><h2>Access controls</h2>${s.users.map((u) => `<div class="row identity"><div><strong>${u.name}</strong><p>${u.admin ? "Administrator" : "Standard"}</p></div>${pill(u.mfa ? "MFA on" : "MFA off", u.mfa ? "good" : "danger")}</div>`).join("")}<p class="explain">The access reviewer flags administrators without multi-factor authentication.</p></section></div>${queue(s, true)}`;
}
export function crm(s, today) {
  const open = s.deals.filter(pending);
  return `${stats([
    ["Open pipeline", money(sum(open, (d) => d.value)), "funnel"],
    ["Open deals", open.length, "users-three"],
    [
      "Follow up today",
      count(open, (d) => d.due && d.due <= today),
      "calendar-check",
    ],
    ["Won deals", count(s.deals, (d) => d.stage === "Won"), "check-circle"],
  ])}
 <div class="row sectionTitle"><h2>Sales pipeline</h2>${button("newDeal", "", I("plus") + "New deal", "primary")}</div>
 <div class="board">${s.stages
   .filter((t) => t !== "Lost" || s.deals.some((d) => d.stage === "Lost"))
   .map((stage) => {
     const deals = s.deals.filter((d) => d.stage === stage);
     return `<section class="lane"><div class="row"><h3>${stage}</h3><small>${deals.length}</small></div>${
       deals
         .map((d) =>
           button(
             "deal",
             d.id,
             `<span class="row"><strong>${E(d.name)}</strong>${I("caret-right")}</span><b>${money(d.value)}</b><span class="row">${pill(d.visits.at(-1).channel)}<small>${d.owner}</small></span>
 <small class="${d.due && d.due < today ? "overdue" : ""}">${d.pending ? "Sale pending review" : d.order ? "Order " + E(d.order) : d.stage === "Lost" ? "Closed" : d.due ? "Follow up · " + d.due : "No follow-up"}</small>`,
             "deal",
           ),
         )
         .join("") || '<p class="blank">No deals</p>'
     }</section>`;
   })
   .join(
     "",
   )}</div><p class="explain">Demo date · ${today}. Select a deal to log a visit, edit its stage or propose a sale.</p>`;
}
const trackingFields = () =>
  `<div class="formGrid"><label>Visit channel${select("channel", categories, "Search")}</label><label>Campaign<input id="campaign" placeholder="Optional UTM campaign" maxlength="48"></label></div>`;
export function newDeal(s) {
  modal(`<h2>New deal</h2><p>Use fictional information. The first visit starts this deal’s tracking history.</p>
 <label>Company<input id="name" maxlength="54"></label><div class="formGrid"><label>Deal value (USD)<input id="value" type="number" min="0.01" max="1000000" step="0.01"></label><label>Owner${select("owner", s.owners, "Mae")}</label></div>${trackingFields()}<p role="alert"></p>${button("create", "", "Create deal", "primary")}`);
}
export function detail(s, id) {
  const d = s.deals.find((d) => d.id === id);
  const frozen = d.order || d.pending;
  modal(`<h2>${E(d.name)}</h2><div class="row"><strong>${money(d.value)}</strong>${pill(d.stage)}</div>
 ${
   frozen
     ? `<p>${d.pending ? "Awaiting review in Imports" : "Booked as " + E(d.order)} · ${d.owner}</p>${button("tab", d.pending ? "Imports" : "Attribution", d.pending ? "Review sale" : "View attribution")}`
     : `<div class="formGrid"><label>Deal stage${select(
         "stage",
         s.stages.filter((t) => t !== "Won"),
         d.stage,
       )}</label><label>Owner${select("owner", s.owners, d.owner)}</label></div>
 <label>Next follow-up<input id="due" type="date" value="${d.due}"></label><label>Add a note<input id="note" maxlength="300"></label><div class="row">${button("edit", id, "Save changes", "primary")}${d.stage === "Proposal" ? button("closeDeal", id, "Stage sale") : ""}</div>`
 }
 <p role="alert"></p>
 ${d.notes.map((n) => `<p><small>${n.date}</small> · ${E(n.text)}</p>`).join("")}
 <h3>Tracked visits</h3>${paths(d.visits)}
 ${!frozen ? `<details><summary>Log simulated visit</summary>${trackingFields()}${button("touch", id, "Record visit")}</details>` : ""}`);
}
export function review(s, id) {
  const f = s.queue.find((f) => f.id === id);
  modal(`<h2>${E(f.name)}</h2><p>${group(s, f.agent).name} · ${E(f.reason)}</p><h3>${E(f.action)}</h3>
 ${f.agent === "tracking" ? '<label>Campaign name<input id="campaign" maxlength="48"></label>' : ""}
 <p>Approval updates this simulation only. Dismissed findings return on the next check if still unresolved.</p><p role="alert"></p>
 <div class="row">${button("dismiss", id, "Dismiss")}${button("approve", id, "Approve action", "primary")}</div>`);
}

export function attribution(s, r, model) {
  const a = s.attribution,
    totals = a.models[model];
  const connected = a.journeys.filter((j) => j.tracked);
  const multi = connected.filter((j) => j.touches.length > 1);
  return `<section class="panel allocation"><div class="row"><h2>Revenue credit</h2><div class="ranges">${Object.keys(
    a.models,
  )
    .map(
      (m) =>
        `<button data-act="model" data-id="${m}" aria-pressed="${m === model}">${m}</button>`,
    )
    .join("")}</div></div>
 <strong class="sum">${money(r.totals.net)}</strong><p>${model === "Linear" ? "Net sales split evenly across visits." : "Net sales assigned to the " + model.toLowerCase() + "."} Orders without recorded visits use the booked channel.</p>
 <div class="stacked">${categories.map((c, i) => `<div class="series${i}" style="width:${(100 * totals[c]) / (r.totals.net || 1)}%"></div>`).join("")}</div>
 <div class="allocationStats">${categories.map((c, i) => `<div><p><span class="swatch series${i}"></span>${c}</p><b>${money(totals[c])}</b><small>${((totals[c] * 100) / (r.totals.net || 1)).toFixed(1)}%</small></div>`).join("")}</div></section>
 <div class="lower"><section class="panel"><h2>First-touch campaigns</h2><div class="scroll"><table><thead><tr><th>Campaign</th><th>Source</th><th>Orders</th><th>Net sales</th></tr></thead><tbody>${a.campaigns.map((c) => `<tr><th>${E(c.campaign)}</th><td>${c.channel}</td><td>${c.orders}</td><td>${money(c.net)}</td></tr>`).join("")}</tbody></table></div></section>
 <section class="panel summary"><h2>Tracking coverage</h2>${[
   ["Accepted orders", r.totals.orders],
   ["Recorded journeys", a.tracked],
   ["Multiple visits", multi.length],
   ["Channel only", r.totals.orders - a.tracked],
 ]
   .map(([k, v]) => `<div class="row"><p>${k}</p><b>${v}</b></div>`)
   .join("")}</section></div>
 <section class="panel"><div class="row"><h2>Order journeys</h2><input id="lookup" type="search" aria-label="Search orders" placeholder="Search order ID"></div><div id="journeys"></div></section>`;
}
export function journeys(s, query = "") {
  const records = s.attribution.journeys.filter((j) =>
    j.id.toLowerCase().includes(query.trim().toLowerCase()),
  );
  const byDeal = new Set(s.deals.map((d) => d.order));
  records.sort((a, b) => Number(byDeal.has(b.id)) - Number(byDeal.has(a.id)));
  el("journeys").innerHTML =
    records
      .slice(0, 10)
      .map(
        (r) =>
          `<details><summary>${E(r.id)} · ${r.date} · ${money(r.net)} · ${r.tracked ? r.touches.length + " visits" : "Channel only"}</summary>${paths(r.touches)}</details>`,
      )
      .join("") +
    `<small>Showing ${Math.min(10, records.length)} of ${records.length}. CRM orders appear first.</small>`;
}
export function fields(action) {
  const val = (k) => el(k)?.value.trim();
  const visit = { campaign: val("campaign"), channel: val("channel") };
  if (action === "create") {
    const raw = val("value");
    if (!/^\d+(\.\d{1,2})?$/.test(raw))
      throw Error("Use a dollar value with up to two decimal places.");
    return {
      ...visit,
      name: val("name"),
      value: Math.round(+raw * 100),
      owner: val("owner"),
    };
  }
  if (action === "edit")
    return {
      note: val("note"),
      stage: val("stage"),
      owner: val("owner"),
      due: val("due"),
    };
  if (action === "touch" || action === "approve") return visit;
  return {};
}
export function balancer(s) {
  const p = s.pool;
  const healthy = count(p.nodes, (n) => n.eligible);
  return `<section class="panel routing"><div class="row"><div><h2>Traffic simulator</h2><p>One request uses one capacity unit.</p></div><div class="flex">
 <label>Routing policy${select("policy", ["Weighted", "Round robin"], p.policy)}</label><label>Requests per second<input type="number" min="0" max="3000" value="${p.demand}" id="demand"></label>
 ${button("traffic", "", I("play") + "Route traffic", "primary")}</div></div></section>
 ${stats([
   ["Serving devices", healthy + " / " + p.nodes.length, "hard-drives"],
   ["Capacity", p.capacity + " req/s", "cpu"],
   ["Routed", p.routed + " req/s", "flow-arrow"],
   ["Rejected", p.rejected + " req/s", "warning-circle"],
 ])}
 <section class="panel servers"><div class="row"><h2>Server pool</h2>${pill(p.rejected ? "Over capacity" : p.capacity ? "Within capacity" : "Unavailable", p.rejected || !p.capacity ? "danger" : "good")}</div>
 ${p.nodes
   .map(
     (
       n,
     ) => `<div class="machine"><div class="flex">${dataLogo("endpoint", "hard-drives")}<div><strong>${n.name}</strong><p>${n.capacity} req/s limit</p></div></div>
 <div>${pill(n.mode, n.eligible ? "good" : "amber")}<p>Agent · ${n.health}</p></div>
 <div class="util"><div class="row"><b>${n.load} req/s</b><small>${Math.round((n.load / n.capacity) * 100)}%</small></div><meter min="0" max="${n.capacity}" value="${n.load}" aria-label="${n.name} utilization"></meter></div>
 <div class="flex">${n.mode === "Online" ? button("drain", n.device, "Drain") + button("offline", n.device, "Take offline") : button("restore", n.device, "Restore")}</div></div>`,
   )
   .join("")}
 <p class="explain">Drained servers remain available for maintenance but take no new requests. An offline device simulates failure. Only online devices with healthy security agents receive traffic.</p>
 </section><div class="panel row"><p>${p.policy === "Weighted" ? "Weighted routing favors servers in proportion to their capacity." : "Round robin gives each available device one turn at a time."} Requests beyond capacity are rejected.</p>${button("tab", "Security", "Device security " + I("arrow-right"))}</div>`;
}
