# Actor GTM CRM — notes for Claude Code

Proof-of-concept CRM for Actor (labs.actor), which installs autonomy hardware on
heavy equipment (excavators, wheel loaders). The CRM tracks every deployment
**from lead to live**: a deal only counts once the machine is sending data.

@AGENTS.md

## Domain

- **Account**: a contractor, dealer, fleet owner or Actor Fleet renter (`accounts.type`).
- **Contact**: principals, fleet managers, dealer execs. `preferredChannel` matters:
  contractors often answer SMS faster than email.
- **Machine**: make, model, serial, hour meter, owned by an account.
- **Deployment**: an Actor hardware unit installed on a machine. `lastHeartbeatAt`
  comes from the telematics feed (AEMP / ISO 15143-3 shaped; mocked for now).
- **Activity**: any touch: email, sms, call, site visit, walk-up, install, note.
- **Job opening**: a posting for an equipment operator ("Operator position opening") or a
  superintendent/PM ("GC position opening"); it creates or attaches to an account with source
  `job_posting`. Types and the title classifier live in `src/lib/job-postings.ts`. Postings are
  logged by hand or CSV; don't scrape job boards (their terms forbid it); use a licensed jobs API.
- **Equipment operator jobs feed** (`src/integrations/jobs-feed/`, `JOBS_FEED_MODE`): a licensed jobs API adapter
  (mock unless `JOBS_API_URL`/`JOBS_API_KEY` are set). Keeps Bay Area heavy-equipment operator postings
  (`isEquipmentOperatorTitle`), skips forklift jobs; "Pull operator jobs" on the Job openings page.
- **Inbound channels**: `website_demo` and `instagram_ad` arrive as spreadsheet exports on the Import page
  (`src/lib/inbound.ts`; Meta Leads Center exports are UTF-16/tab and use full_name, phone_number...).
  `enr_ad` arrives from the landing page at `/lp/enr` (UTM tags on the ad link go onto the timeline).
  The landing page is a labelled prototype behind `APP_PASSWORD`; never make it public under Actor's name.
- **Installable on phones** (PWA): `src/app/manifest.ts`, icons in `public/icons/` + `src/app/apple-icon.png` (generic
  bar-chart mark, no Actor logo); on small screens the sidebar becomes a top bar with a Menu button (`mobile-menu.tsx`).
- CRM screens live in the `src/app/(crm)` route group (sidebar layout); standalone pages like `/lp/enr` sit outside it.
- **ENR Top 400** (`/enr`, logic `src/lib/enr.ts`, import `src/integrations/enr/`, `npm run import:enr -- list.csv`): firms with
  ≥25% industrial/petroleum revenue are labelled **Petroleum**, ≥25% telecom (ENR counts data centers there) **Data centers**
  (`accounts.category`; both → bigger share); each becomes a Sourced lead on the Demos pipeline, source `enr_top_400`.
  The list is ENR's copyrighted data: upload it, never commit it to the repo.
- **Email automations** (Clay-style): sequences in `src/lib/sequences.ts` (merge fields), trigger rules in
  `src/lib/automations.ts` (new lead → intro, Hot → site visit, quiet 14 d → check-in, Sales prospect → dealer), runner
  `src/integrations/automations/run.ts` (daily cron `/api/cron/automations` + Run now). Drafts go to the **Outbox**
  (`email_drafts`); the app never sends: you open each in Gmail, send it, then Mark sent (logs the email, schedules the next step).
- **Enrich** (`/enrich`, `src/lib/enrich.ts`, adapter `src/integrations/enrich/`): runnable columns (website, email pattern,
  fleet estimate, research, first line). Mock unless HUNTER_API_KEY / ANTHROPIC_API_KEY; mock values are labelled.
  First line feeds `{first_line}` in emails.
- **Permit signal**: a city grading/excavation permit matched to a contractor.

- **Prospect category** (`accounts.category`, e.g. Warehouses) and **medium of contact**
  (`accounts.outreachMedium`: cold email, cold call, gift basket). Both lists live in
  `src/lib/outreach.ts`; add values there, not in the database.

- **Temperature** (`accounts.temperature`: hot / warm / cold) and **qualified** (`accounts.qualified`)
  are your own calls, set on cards, company pages, + New lead or import. **Comments** are activities
  with `kind = "note"`, `integration = "comment"`; the latest shows on the card.
- **Stage moves** happen by drag-and-drop or "Move to" on the board, only between Sourced, Contacted,
  Site visit and Closed (`canMoveTo` in `src/lib/pipeline.ts`). A deal with no real touch (anything but
  `system` activities) for 14 days is flagged quiet. Cards show machines (fleet size or machines logged).
- **Outreach** is an activity with `kind` call / email / gift_basket / walk_up (Walk-in), a `contactId` and an `outcome`
  (`src/lib/calls.ts`). Per person it rolls up to not contacted / reached out / talked.
  Hearing back for the first time moves an account from Sourced to Contacted.

