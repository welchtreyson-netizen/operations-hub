import { log } from "./agents.js";

// A burst represents one second of independent, fixed-cost requests. Capacity
// is a hard limit. Disabled or untrusted devices cannot receive new work.
export function defaults() {
  return {
    policy: "Weighted",
    demand: 720,
    nodes: [360, 240, 180, 120].map((capacity, i) => ({
      device: i + 3,
      capacity,
      mode: "Online",
    })),
  };
}
export function route(pool, devices) {
  const nodes = pool.nodes.map((node) => {
    const d = devices[node.device];
    return {
      ...node,
      name: d.name,
      health: d.health,
      eligible: node.mode === "Online" && d.health === "Healthy",
      load: 0,
      score: 0,
    };
  });
  const capacity = nodes
    .filter((n) => n.eligible)
    .reduce((sum, n) => sum + n.capacity, 0);
  let routed = 0,
    cursor = 0;
  for (let i = 0; i < pool.demand; i++) {
    const available = nodes.filter((n) => n.eligible && n.load < n.capacity);
    if (!available.length) break;
    let chosen;
    if (pool.policy === "Weighted") {
      // Smooth weighted round robin uses the serving capacity as the weight.
      let total = 0;
      for (const node of available) {
        node.score += node.capacity;
        total += node.capacity;
        if (!chosen || node.score > chosen.score) chosen = node;
      }
      chosen.score -= total;
    } else {
      do {
        chosen = nodes[cursor];
        cursor = (cursor + 1) % nodes.length;
      } while (!chosen.eligible || chosen.load >= chosen.capacity);
    }
    chosen.load++;
    routed++;
  }
  return { ...pool, nodes, capacity, routed, rejected: pool.demand - routed };
}
export function configure(s, q) {
  const pool = (s.pool ??= defaults());
  let message;
  if (q.action === "traffic") {
    if (
      !["Weighted", "Round robin"].includes(q.policy) ||
      !Number.isSafeInteger(q.demand) ||
      q.demand < 0 ||
      q.demand > 3000
    )
      throw new RangeError("Choose a policy and 0–3,000 requests per second.");
    pool.policy = q.policy;
    pool.demand = q.demand;
    message = q.policy + " · " + q.demand + " requests/s";
  } else {
    const n = pool.nodes.find((node) => node.device === q.id);
    if (!n || !["Online", "Drained", "Offline"].includes(q.mode))
      throw new RangeError("Invalid server update.");
    n.mode = q.mode;
    message = s.devices[n.device].name + " · " + n.mode;
  }
  log(s, "Load balancer", message);
  return message;
}
