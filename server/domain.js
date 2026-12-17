import { day, example, validate, rollup } from "./ledger.js";
import { install, command, describe, finalize } from "./workspace.js";
function save(db, entries) {
  const put = db.prepare(
    "INSERT INTO ledger(kind,key,value) VALUES (?,?,?) ON CONFLICT(kind,key) DO UPDATE SET value=excluded.value",
  );
  for (const e of entries) put.run(e.kind, e.key, JSON.stringify(e.data));
}
function seed(db) {
  db.exec("DELETE FROM ledger; DELETE FROM runs");
  const entries = [
    ...validate(example("2026-05-04", 28)),
    ...validate(example("2026-06-01", 28)),
  ];
  save(db, entries);
  db.prepare(
    "INSERT INTO runs(status,added,changed,skipped) VALUES ('Accepted',?,0,0)",
  ).run(entries.length);
}
export function initialize(db) {
  db.exec(`CREATE TABLE IF NOT EXISTS ledger(kind TEXT,key TEXT,value TEXT,PRIMARY KEY(kind,key));
 CREATE TABLE IF NOT EXISTS runs(id INTEGER PRIMARY KEY AUTOINCREMENT,status TEXT,added INTEGER,changed INTEGER,skipped INTEGER,staged TEXT,created TEXT DEFAULT CURRENT_TIMESTAMP);`);
  if (!db.prepare("SELECT 1 FROM runs").get()) seed(db);
  install(db);
}
export function dispatch(db, q) {
  const days = q.days ?? 28;
  if (![7, 14, 28].includes(days))
    throw new RangeError("Unsupported date range.");
  const pending = db.prepare("SELECT * FROM runs WHERE status='Pending'").get();
  const latest = () =>
    db
      .prepare("SELECT max(json_extract(value,'$.date')) as date FROM ledger")
      .get().date;
  let message = "";
  switch (q.action) {
    case "state":
      break;
    case "reset":
      seed(db);
      install(db, true);
      break;
    case "stage": {
      if (pending) throw new RangeError("Resolve the pending batch first.");
      const lookup = db.prepare(
        "SELECT value FROM ledger WHERE kind=? AND key=?",
      );
      let added = 0,
        changed = 0,
        skipped = 0;
      const changes = [];
      for (const row of validate(q.payload)) {
        const old = lookup.get(row.kind, row.key);
        if (old?.value === JSON.stringify(row.data)) {
          skipped++;
          continue;
        }
        if (old) changed++;
        else added++;
        changes.push({ ...row, before: old ? JSON.parse(old.value) : null });
      }
      db.prepare(
        "INSERT INTO runs(status,added,changed,skipped,staged) VALUES (?,?,?,?,?)",
      ).run(
        changes.length ? "Pending" : "Unchanged",
        added,
        changed,
        skipped,
        changes.length ? JSON.stringify(changes) : null,
      );
      message = changes.length ? "Staged for review" : "No changes to publish";
      break;
    }
    case "accept":
    case "reject": {
      if (!pending || pending.id !== q.id)
        throw new RangeError(
          "This batch is no longer pending. Refresh the page.",
        );
      if (q.action === "accept") {
        if (pending.changed && q.confirm !== true)
          throw new RangeError(
            "Confirm the changes to existing records first.",
          );
        save(db, JSON.parse(pending.staged));
      }
      finalize(db, pending.id, q.action === "accept", latest());
      message = q.action === "accept" ? "Accepted" : "Rejected";
      db.prepare("UPDATE runs SET status=?,staged=NULL WHERE id=?").run(
        message,
        q.id,
      );
      break;
    }
    default:
      message = command(db, q, latest(), pending);
      if (message === null) throw new RangeError("Unknown action.");
  }
  const data = db
    .prepare("SELECT value FROM ledger")
    .all()
    .map((r) => JSON.parse(r.value));
  const report = rollup(data, days);
  const sample = example(day(report.end, 1), 1);
  const previous =
    data.find((r) => r.id && r.date === report.end) || data.find((r) => r.id);
  sample.orders.unshift({
    ...previous,
    channel: previous.channel === "Search" ? "Social" : "Search",
  });
  const queue = db.prepare("SELECT * FROM runs WHERE status='Pending'").get();
  const runs = db
    .prepare(
      "SELECT id,status,added,changed,skipped,created FROM runs ORDER BY id DESC LIMIT 100",
    )
    .all();
  return {
    report,
    workspace: describe(db, data, report),
    runs,
    pending: queue ? { ...queue, staged: JSON.parse(queue.staged) } : null,
    sample,
    message,
  };
}
