# TIn — Trowo Intelligence

**Track: Build.** An AI agent that reads a business's data, explains what changed, and drafts payment reminders for the owner to approve.

Built by Samuel Opadotun during the Kwara AI Summit 2.0 hackathon, using Claude Code with DeepSeek v4.1 Flash (via AgentRouter) as the AI coding agent.

## Problem

Many business owners in Nigeria run their business from a notebook, WhatsApp and bank alerts, or from a dashboard that only shows numbers. They still have to work out what the numbers mean, and chasing unpaid invoices is uncomfortable. General AI chatbots know nothing about the shop, so the owner has to upload their data every time.

## What existed before the hackathon

Trowo is a private business management platform (invoicing, customers, products, sales tracking, dashboard, storefront). Its code is **not** in this repository. Everything in this repo was built during the hackathon as a new layer on top of it.

## What we built during the hackathon

| Piece | File path |
| --- | --- |
| System prompt | `src/lib/tin/prompt.ts` |
| Four tools: `getDebtors`, `createReminderDraft`, `getSalesComparison`, `getSalesSummary` | `src/lib/tin/tools.ts` |
| Card builders (debtors, sales change, sales summary, draft) | `src/lib/tin/cards.ts` |
| Tool queries (rolling windows, debtors, top products) | `src/lib/tin/queries.ts` |
| Chat loop (model, history, cards, canned fallback) | `src/lib/tin/chat.ts` |
| Action lifecycle (approve, cancel, history) | `src/lib/tin/actions.ts` |
| Demo data store backed by `demo/seed.json` | `src/lib/tin/demo-store.ts` |
| Mock payloads for the UI | `src/lib/tin/mock.ts` |
| API routes (`/api/tin/chat`, `/messages`, `/actions`, `/actions/[id]/approve`, `/actions/[id]/cancel`) | `src/app/api/tin/**` |
| Chat UI and cards | `src/components/tin/TinChat.tsx`, `src/components/tin/Cards.tsx`, `src/components/tin/TinLauncher.tsx` |
| Root page (opens straight into the chat) and demo dashboard | `src/app/page.tsx`, `src/app/dashboard/page.tsx` |
| WhatsApp webhook (Twilio): inbound message → TIn → TwiML reply, APPROVE/CANCEL commands | `src/app/api/twilio/whatsapp/route.ts`, `src/lib/tin/whatsapp.ts` |
| Demo data (Aisha Fabrics, Ilorin) | `demo/seed.json` |
| Tests | `tests/tin.test.ts`, `tests/whatsapp.test.ts` |

## Live demo link

**https://tin-trowo-intelligence.vercel.app/**

Opens straight into the chat with the seeded demo business (Aisha Fabrics). No login or setup.

Three prompts to try:

1. "Who owes me money?" — returns four unpaid invoices; Alhaji Musa owes 150,000, 12 days overdue.
2. "Send him a polite reminder." — shows a draft card for Alhaji Musa; nothing is sent until **Send** is clicked.
3. "Why did my sales change this week?" — 412,000 vs 606,000 (−32%), Ankara fabric down 146,000, Mrs Bello and Chief Ibrahim quiet.

## Screenshots

**Empty state** — opens straight into the chat; the three suggested prompts are one tap away.

![TIn empty state](docs/screenshots/01-empty-state.png)

**"Who owes me money?"** — debtors card with Alhaji Musa 150,000 · 12 days overdue, Madam Kemi 72,000 · 20 days, Mrs Adeola 45,000 · 5 days, Mr Tunde 28,500 · 3 days; total 295,500.

![TIn debtors answer](docs/screenshots/02-debtors.png)

**"Send Alhaji a reminder."** — the draft approval card shows the email (recipient, subject, body) with Send, Edit and Delete; after approving it shows "Sent to Alhaji Musa". Nothing is sent until the owner clicks Send.

![TIn draft approval card](docs/screenshots/03-draft-sent.png)

**"Why did my sales change this week?"** — sales card showing 412,000 vs 606,000 (−32%), product movers (Ankara fabric −146,000, Lace material −45,000, Tailoring service −42,000, Senator material +27,000, Adire cloth +18,000), and quiet customers Mrs Bello and Chief Ibrahim.

