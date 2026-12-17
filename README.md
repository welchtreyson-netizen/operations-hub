# Operations Hub · Ledgerline

A corrected order can move sales from one marketing channel to another while total revenue stays flat. Ledgerline compares each incoming record with the accepted ledger, shows the differences and waits for a decision before updating the dashboard.

![Sales, refunds and ad spend for a fictional shop, with daily bars and channel totals](docs/overview.png)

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

The demo uses fictional single-currency records, local JSON import and deterministic sample data. Attribution is provided by the input. It does not establish causality. The activity log stores batch outcomes and counts, and the screen displays the latest 100. A larger system would retain detailed change history, track data completeness by source, and separate approval permissions from ingestion.
