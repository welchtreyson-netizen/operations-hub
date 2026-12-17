export const channels = ["Search", "Social", "Direct"];
export function day(iso, offset) {
  const d = new Date(iso + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + offset);
  return d.toISOString().slice(0, 10);
}
export function example(start, count) {
  const orders = [],
    spend = [];
  for (let i = 0; i < count; i++) {
    const date = day(start, i),
      n = Date.parse(date) / 86400000;
    for (let j = 0; j < 8 + ((n * 7) % 13) + (n % 4); j++) {
      const channel = channels[(n + j * 5) % 3];
      const gross = 3200 + ((n * 43 + j * 1931) % 10000);
      orders.push({
        id: "W" + n + "-" + (j + 1),
        date,
        channel,
        gross,
        refund: (n + j) % 23 === 0 ? Math.round(gross / 2) : 0,
      });
    }
    spend.push(
      { date, channel: "Search", cost: 9200 + ((n * 857) % 10300) },
      { date, channel: "Social", cost: 6800 + ((n * 23) % 7600) },
    );
  }
  return { orders, spend };
}
export function validate(payload) {
  const check = (ok, message) => {
    if (!ok) throw new RangeError(message);
  };
  check(
    Array.isArray(payload?.orders) && Array.isArray(payload.spend),
    "Include orders and spend arrays.",
  );
  check(
    payload.orders.length + payload.spend.length > 0 &&
      payload.orders.length + payload.spend.length <= 800,
    "Supply 1–800 rows in total.",
  );
  const entries = [];
  for (const kind of ["orders", "spend"]) {
    const keys = new Set();
    for (const [i, r] of payload[kind].entries()) {
      const where = kind + " row " + (i + 1) + " · ";
      check(
        typeof r?.date === "string" &&
          /^20\d{2}-\d\d-\d\d$/.test(r.date) &&
          Number.isFinite(Date.parse(r.date)) &&
          day(r.date, 0) === r.date,
        where + "invalid date.",
      );
      check(
        channels.includes(r.channel),
        where + "expected Search, Social or Direct.",
      );
      const money = (n) => Number.isSafeInteger(n) && n >= 0 && n <= 100000000;
      const { date, channel, id, gross, refund, cost } = r;
      let key, data;
      if (kind === "orders") {
        check(
          typeof id === "string" && /^[a-zA-Z0-9_-]{1,40}$/.test(id),
          where + "invalid order ID.",
        );
        check(
          money(gross) && money(refund) && refund <= gross,
          where + "check gross and refund cents.",
        );
        key = id;
        data = { id, date, channel, gross, refund };
      } else {
        check(
          money(cost) && channel !== "Direct",
          where + "enter paid channel spend in cents.",
        );
        key = date + "/" + channel;
        data = { date, channel, cost };
      }
      check(!keys.has(key), where + "duplicate key.");
      keys.add(key);
      entries.push({ kind, key, data });
    }
  }
  return entries;
}
export function rollup(rows, days) {
  const end = rows.reduce(
    (last, r) => (r.date > last ? r.date : last),
    "2000-01-01",
  );
  const from = day(end, 1 - days),
    previous = day(from, -days);
  const zero = () => ({ orders: 0, gross: 0, refund: 0, net: 0, cost: 0 });
  const totals = zero(),
    prior = zero();
  const byChannel = Object.fromEntries(channels.map((c) => [c, zero()]));
  const series = Object.fromEntries(
    Array.from({ length: days }, (_, i) => [day(from, i), zero()]),
  );
  function add(acc, r) {
    if ("cost" in r) acc.cost += r.cost;
    else {
      acc.orders++;
      acc.gross += r.gross;
      acc.refund += r.refund;
      acc.net += r.gross - r.refund;
    }
  }
  for (const row of rows) {
    if (row.date >= from) {
      add(totals, row);
      add(series[row.date], row);
      add(byChannel[row.channel], row);
    } else if (row.date >= previous) add(prior, row);
  }
  return {
    from,
    end,
    totals,
    prior,
    byChannel,
    series,
    hasComparison: rows.some((r) => r.date <= previous),
  };
}
