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
npm run sync:permits    # pull + score SF and San José permits (PERMITS_MODE=mock to replay offline)
npm run import:cslb -- list.xlsx --as-leads      # CSLB list by class + county
npm run import:vcf -- contacts.vcf --dry-run     # business contacts from your phone
npm run import:jobs -- openings.csv --dry-run    # job openings you collected while searching
npm run dev             # http://localhost:3000
```

Set `DATABASE_URL` (Supabase Postgres) to use a hosted database instead.

## Status

| Piece | Status |
|---|---|
| Pipeline board, funnel KPIs, derived Live/quiet logic | done |
| Lead import: Import leads page (.csv or .xlsx upload, downloadable template) and CLI; flexible headers, re-run safe | done |
| City permits: SF DBI (permits + contractor licenses) and San José (new construction) | done, daily cron |
| Permit scoring for excavator work (tested against real permits) | done |
| CSLB license lists: enrich accounts, optional heavy-class leads | done (file import) |
| Prospect categories (Warehouses) + medium of contact (cold email, cold call, gift basket), with pipeline filters | done |
| Contacts page: phone/email, click-to-call, call log with outcomes + notes, "not called yet" / "called" / "call back" filters | done |
| Company pages: everyone at a company with reached / talked / not-contacted status, add people there, activity + permits; Companies list with reach progress | done |
| Job-opening outreach channel (Bay Area): operator and GC openings become leads, typed from the title; "via job posting" outreach; Lead channel filter | done (manual + CSV) |
| Outreach log covers calls, cold emails and gift baskets | done |
| Pipeline board: drag-and-drop or "Move to" between sales stages (Installed/Live stay automatic), 14-day quiet flags, machines per deal and per column | done |
| + New lead (company + contact in one step), Hot/Warm/Cold, Qualified checkbox, comments, with filters | done |
| Inbound: website demo requests and Instagram ad responses (spreadsheet upload, reads Meta exports as-is) | done |
| Inbound: ENR ads → prototype landing page at /lp/enr with UTM campaign tracking → Hot lead | done (mock page) |
| Password gate for the whole app (`APP_PASSWORD`) | done (prototype-grade) |
| Phone contacts via vCard export: business contacts only, personal ones skipped | done (file import) |
| Telematics heartbeat | mock |
| Cold email, dialer call logging, Twilio, Cal.com, Dropbox Sign, Slack | planned |

## How permit signals work

1. **Fetch.** SF: permits whose description mentions excavation, grading, shoring, trenching, etc., joined to
   the permit's contractor (firm + CSLB license). San José: last-30-day *New Construction* permits
   (grading permits there come from Public Works and are not in this feed).
2. **Score** (`src/lib/permit-score.ts`). Keyword search alone is noisy: the priciest SF matches are
   interior remodels, and some permits literally say "no excavation". The scorer cancels negated phrases,
   penalises interior/trade-only work, and weighs valuation. Several permits from one builder add up.
3. **Match + create.** Lead-tier builders are matched to accounts by CSLB license, then by normalised name,
   and new ones are created as *Sourced*. Existing deals are never moved backwards.
4. **Privacy.** Only businesses are stored. Homeowner and agent names in the city feeds are dropped
   at the adapter; a San José applicant is used only if it is clearly a company.

See `CLAUDE.md` for the domain model and the rules Claude Code follows in this repo.