- **Three pipelines** (`accounts.pipeline`): **Demos pipeline** (`demo`, the board at `/`), **Machine rental pipeline**
  (`rental`, `/rentals`, Actor Fleet; `rentalStage`: inquiry → quoted → booked → on_rent → returned) and **Sales
  pipeline** (`sales`, `/sales`, selling units; `salesStage`: prospect → qualified → proposal → negotiation → won / lost).
  Stage lists and helpers (`pipelineStageOf`, `stageLabelOf`) live in `src/lib/rentals.ts`. Switch a company
  between pipelines from its page.
- **Company type** (GC / subcontractor / warehouse …) and **size** (employee band) live in `src/lib/outreach.ts`.
- **Qualification checklists** (`accounts.qualification`, questions in `src/lib/qualification.ts`): **Lead
  qualification** (6 questions, "fit n/6" on cards) and **Site qualification** (operator data, open to install,
  open to purchase), yes/no on the company page. Neither ticks Qualified by itself.
- **Machines** are added on the company page (+ Add machine: kind, year, make, model, hours, how many).
- A company past the first stage never reads "Not contacted yet" (`contactedLine` in `src/lib/calls.ts`).
  Sample rows get made-up outreach dates on deploy (`src/integrations/samples`); real leads never do.

- **Analytics** (`/analytics`, logic in `src/lib/analytics.ts`): current counts are real; trend charts with no
  history yet show **mock** history (labelled "Mock"), rescaled to end on today's real number.

Pipeline stages (Demos pipeline), in order: `sourced → contacted → site_visit → closed → installed → live`.
- `live` is **derived**, never set by hand: an account is live when at least one
  deployment has a heartbeat in the last 48 h (`src/lib/pipeline.ts`).
- A deployment with no heartbeat for 48 h+ is **quiet** and must be flagged.

## Stack

- Next.js 16 App Router (Cache Components on), TypeScript, Tailwind v4.
- Drizzle ORM. `DATABASE_URL` set → Postgres (Supabase). Unset → local PGlite in `.data/`.
- Vitest for unit tests.

## Commands

- `npm run dev` — local app
- `npm run db:generate` — create a migration after editing `src/db/schema.ts`
- `npm run db:migrate` — apply migrations
- `npm run db:seed` — load sample data (clearly labelled sample)
- `npm run import:leads -- path/to/leads.csv` — import the real lead list (optional columns How reached / Outcome / Next step log the visit or call; one row per person, same company repeated is fine) (hosted app: the **Import leads** page, .csv or .xlsx; template at `public/lead-template.csv`)
- `npm run sync:permits` — permit signals (`PERMITS_MODE=mock` replays recorded real data offline)
- `npm run import:cslb -- list.xlsx [--as-leads]` — CSLB list by classification + county
- `npm run import:vcf -- contacts.vcf [--dry-run]` — business contacts from a phone export
- `npm test` / `npm run build` / `npm run lint`

## Rules

- Every schema change gets a migration (`db:generate`) — never edit the DB by hand.
- Business logic lives in `src/lib/` as pure functions with tests next to them.
- Pages that read the DB are Server Components; uncached reads call `await connection()`
  and sit inside `<Suspense>` (Cache Components).
- Every integration lives behind an adapter in `src/integrations/<name>/` with a `mock`
  and a `live` implementation, chosen by env var. Mocked data is labelled in the UI.
- Phone imports bring in **business contacts only** (company set, or matches a CRM contact).
- Public-record adapters store **businesses only**. Never persist homeowner, owner or agent names.
- Scoring changes must keep `src/lib/permit-score.test.ts` green; it encodes real permits a person judged.
- **Never contact real prospects from this app.** Outbound email/SMS goes only to the
  sandbox addresses in `.env` (`SANDBOX_EMAIL`, `SANDBOX_PHONE`).
- The app holds people's contact details. `APP_PASSWORD` (see `src/proxy.ts`) is optional by the owner's
  choice: without it the CRM is open to anyone with the URL (pages are still marked noindex), and the
  Actor-branded `/lp/enr` landing page and its form are switched off (`landingPageEnabled`). With it,
  sign-in is the `/login` page (session cookie holds a hash of the password, 30 days; `src/lib/session.ts`);
  HTTP Basic auth still works for scripts.
- No secrets in code or commits; use `.env.local` (git-ignored) and `.env.example`.
- Visual direction: grey theme (softer than black, by the owner's choice) — ground `#2B2D31`, cards `#35373C`,
  sidebar `#25272A`, ink `#ECEDEF`, muted `#B3B7BD`, lines `#46494F` (tokens in `src/app/globals.css`; use `bg-card`, never
  `bg-white`), Inter headings (medium, tight tracking), JetBrains Mono numbers, 4px corners, blue `#2563EB`
  buttons and selected filters; colour only on data: live green `#5FD39A`, quiet red `#FF8A80`, amber for
  charts and pending/mock tags. No Actor logo (prototype, "not an official Actor product").
