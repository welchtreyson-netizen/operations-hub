import { channels, day, validate } from "./ledger.js";
import { agents, run, log, decide, reconcile } from "./agents.js";
import { attribute } from "./attribution.js";

const names = [
  "Juniper Books",
  "Wild Clay Studio",
  "Parker Press",
  "Pear & Pine",
  "Coastline Club",
  "Granite House",
  "Goodwell Co.",
  "Blue Kite",
  "June Studio",
  "Pollen Room",
  "Marble Works",
  "Fern Social",
];
const owners = ["Mae", "Eli", "Nora"];
const campaigns = {
  Search: ["Print essentials", "Gift sets"],
  Social: ["Studio launch", "Summer edit"],
  Direct: ["", ""],
};
const stages = ["New", "Qualified", "Proposal", "Won", "Lost"];
function visit(channel, date, i) {
  return { channel, date, campaign: campaigns[channel][i % 2] };
}
export function install(db, replace = false) {
  db.exec(
    "CREATE TABLE IF NOT EXISTS workspace(id INTEGER PRIMARY KEY,version INTEGER,body TEXT)",
  );
  if (!replace && db.prepare("SELECT id FROM workspace").get()) return;
  const orders = db
    .prepare("SELECT value FROM ledger WHERE kind='orders'")
    .all()
    .map((r) => JSON.parse(r.value))
    .sort((a, b) => b.date.localeCompare(a.date));
  const today = orders[0].date;
  const s = {
    next: 1,
    queue: [],
    runs: {},
    events: [],
    paths: {},
    deals: [],
    devices: [
      "Studio 01",
      "Dispatch 02",
      "Office 03",
      "Counter 04",
      "Design 05",
      "Stock 06",
      "Mobile 07",
      "Packing 08",
    ].map((name, i) => ({
      name,
      os: ["macOS", "Windows", "Windows", "Linux"][i % 4],
      health: ["Alert", "Stale", "Missing"][i] || "Healthy",
    })),
    users: [
      "Operations lead",
      "Studio admin",
      "Inventory lead",
      "Sales associate",
    ].map((name, i) => ({ name, admin: i < 2, mfa: i !== 1 })),
  };
  // Only seed synthetic visit histories for known, generated order IDs.
  const sample = orders.filter((o) => /^W\d+-\d+$/.test(o.id));
  sample.forEach((o, i) => {
    if (i % 4 === 3) return;
    const first = visit(i % 3 ? "Search" : "Social", day(o.date, -4), i);
    const last = visit(o.channel, o.date, i + 1);
    s.paths[o.id] =
      i % 2
        ? [first, last]
        : [first, visit("Social", day(o.date, -1), i), last];
  });
  names.forEach((name, i) => {
    const order = i >= 9 ? sample[(i - 9) * 2] : null;
    const visits = order
      ? s.paths[order.id]
      : [visit(channels[i % 3], day(today, -(i + 1)), i)];
    if (i === 1) visits[0].campaign = "";
    if (i === 7) visits.push(visit("Search", today, i));
    s.deals.push({
      id: i + 1,
      name,
      owner: owners[(i + 1) % 3],
      stage: order ? "Won" : stages[Math.min(2, Math.floor(i / 3))],
      value: order
        ? order.gross
        : ([
            180000, 95000, 320000, 126000, 210000, 87000, 460000, 260000,
            195000,
          ][i] ?? 120000),
      due: order ? "" : i === 4 ? "" : day(today, i === 7 ? -2 : i % 4),
      order: order?.id || "",
      visits,
      notes: [],
    });
  });
  run(s, "all", today);
  db.prepare(
    "INSERT INTO workspace VALUES (1,1,?) ON CONFLICT(id) DO UPDATE SET body=excluded.body,version=version+1",
  ).run(JSON.stringify(s));
}
import { route, configure, defaults } from "./routing.js";
const actions = [
  "traffic",
  "node",
  "run",
  "approve",
  "dismiss",
  "alert",
  "create",
  "edit",
  "touch",
  "closeDeal",
];
export function command(db, q, today, pending) {
  if (!actions.includes(q.action)) return null;
  const { version, body } = db.prepare("SELECT * FROM workspace").get();
  if (q.version !== version)
    throw new RangeError("Workspace changed. Reload before continuing.");
  const s = JSON.parse(body);
  let message = "Saved";
  if (q.action === "traffic" || q.action === "node") message = configure(s, q);
  else if (q.action === "run") message = run(s, q.scope, today);
  else if (q.action === "approve" || q.action === "dismiss") {
    decide(s, q, today);
    message =
      q.action === "approve"
        ? "Demo change applied"
        : "Dismissed until the next check";
  } else if (q.action === "alert") {
    const device = s.devices.find((d) => d.health === "Healthy");
    if (!device)
      throw new RangeError("No healthy device available for this drill.");
    device.health = "Alert";
    log(s, "Simulation", device.name + " · new device alert");
    message = run(s, "endpoint", today);
  } else if (q.action === "create") {
    const name = text(q.name, 54);
    if (
      !owners.includes(q.owner) ||
      !Number.isSafeInteger(q.value) ||
      q.value <= 0 ||
      q.value > 100000000
    )
      throw new RangeError(
        "Select a valid owner and a positive deal value up to $1,000,000.",
      );
    s.deals.push({
      id: s.deals.length + 1,
      name,
      owner: q.owner,
      value: q.value,
      stage: "New",
      visits: [touch(q, today)],
      due: "",
      order: "",
      notes: [],
    });
    log(s, "CRM", "Created deal · " + name);
  } else {
    const d = s.deals.find((d) => d.id === q.id);
    if (!d || d.order || d.pending)
      throw new RangeError("This deal cannot be edited.");
    if (q.action === "edit") {
      if (
        !owners.includes(q.owner) ||
        !stages.includes(q.stage) ||
        q.stage === "Won"
      )
        throw new RangeError("Invalid assignment or stage.");
      if (
        q.due &&
        (typeof q.due !== "string" ||
          !/^20\d\d-\d\d-\d\d$/.test(q.due) ||
          !Number.isFinite(Date.parse(q.due)) ||
          day(q.due, 0) !== q.due)
      )
        throw new RangeError("Choose a valid follow-up date.");
      if (q.note) d.notes.unshift({ date: today, text: text(q.note, 300) });
      Object.assign(d, { stage: q.stage, owner: q.owner, due: q.due || "" });
      log(s, "CRM", d.name + " · " + d.stage + " · " + d.owner);
    } else if (q.action === "touch") {
      d.visits.push(touch(q, today));
      log(s, "Tracking", d.name + " · " + q.channel + " visit");
    } else {
      if (d.stage !== "Proposal")
        throw new RangeError("Move this deal to Proposal first.");
      if (pending) throw new RangeError("Resolve the pending import first.");
      const id = "CRM-" + d.id;
      if (
        db.prepare("SELECT 1 FROM ledger WHERE kind='orders' AND key=?").get(id)
      )
        throw new RangeError("Order ID already exists.");
      const rows = validate({
        orders: [
          {
            id,
            date: today,
            channel: d.visits.at(-1).channel,
            gross: d.value,
            refund: 0,
          },
        ],
        spend: [],
      });
      d.pending = db
        .prepare(
          "INSERT INTO runs(status,added,changed,skipped,staged) VALUES ('Pending',1,0,0,?)",
        )
        .run(JSON.stringify(rows)).lastInsertRowid;
      log(s, "CRM", d.name + " · sale staged for review");
      message = "Check the sale before booking revenue";
    }
  }
  reconcile(s, today);
  persist(db, s);
  return message;
}
function text(value, max) {
  if (typeof value !== "string" || !value.trim() || value.trim().length > max)
    throw new RangeError("Enter 1–" + max + " characters.");
  return value.trim();
}
function touch(q, date) {
  if (!channels.includes(q.channel)) throw new RangeError("Choose a channel.");
  return {
    channel: q.channel,
    date,
    campaign: q.channel === "Direct" || !q.campaign ? "" : text(q.campaign, 48),
  };
}
function persist(db, s) {
  db.prepare("UPDATE workspace SET body=?,version=version+1").run(
    JSON.stringify(s),
  );
}
export function finalize(db, runId, accepted, today) {
  const s = JSON.parse(db.prepare("SELECT body FROM workspace").get().body);
  const deal = s.deals.find((d) => d.pending === runId);
  if (deal) {
    if (accepted) {
      deal.stage = "Won";
      deal.order = "CRM-" + deal.id;
      deal.due = "";
      s.paths[deal.order] = deal.visits;
    }
    delete deal.pending;
    log(
      s,
      "CRM",
      deal.name + (accepted ? " · won" : " · returned to proposal"),
    );
  }
  reconcile(s, today);
  persist(db, s);
}
export function describe(db, rows, report) {
  const { body, version } = db.prepare("SELECT * FROM workspace").get();
  const { paths, ...s } = JSON.parse(body);
  const attribution = attribute(rows, paths, report.from, report.end);
  return {
    ...s,
    pool: route(s.pool ?? defaults(), s.devices),
    version,
    agents,
    owners,
    stages,
    attribution,
  };
}
