import {
  api,
  bind,
  modal,
  close,
  el,
  icon as I,
  esc as E,
  notify,
} from "./ui.js";
let state,
  tab = "Overview",
  days = 28;
const money = (n) =>
  (n / 100).toLocaleString("en-US", { style: "currency", currency: "USD" });
const ratio = (r) => (r.cost ? (r.net / r.cost).toFixed(2) + "×" : "—");
const short = (s) =>
  new Date(s + "T00:00Z").toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
function metric(label, key, format, icon) {
  const { totals, prior, hasComparison } = state.report;
  const p = prior[key],
    n = totals[key];
  const delta = p && hasComparison ? (100 * (n - p)) / p : null;
  return `<div class="metric"><div class="row">${label}${I(icon)}</div><strong>${format(n)}</strong>
 ${delta === null ? "<small>No prior comparison</small>" : `<small><b class="${delta < 0 ? "down" : "up"}">${delta > 0 ? "+" : ""}${delta.toFixed(1)}%</b> vs prior ${days} days</small>`}</div>`;
}
function report() {
  const { totals: t, series, byChannel } = state.report;
  const max = Math.max(
    ...Object.values(series).flatMap((r) => [r.net, r.cost]),
    100,
  );
  const ceiling = Math.ceil(max / 50000) * 50000;
  const pct = (n) => (100 * n) / ceiling;
  return `<section class="metrics">${metric("Net sales", "net", money, "currency-dollar")}${metric("Orders", "orders", (n) => n, "package")}${metric("Refunds", "refund", money, "arrow-u-down-left")}${metric("Ad spend", "cost", money, "megaphone")}</section>
 <section class="panel"><div class="row"><h2>Daily performance</h2><div class="legend"><span>Net sales</span><span>Ad spend</span></div></div>
 <div class="plot"><div class="axis">${[4, 3, 2, 1, 0].map((n) => "<span>$" + Number(((n * ceiling) / 400).toFixed(2)).toLocaleString("en-US") + "</span>").join("")}</div>
 <div class="bars">${Object.entries(series)
   .map(
     ([date, r], i) =>
       `<button data-act="day" data-id="${date}" aria-label="${short(date)}, sales ${money(r.net)}, spend ${money(r.cost)}" title="${date} · ${money(r.net)} sales · ${money(r.cost)} spend"><i style="height:${pct(r.net)}%"></i><i style="height:${pct(r.cost)}%"></i>${i % (days / 7) === 0 ? "<small>" + short(date) + "</small>" : ""}</button>`,
   )
   .join("")}</div></div></section>
 <div class="lower"><section class="panel"><h2>Channel breakdown</h2><div class="scroll"><table><thead><tr><th>Channel</th><th>Orders</th><th>Net sales</th><th>Ad spend</th><th>ROAS</th></tr></thead><tbody>${Object.entries(
   byChannel,
 )
   .map(
     ([c, r]) =>
       `<tr><th>${c}</th><td>${r.orders}</td><td>${money(r.net)}</td><td>${money(r.cost)}</td><td>${ratio(r)}</td></tr>`,
   )
   .join("")}</tbody></table></div></section>
 <section class="panel summary"><div class="row"><h2>Sales summary</h2>${I("receipt")}</div>${[
   ["Gross sales", t.gross],
   ["Refunds", -t.refund],
   ["Net sales", t.net],
 ]
   .map(
     ([label, value]) =>
       `<div class="row"><p>${label}</p><strong>${money(value)}</strong></div>`,
   )
   .join("")}</section></div>`;
}
function imports() {
  const p = state.pending;
  if (!p)
    return `<section class="panel empty">${I("tray")}<h2>Review an incoming batch</h2><p>Try a synthetic day of sales and ad spend with one attribution change, or paste your own JSON.</p><div class="flex"><button class="primary" data-act="sample">Stage sample batch</button><button class="outline" data-act="custom">Import JSON</button></div></section>`;
  const changed = p.staged.filter((r) => r.before);
  const additions = p.staged.filter((r) => !r.before);
  return `<section class="panel"><div class="row"><h2>Batch #${p.id}</h2><span class="tag">Pending review</span></div><p class="intro">${p.added} additions · ${p.changed} corrections · ${p.skipped} unchanged. The overview still shows the last accepted data.</p>
 ${changed
   .map(
     ({ key, data, before }) =>
       `<div class="difference"><strong>${E(key)}</strong>${Object.keys(data)
         .filter((k) => data[k] !== before[k])
         .map(
           (k) =>
             `<div class="row"><span>${k}</span><span>${display(k, before[k])} → ${display(k, data[k])}</span></div>`,
         )
         .join("")}</div>`,
   )
   .join("")}
 ${additions.length ? `<details><summary>Inspect ${p.added} new rows</summary>${additions.map((r) => `<p>${E(r.key)} · ${r.data.date} · ${r.data.channel} · ${r.kind === "orders" ? money(r.data.gross) + " gross, " + money(r.data.refund) + " refunded" : money(r.data.cost) + " spent"}</p>`).join("")}</details>` : ""}
 ${p.changed ? '<label class="confirm"><input type="checkbox" id="confirm">I reviewed the corrections to existing records.</label>' : ""}
 <div class="flex"><button class="primary" data-act="accept">Accept batch</button><button class="outline" data-act="reject">Reject batch</button></div></section>`;
}
function display(k, v) {
  return ["gross", "refund", "cost"].includes(k) ? money(v) : E(v);
}
function history() {
  return `<section class="panel"><h2>Recent batches</h2><div class="scroll"><table><thead><tr><th>Batch</th><th>Staged (UTC)</th><th>Added*</th><th>Changed*</th><th>Skipped</th><th>Status</th></tr></thead><tbody>${state.runs.map((r) => `<tr><th>#${r.id}</th><td>${r.created}</td><td>${r.added}</td><td>${r.changed}</td><td>${r.skipped}</td><td>${r.status}</td></tr>`).join("")}</tbody></table></div><small>* Counts describe the proposal. Only accepted batches changed the ledger.</small></section>`;
}
import * as workspace from "./workspace.js";
let model = "Last touch";
function render() {
  const { report: r, workspace: s } = state;
  const pages = {
    Overview: () => workspace.shortcuts(s) + report(),
    Imports: imports,
    Activity: () => history() + workspace.events(s),
    Security: () => workspace.security(s),
    "Load balancer": () => workspace.balancer(s),
    "Agent hub": () => workspace.agentHub(s),
    CRM: () => workspace.crm(s, r.end),
    Attribution: () => workspace.attribution(s, r, model),
  };
  const ranged = ["Overview", "Attribution"].includes(tab);
  const dates = short(r.from) + " – " + short(r.end) + ", " + r.end.slice(0, 4);
  el("app").innerHTML =
    `<aside><div class="brand">${I("intersect-three-fill")}Ledgerline</div><div class="org">${I("storefront")}Folio Supply</div>
 <nav>${workspace.sidebar(s, !!state.pending, tab)}</nav>
 <div class="bottom"><span>Local demo · USD</span><button data-act="reset">${I("arrow-counter-clockwise")}Reset data</button></div></aside>
 <main><div class="row top"><span>Operations Hub / ${tab}</span><button class="primary" data-act="tab" data-id="Imports">${I("upload-simple")}Import data</button></div>
 <header><div><h1>${tab === "Overview" ? "Sales overview" : tab === "CRM" ? "Customer relationships" : tab}</h1><p>${ranged ? dates : workspace.hints[tab]}</p></div>
 ${ranged ? `<div class="ranges">${[7, 14, 28].map((n) => `<button data-act="days" data-id="${n}" aria-pressed="${days === n}">${n} days</button>`).join("")}</div>` : ""}</header>
 ${state.pending && tab === "Overview" ? '<button class="alert" data-act="tab" data-id="Imports">Batch awaiting review →</button>' : ""}
 ${pages[tab]()}</main>`;
  if (tab === "Attribution") {
    workspace.journeys(s);
    el("lookup").oninput = (e) => workspace.journeys(s, e.target.value);
  }
}
bind(async (act, id) => {
  const s = state.workspace;
  if (act === "tab") {
    close();
    tab = id;
    render();
    window.scrollTo(0, 0);
    return;
  }
  if (["traffic", "drain", "offline", "restore"].includes(act)) {
    const data =
      act === "traffic"
        ? { policy: el("policy").value, demand: el("demand").valueAsNumber }
        : {
            id: +id,
            mode: { drain: "Drained", offline: "Offline", restore: "Online" }[
              act
            ],
          };
    const controls=document.querySelectorAll('.routing input,.routing select,.routing button,.machine button')
    controls.forEach(control=>control.disabled=true)
    try{state = await api(act === "traffic" ? "traffic" : "node", {
      ...data,
      days,
      version: s.version,
    });}finally{controls.forEach(control=>control.disabled=false)}
    render();
    notify(state.message);
    return;
  }
  if (act === "model") {
    model = id;
    render();
    return;
  }
  if (act === "deal") return workspace.detail(s, +id);
  if (act === "newDeal") return workspace.newDeal(s);
  if (act === "review") return workspace.review(s, +id);
  if (
    [
      "create",
      "touch",
      "edit",
      "closeDeal",
      "run",
      "alert",
      "approve",
      "dismiss",
    ].includes(act)
  ) {
    if (
      act === "closeDeal" &&
      (el("note").value.trim() ||
        ["owner", "stage", "due"].some(
          (k) => el(k).value !== s.deals.find((d) => d.id === +id)[k],
        ))
    )
      throw Error("Save your edits before staging this sale.");
    state = await api(act, {
      days,
      version: s.version,
      id: +id,
      scope: id,
      ...workspace.fields(act),
    });
    close();
    if (act === "closeDeal") tab = "Imports";
    render();
    if (act === "touch") workspace.detail(state.workspace, +id);
    else notify(state.message);
    return;
  }
  if (act === "day") {
    const r = state.report.series[id];
    return modal(
      `<h2>${id}</h2>${Object.entries(r)
        .map(
          ([k, v]) =>
            `<div class="row"><p>${k}</p><strong>${k === "orders" ? v : money(v)}</strong></div>`,
        )
        .join("")}`,
    );
  }
  if (act === "custom")
    return modal(
      `<h2>Import JSON</h2><p>Use integer US cents. New records and corrections wait for review.</p><label>Batch JSON<textarea rows="12" id="json">${E(JSON.stringify({ orders: state.sample.orders.slice(1, 2), spend: state.sample.spend }, null, 2))}</textarea></label><p role="alert"></p><button class="primary" data-act="stage">Stage batch</button>`,
    );
  if (
    act === "reset" &&
    !confirm(
      "Replace the full workspace, including deals, imports and security history, with the original demo?",
    )
  )
    return;
  if (act === "days") {
    days = +id;
    act = "state";
  }
  let payload;
  if (act === "stage") {
    try {
      payload = JSON.parse(el("json").value);
    } catch {
      throw Error("Check the JSON syntax.");
    }
  }
  if (act === "sample") {
    act = "stage";
    payload = state.sample;
  }
  state = await api(act, {
    days,
    payload,
    id: state.pending?.id,
    confirm: el("confirm")?.checked,
  });
  close();
  if (act === "reset" || act === "accept") tab = "Overview";
  if (act === "reject") tab = "Activity";
  render();
  if (state.message) notify(state.message);
});
state = await api("state", { days });
render();
