// Local, deterministic rules. Scans create proposals and never modify their targets.
export const agents = [
  {
    id: "endpoint",
    name: "Endpoint monitor",
    group: "Security",
    icon: "shield-check",
    detail:
      "Finds missing protection, stale check-ins and simulated device alerts.",
  },
  {
    id: "access",
    name: "Access reviewer",
    group: "Security",
    icon: "fingerprint",
    detail:
      "Checks privileged demo accounts for missing multi-factor authentication.",
  },
  {
    id: "tracking",
    name: "Campaign auditor",
    group: "Attribution",
    icon: "path",
    detail: "Finds untagged paid visits on open deals for manual correction.",
  },
  {
    id: "sales",
    name: "Follow-up planner",
    group: "CRM",
    icon: "calendar-check",
    detail:
      "Flags open deals without a next step or with an overdue follow-up.",
  },
];
export function log(s, actor, detail) {
  s.events.unshift({ actor, detail, time: new Date().toISOString() });
  s.events.length = Math.min(100, s.events.length);
}
function findings(s, id, today) {
  const rows = [];
  const add = (target, name, reason, action, priority, index) =>
    rows.push({ agent: id, target, name, reason, action, priority, index });
  if (id === "endpoint")
    for (const [i, d] of s.devices.entries()) {
      if (d.health === "Alert")
        add(
          i,
          d.name,
          "Unverified application flagged",
          "Isolate demo device",
          "High",
        );
      if (d.health === "Missing")
        add(
          i,
          d.name,
          "Protection agent missing",
          "Enroll demo device",
          "High",
        );
      if (d.health === "Stale")
        add(
          i,
          d.name,
          "No heartbeat for 48 hours",
          "Simulate fresh heartbeat",
          "Medium",
        );
    }
  if (id === "access")
    for (const [i, user] of s.users.entries()) {
      if (user.admin && !user.mfa)
        add(
          i,
          user.name,
          "Admin account has no second factor",
          "Require demo MFA",
          "High",
        );
    }
  if (id === "tracking" || id === "sales")
    for (const d of s.deals) {
      if (d.stage === "Won" || d.stage === "Lost" || d.pending) continue;
      if (id === "sales" && (!d.due || d.due < today))
        add(
          d.id,
          d.name,
          d.due ? "Missed follow-up on " + d.due : "No follow-up scheduled",
          "Schedule follow-up for " + today,
          "Normal",
        );
      if (id === "tracking")
        d.visits.forEach((v, i) => {
          if (v.channel !== "Direct" && !v.campaign)
            add(
              d.id,
              d.name,
              v.channel + " visit on " + v.date + " has no campaign",
              "Add a campaign label",
              "Medium",
              i,
            );
        });
    }
  return rows;
}
export function run(s, scope, today) {
  const selected = agents.filter(
    (a) => scope === "all" || a.id === scope || a.group === scope,
  );
  if (!selected.length) throw new RangeError("Unknown agent.");
  let total = 0;
  for (const a of selected) {
    const results = findings(s, a.id, today);
    const previous = s.queue.filter((f) => f.agent === a.id);
    s.queue = s.queue.filter((f) => f.agent !== a.id);
    for (const row of results) {
      const old = previous.find((f) => same(f, row));
      s.queue.push({ ...row, id: old?.id ?? s.next++ });
    }
    s.runs[a.id] = { time: new Date().toISOString(), count: results.length };
    total += results.length;
    log(s, a.name, "Check completed · " + results.length + " findings");
  }
  return selected.length + " checks completed · " + total + " findings";
}
function same(a, b) {
  return (
    a.target === b.target &&
    a.index === b.index &&
    a.action === b.action &&
    a.reason === b.reason
  );
}
export function decide(s, q, today) {
  const f = s.queue.find((item) => item.id === q.id);
  if (!f) throw new RangeError("This recommendation is no longer pending.");
  if (q.action === "approve") {
    if (!findings(s, f.agent, today).some((row) => same(f, row)))
      throw new RangeError("The record changed. Run the check again.");
    const deal = s.deals.find((d) => d.id === f.target);
    if (f.agent === "endpoint") {
      const device = s.devices[f.target];
      device.health = device.health === "Alert" ? "Isolated" : "Healthy";
    } else if (f.agent === "access") s.users[f.target].mfa = true;
    else if (f.agent === "sales") deal.due = today;
    else {
      if (
        typeof q.campaign !== "string" ||
        !q.campaign.trim() ||
        q.campaign.length > 48
      )
        throw new RangeError("Enter a campaign label of up to 48 characters.");
      deal.visits[f.index].campaign = q.campaign.trim();
    }
  }
  s.queue = s.queue.filter((item) => item.id !== q.id);
  log(
    s,
    "Operator",
    (q.action === "approve" ? "Approved" : "Dismissed") +
      " · " +
      f.name +
      " · " +
      f.action,
  );
}
// Expire suggestions if a record changes between scans.
export function reconcile(s, today) {
  const current = agents.flatMap((a) => findings(s, a.id, today));
  s.queue = s.queue.filter((item) =>
    current.some((row) => row.agent === item.agent && same(item, row)),
  );
}
