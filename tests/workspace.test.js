import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { dispatch, initialize } from "../server/domain.js";
import { attribute } from "../server/attribution.js";

function simulation() {
  const db = new DatabaseSync(":memory:");
  initialize(db);
  let state = dispatch(db, { action: "state" });
  return (action = "state", args = {}) =>
    (state = dispatch(db, {
      action,
      version: state.workspace.version,
      ...args,
    }));
}
test("checks are repeatable, require review and ignore stale approvals", () => {
  const call = simulation(),
    before = call().workspace;
  const w = call("run", { scope: "all" }).workspace;
  assert.equal(w.queue.length, before.queue.length);
  assert.deepEqual(before.devices, w.devices);
  const issue = w.queue.find((f) => f.action.startsWith("Isolate"));
  assert.throws(
    () => call("approve", { id: issue.id, version: before.version }),
    /changed/,
  );
  assert.equal(
    call("approve", { id: issue.id }).workspace.devices[issue.target].health,
    "Isolated",
  );
  assert.throws(() => call("approve", { id: issue.id }), /no longer/);
  const admin = w.queue.find((f) => f.agent === "access");
  call("dismiss", { id: admin.id });
  const newResult = call("run", { scope: "Security" }).workspace;
  assert.equal(newResult.users[admin.target].mfa, false);
  assert.ok(newResult.queue.some((f) => f.agent === "access"));
});
test("CRM sales use the review gate, rejected sales remain editable", () => {
  const call = simulation();
  const before = call();
  call("create", {
    name: "Sun Room",
    owner: "Mae",
    channel: "Social",
    campaign: "Spring",
    value: 9157,
  });
  const id = call().workspace.deals.at(-1).id;
  assert.throws(() => call("closeDeal", { id }), /Proposal/);
  call("edit", { id, stage: "Proposal", owner: "Mae", note: "Quote sent" });
  call("touch", { id, channel: "Search", campaign: "Retargeting" });
  const staged = call("closeDeal", { id });
  assert.deepEqual(staged.report, before.report);
  assert.throws(() => call("touch", { id, channel: "Direct" }), /cannot/);
  call("reject", { id: staged.pending.id });
  const retry = call("closeDeal", { id });
  const after = call("accept", { id: retry.pending.id });
  assert.equal(after.report.totals.net, before.report.totals.net + 9157);
  assert.equal(after.workspace.deals.at(-1).stage, "Won");
  const models = after.workspace.attribution.models;
  assert.equal(
    models["First touch"].Social -
      before.workspace.attribution.models["First touch"].Social,
    9157,
  );
  assert.equal(
    models["Last touch"].Search -
      before.workspace.attribution.models["Last touch"].Search,
    9157,
  );
  for (const row of Object.values(models))
    assert.equal(
      Object.values(row).reduce((a, b) => a + b),
      after.report.totals.net,
    );
});
test("linear split distributes the extra cent and respects refunds", () => {
  const date = "2026-06-18";
  const r = attribute(
    [{ date, id: "sample", channel: "Direct", gross: 700, refund: 599 }],
    {
      sample: [
        { date, channel: "Social" },
        { date, channel: "Direct" },
      ],
    },
    date,
    date,
  );
  assert.equal(r.models.Linear.Social, 51);
  assert.equal(r.models.Linear.Direct, 50);
});
test("outdated recommendations expire and campaign edits require input", () => {
  const call = simulation();
  const w = call().workspace;
  const f = w.queue.find((f) => f.agent === "tracking");
  assert.throws(() => call("approve", { id: f.id, campaign: "" }), /campaign/);
  const after = call("approve", { id: f.id, campaign: "Summer" }).workspace;
  assert.equal(
    after.deals.find((d) => d.id === f.target).visits[f.index].campaign,
    "Summer",
  );
  const task = w.queue.find((f) => f.agent === "sales");
  const saved = call("edit", {
    id: task.target,
    owner: "Eli",
    stage: "Lost",
  }).workspace;
  assert.ok(!saved.queue.find((f) => f.id === task.id));
});
test("routing respects device health, maintenance, policy and overload", () => {
  const call = simulation();
  const first = call().workspace.pool;
  assert.deepEqual(
    first.nodes.map((n) => n.load),
    [288, 192, 144, 96],
  );
  const round = call("traffic", { policy: "Round robin", demand: 400 })
    .workspace.pool;
  assert.deepEqual(
    round.nodes.map((n) => n.load),
    [100, 100, 100, 100],
  );
  const incident = call("alert").workspace;
  assert.equal(incident.pool.nodes[0].load, 0);
  const isolate = incident.queue.find(
    (f) => f.target === 3 && f.agent === "endpoint",
  );
  assert.equal(
    call("approve", { id: isolate.id }).workspace.pool.nodes[0].eligible,
    false,
  );
  call("node", { id: 4, mode: "Drained" });
  const p = call("node", { id: 5, mode: "Offline" }).workspace.pool;
  assert.equal(p.routed, 120);
  assert.equal(p.rejected, 280);
  const down = call("node", { id: 6, mode: "Offline" }).workspace.pool;
  assert.equal(down.routed, 0);
  assert.equal(
    call("node", { id: 6, mode: "Online" }).workspace.pool.routed,
    120,
  );
  assert.throws(
    () => call("traffic", { demand: 99999, policy: "Weighted" }),
    /policy/,
  );
});