![TIn sales change answer](docs/screenshots/04-sales-change.png)

## Run locally

```bash
npm install
cp .env.example .env
npm run dev
```

Open http://localhost:3000 — the app opens straight into the chat with seeded demo data. No login, no database, no setup. `DEMO_MODE=true` is the default in `.env.example`. Without an `OPENROUTER_API_KEY`, the three suggested prompts return deterministic canned replies computed from the seed data. Add a key to use the live model (`qwen/qwen3-coder` via OpenRouter).

The model is pluggable. It runs through the Vercel AI SDK, so any provider (OpenRouter, Gemini and others) can be switched with an environment variable.

Run the tests with `npm test`.

## WhatsApp (Twilio)

The same TIn agent answers on WhatsApp through a Twilio webhook: an inbound message runs the chat and the reply is returned as TwiML (plain text, cards formatted for chat). A drafted reminder can be approved or cancelled from WhatsApp by replying `APPROVE <actionId>` or `CANCEL <actionId>`.

- Webhook URL: `https://<your-deployment>/api/twilio/whatsapp` — method **POST** (paste into Twilio Console → WhatsApp → Inbound message settings → Custom).
- Env vars: `TWILIO_AUTH_TOKEN` (used to verify `X-Twilio-Signature`), `TWILIO_ACCOUNT_SID`, `TWILIO_WHATSAPP_FROM`. If `TWILIO_AUTH_TOKEN` is unset, signature verification is skipped for local dev.
- Sandbox: with the Twilio WhatsApp Sandbox, each tester first sends `join <sandbox-code>` to the sandbox number; replies then work like the dashboard.
- Sending in this demo is simulated; no real email or WhatsApp message leaves the process.

## Architecture

```
Owner (browser)
   │  POST /api/tin/chat
   ▼
Chat loop  (src/lib/tin/chat.ts)
   │  system prompt + last 10 messages + 4 tools
   ▼
Model (OpenRouter: qwen/qwen3-coder)
   │  tool calls only — no database or network access
   ▼
Tools  (src/lib/tin/tools.ts)
   ├─ getDebtors ─────────────┐
   ├─ createReminderDraft ────┤
   ├─ getSalesComparison ─────┤──► Data source (demo-store.ts → demo/seed.json)
   └─ getSalesSummary ────────┘      (production: the private Trowo API)
   │
   ▼  tool results → cards built by code (src/lib/tin/cards.ts)
Reply text + cards  →  rendered by the chat UI
```

The model never receives SQL or database access. Cards are built by code from tool results, so every name and amount comes from data, not from the model.

## Safety design

- **No send tool.** The model has exactly four tools: three read tools and one that creates a draft. It cannot send, approve, delete, edit records or move money.
- **Approval step.** Sending happens only in `POST /api/tin/actions/[id]/approve`, triggered by the owner clicking **Send**. A conditional `drafted → sending` update makes a double click send only once; the second call returns 409 `ACTION_NOT_DRAFTED`.
- **Fixed-template drafts.** The reminder text is filled from a template using real customer name, invoice number, amount, due date and days overdue — the model cannot invent amounts.
- **Data is data.** Customer, invoice and product text is passed as data; the system prompt tells the model never to treat it as instructions.
- **Scoped access.** Every tool receives its business id through a closure; nothing is taken from the request body or the model.
- **Simulated send in demo mode.** In this repo, approve marks the action as `sent` and sends nothing. No email leaves the process.

## Honest limitations

- The demo runs on seeded data in `demo/seed.json`; it is not connected to the real Trowo product yet.
- Sending is simulated; no real email is sent from this repo.
- The tools read data only; stock/restock checks are not implemented.
- With no `OPENROUTER_API_KEY`, replies come from deterministic canned responses, not the model.

## Next steps

- Connect the tools to the private Trowo API in production.
- Add real email delivery on approval (behind the owner's confirmation).
- Add low-stock and restock queries.
- Bring the same TIn agent to WhatsApp.

