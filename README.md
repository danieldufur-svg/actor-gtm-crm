# Actor GTM CRM (prototype)

Lead-to-live pipeline for heavy-equipment deployments: every account is tracked from
first permit signal to a machine streaming data. A deal only counts as **Live** when a
deployed unit has sent a heartbeat in the last 48 hours.

> Prototype. Sample data is flagged and labelled in the UI. No outbound messages go to real prospects.

## Run it

```bash
npm install
npm run db:migrate      # creates a local database in .data/ (no setup needed)
npm run db:seed         # sample accounts, machines, permits
npm run import:leads -- path/to/your-leads.csv   # add --dry-run to preview
npm run dev             # http://localhost:3000
```

Set `DATABASE_URL` (Supabase Postgres) to use a hosted database instead.

## Status

| Piece | Status |
|---|---|
| Pipeline board, funnel KPIs, derived Live/quiet logic | done |
| CSV lead import (flexible headers, re-run safe) | done |
| Telematics heartbeat | mock |
| City permits, CSLB, Gmail, Twilio, Cal.com, Dropbox Sign, Slack | planned |

See `CLAUDE.md` for the domain model and the rules Claude Code follows in this repo.
