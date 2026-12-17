# Operations Hub · Ledgerline

[Try the interactive demo](https://treysonwelch.com/demos/operations-hub/) · [All demos](https://treysonwelch.com/demos/)

> Independent portfolio project with synthetic data. The devices, agents, customer journeys and revenue are simulated. The demo sends no traffic to managed devices and collects no visitor attribution data. Hosted changes stay in memory and reset on reload.

A corrected order can move sales from one marketing channel to another while total revenue stays flat. Ledgerline compares each incoming record with the accepted ledger, shows the differences and waits for a decision before updating the dashboard.

![Sales, refunds and ad spend for a fictional shop, with daily bars and channel totals](docs/overview.png)

## Follow one deal from first visit to booked sale

1. In **CRM**, open Blue Kite. Inspect the source and campaign on its visits. Add a simulated visit from a different channel.
2. Stage the sale, then accept it in **Imports**. Before acceptance, its value stays in the pipeline. Rejection returns it to Proposal.
3. In **Attribution**, search for `CRM-8`. Compare first touch, last touch and a linear split. Each model allocates the same net sales down to the cent. Orders without tracked visits use the booked channel. The campaign table always uses first touch.

![Fictional customer pipeline with owners, deal values and follow-up dates](docs/crm.png)

## Review the agents' work

The [four local agents](server/agents.js) run deterministic rules on demand. The endpoint monitor checks agent coverage, device alerts and missing heartbeats. The access reviewer checks simulated admin MFA. The campaign auditor flags missing labels. The follow-up planner finds open deals that need attention.

Run all checks, review a recommendation, then approve or dismiss it. The server rechecks the finding before applying a change. A dismissed issue can return if the underlying condition still holds. **Activity** displays the last 100 workspace events alongside the batch history.

![Four agents and a human review queue](docs/agents.png)

## Simulate a server failure

The [load balancer](server/routing.js) distributes one second of synthetic demand across four devices. Weighted round robin uses the capacity of each device as its weight. Simple round robin gives each available device a turn. A request costs one unit and unused capacity does not carry over.

Try 720 requests per second. Drain the 360-unit device to see 180 rejections, then restore it. Switch to **Security** and simulate an alert. The affected endpoint immediately stops serving traffic. Approval of isolation keeps it outside the pool. Changing its administrative mode cannot override an unhealthy security status.

![Per-device capacity, routing policy and maintenance controls](docs/routing.png)

![Simulated endpoint protection and access controls](docs/security.png)

These checks only change fictional records. They do not inspect a real device, run security software, send traffic or enforce policy. The CRM records visits that you enter explicitly. It does not track website visitors.

## Try a reconciliation

1. Switch between 7, 14 and 28 days. Select a bar to inspect that day's orders, gross sales, refunds, net sales and spend.
2. Open **Imports → Stage sample batch**. The proposal adds a new day and changes one previous order's attribution.
3. Inspect the existing record and expand the new rows. Return to **Overview** to confirm that the published totals are unchanged.
4. Reject the proposal and inspect **Activity**. Stage another sample, acknowledge the correction and accept. The report now includes the new day.
5. Use **Import JSON** for a custom batch. Replaying identical records creates an unchanged run, without adding duplicate sales.

<img src="docs/phone.png" alt="Mobile sales overview with seven, fourteen and twenty-eight day reporting options" width="300">

## Run locally

Use Node.js 24 and npm. No build step or service account is required.

```sh
npm ci
npm start
```

Open [127.0.0.1:4213](http://127.0.0.1:4213). The Node server listens on loopback and seeds fictional records on first use. It stores changes in `.data/local.sqlite`, which Git ignores. Copy [.env.example](.env.example) to `.env` and set `VOLATILE=1` for an in-memory session or change `PORT` before restarting. Node may print an experimental SQLite warning.

This is a single-machine demonstration with no login. Keep it on loopback and use fictional data. The reset control replaces the local records. It cannot undo exports.

## Stack and tests

The interface uses browser-native JavaScript modules and CSS. Node HTTP serves a small allowlist of assets and a JSON API. The built-in SQLite driver runs each mutation in a transaction. Fontsource supplies IBM Plex Sans under the SIL Open Font License. Icons come from Phosphor under MIT. All assets load locally.

```sh
npm test
npx playwright install chromium
npm run test:e2e
```

The browser tests run against a separate in-memory server on port 4313. Set `PW_CHANNEL=chrome` to use an installed Chrome browser. Run `npm run format` to format the source with Prettier.

## Architecture

```mermaid
flowchart LR
  CRM[Deals and tracked visits] --> Import
  Agents[Rule checks] --> Review[Operator decisions]
  Review --> CRM
  Review --> Fleet[Device health]
  Fleet --> Routing[Traffic simulator]
  Import[Orders and ad spend] --> Check[Validate dates and integer cents]
  Check --> Compare[Compare by stable key]
  Compare --> Queue[Pending batch]
  Queue --> Accept[Confirm and accept]
  Queue --> Reject[Reject]
  Accept --> DB[(Accepted ledger)]
  Accept --> History[Activity log]
  Reject --> History
  DB --> Metrics[Daily and channel totals]
```

## Input contract

```json
{
  "orders": [{"id":"demo-77","date":"2026-06-29","channel":"Search","gross":9800,"refund":1200}],
  "spend": [{"date":"2026-06-29","channel":"Search","cost":2300}]
}
```

Supply both arrays with 1–800 combined rows and a JSON body up to 128 KiB. Orders use a stable ID, and spend uses a date and channel pair. Search and Social accept spend. Direct accepts orders only. Dates use UTC calendar days. All amounts are nonnegative integer US cents. Refunds cannot exceed gross sales. A correction replaces a complete record. Omitted rows stay in place.

The [ledger](server/ledger.js) rejects duplicate keys within a batch. The [review service](server/domain.js) allows one pending batch at a time, requires a separate confirmation for corrections and verifies the batch ID again at decision time. The server commits the accepted records and the activity update together.

## Reading the numbers

Net sales are gross sales less refunds. Channel ROAS divides net sales attributed to that channel by ad spend. A dash indicates zero spend. The summary excludes product costs, taxes and fulfillment. Changes compare adjacent periods ending on the latest accepted date. Days without data contribute zero, so incomplete imports can distort comparisons.

## Tradeoffs and next steps

The demo uses fictional single-currency records, local JSON import and deterministic sample data. The overview reports the booked channel. The attribution simulator redistributes credit for comparison and does not establish causality. The activity log stores batch outcomes and counts, and the screen displays the latest 100. A larger system would retain detailed change history, track data completeness by source, and separate approval permissions from ingestion.

## Build the hosted demo

After installing dependencies and Playwright Chromium, run these commands from the project root.

```sh
npm run build:demo
npm run test:demo
```

Serve the contents of `dist/` from a static HTTP server. The browser runs the application's domain logic against a temporary SQLite database via sql.js. Serve `.wasm` files as `application/wasm`. The browser test exercises the build under a nested URL and checks for unexpected network requests. Use fictional examples only. Files you download remain on your device after a reset.
