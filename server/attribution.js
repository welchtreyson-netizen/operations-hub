import { channels } from "./ledger.js";

// The final touch is the accepted order's channel. Earlier events come from
// the demo tracker or the linked CRM deal. Imports alone imply no prior visits.
export function attribute(orders, paths, from, end) {
  const models = Object.fromEntries(
    ["First touch", "Last touch", "Linear"].map((name) => [
      name,
      Object.fromEntries(channels.map((c) => [c, 0])),
    ]),
  );
  const campaigns = new Map();
  const journeys = [];
  let tracked = 0;
  for (const order of orders) {
    if (!order.id || order.date < from || order.date > end) continue;
    const path = paths[order.id];
    const visits = Array.isArray(path)
      ? path.filter((v) => v.date <= order.date)
      : [];
    const last = visits.at(-1);
    const final = {
      channel: order.channel,
      date: order.date,
      campaign: last?.channel === order.channel ? last.campaign : "",
    };
    const touches = visits.length ? [...visits.slice(0, -1), final] : [final];
    const net = order.gross - order.refund;
    const first = touches[0];
    models["First touch"][first.channel] += net;
    models["Last touch"][final.channel] += net;
    // Keep every cent even when the order does not divide evenly.
    touches.forEach((touch, i) => {
      models.Linear[touch.channel] +=
        Math.floor(net / touches.length) + (i < net % touches.length ? 1 : 0);
    });
    if (visits.length) tracked++;
    const campaign = first.campaign || "Unspecified";
    const key = JSON.stringify([first.channel, campaign]);
    const group = campaigns.get(key) || {
      campaign,
      channel: first.channel,
      orders: 0,
      net: 0,
    };
    group.orders++;
    group.net += net;
    campaigns.set(key, group);
    journeys.push({
      id: order.id,
      date: order.date,
      net,
      touches,
      tracked: !!visits.length,
    });
  }
  journeys.sort((a, b) => b.date.localeCompare(a.date));
  return {
    models,
    campaigns: [...campaigns.values()].sort((a, b) => b.net - a.net),
    journeys,
    tracked,
  };
}
