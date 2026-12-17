import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { initialize, dispatch } from "../server/domain.js";
function start() {
  const db = new DatabaseSync(":memory:");
  initialize(db);
  return (action, data = {}) => dispatch(db, { action, ...data });
}
import { validate, rollup } from "../server/ledger.js";
test("corrections stay staged until separately acknowledged", () => {
  const call = start(),
    before = call("state");
  const queued = call("stage", { payload: before.sample });
  assert.deepEqual(queued.report, before.report);
  const id = queued.pending.id;
  assert.equal(queued.pending.changed, 1);
  assert.throws(() => call("accept", { id }), /Confirm/);
  assert.throws(() => call("stage", { payload: before.sample }), /Resolve/);
  const result = call("accept", { id, confirm: true });
  assert.equal(result.report.end, "2026-06-29");
  assert.throws(() => call("accept", { id, confirm: true }), /pending/);
  assert.equal(
    call("stage", { payload: before.sample }).runs[0].status,
    "Unchanged",
  );
});
test("reject keeps the ledger intact and records the decision", () => {
  const call = start(),
    before = call("state");
  const { id } = call("stage", { payload: before.sample }).pending;
  const res = call("reject", { id });
  assert.deepEqual(res.report, before.report);
  assert.equal(res.runs[0].status, "Rejected");
});
test("invalid and duplicate inputs cannot change totals", () => {
  const call = start();
  const order = call("state").sample.orders[0];
  for (const changes of [
    { date: "2026-02-29" },
    { channel: "Unknown" },
    { refund: order.gross + 1 },
    { gross: 0.1 },
    {},
  ])
    assert.throws(() =>
      validate({ orders: [order, { ...order, ...changes }], spend: [] }),
    );
});
test("integer cents, inclusive dates and prior period boundaries", () => {
  const order = {
    gross: 2500,
    refund: 600,
    channel: "Search",
    date: "2026-01-01",
  };
  const r = rollup(
    [
      order,
      { ...order, date: "2025-12-25" },
      { ...order, date: "2025-12-26" },
      { cost: 101, date: order.date, channel: order.channel },
    ],
    7,
  );
  assert.equal(r.from, "2025-12-26");
  assert.equal(r.totals.net, 3800);
  assert.equal(r.prior.net, 1900);
  assert.equal(r.byChannel.Search.cost, 101);
});
