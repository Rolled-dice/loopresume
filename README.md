# LoopCV (MVP)

A working job-search automation app: create a candidate profile, define
"loops" (saved searches), and it periodically pulls matching jobs from real
sources, scores them against your profile, and lets you review and track
applications.

This is an honest MVP, not a clone of the commercial LoopCV product. Two
scope decisions shape everything here and are worth understanding before
you extend it:

- **Job sources are real APIs only** (Adzuna, Greenhouse public boards).
  No LinkedIn/Indeed scraping - that violates their terms and risks the
  user's account.
- **Applying is review-first, always.** Greenhouse's application-submission
  endpoint requires the *employer's own* API key, which we don't hold for
  arbitrary companies. So there is no auto-submit: a match gives you the
  real posting URL, you apply there, and you mark it "applied" here to
  track it. See the comment in `src/services/greenhouse.js` for the detail.

## Architecture

One Node process, no queue service, no ORM - small enough that the extra
infrastructure isn't earned yet.

```
loopcv/
  db.js                     SQLite schema (Node's built-in node:sqlite)
  src/
    server.js               Express app, sessions, route mounting
    auth.js                 signup/login/logout, bcrypt, session guard
    worker.js               interval poller: loops -> sources -> matches
    routes/
      candidates.js         profile CRUD, CV upload + parse
      loops.js              saved-search CRUD
      applications.js       match review, apply-tracking, application history
    services/
      adzuna.js              Adzuna job search API client
      greenhouse.js           Greenhouse public job-board API client
      matching.js             keyword/skill/location scoring
      cvParser.js              PDF/DOCX text + skill extraction
  public/                    plain HTML/CSS/vanilla JS frontend
  scripts/check.js           one runnable sanity check (schema, scoring, boot)
```

### Data flow

```
Loop (title, keywords, locations)
        |
        v
worker.js polls every 30 min
        |
   +----+----+
   |         |
adzuna.js  greenhouse.js   (both read-only; store into `jobs` table)
   |         |
   +----+----+
        v
matching.js scores each job against the candidate profile
        v
matches >= threshold stored in `matches` table
        v
UI lists matches -> user clicks through to the real posting -> applies there
        v
user marks "applied" -> recorded in `applications` table
```

## Running locally

Requires **Node 22.5+** (uses the built-in `node:sqlite` module - no native
compile step, no Visual Studio Build Tools needed).

```
npm install
cp .env.example .env      # fill in ADZUNA_* and/or GREENHOUSE_BOARD_TOKENS
npm start
```

Then open `http://localhost:3000`.

Both job sources are optional and independently configurable:
- Without `ADZUNA_APP_ID`/`ADZUNA_APP_KEY` set, Adzuna is skipped.
- Without `GREENHOUSE_BOARD_TOKENS` set, Greenhouse is skipped.
- If neither is set, loops simply produce no matches - the app still runs.

Get free Adzuna credentials at https://developer.adzuna.com/.
Find a Greenhouse board token from a company's careers URL:
`boards.greenhouse.io/{token}`.

## Verifying it works

```
npm run check
```

Runs `scripts/check.js`: confirms the DB schema exists, the matching
heuristic scores a clear match above threshold and an irrelevant job below
it, and the server boots and responds. Not a full test suite - the smallest
thing that fails if the core logic breaks.

## What's intentionally simple (and the upgrade path if you outgrow it)

- **SQLite via `node:sqlite`, not Postgres.** Fine for single-instance
  deployment. Move to Postgres if you need concurrent writers across
  multiple processes.
- **`setInterval` polling, not a job queue.** Fine for one process. Move to
  a real queue (BullMQ, etc.) if you need multiple worker processes or
  fairer scheduling under load.
- **Keyword/skill overlap scoring, not ML.** See `matching.js` - marked
  with `ponytail:` comments where the heuristic has a known ceiling.
- **In-memory session store (express-session default).** Fine for one
  process; sessions reset on restart. Move to a persistent session store
  before running multiple instances behind a load balancer.

## Deploying

Any host that runs a persistent Node process with a writable disk works
(the SQLite file lives in `data/` and must persist between deploys):

- **Render**: a Web Service with a persistent disk mounted, `npm install`
  as the build command, `npm start` as the start command.
- **Fly.io**: attach a volume for `data/`, same build/start commands.

Set the environment variables from `.env.example` (especially
`SESSION_SECRET` - generate a real random value, don't reuse the example)
in the host's dashboard/secrets, not committed to the repo. Also set
`NODE_ENV=production` - this switches the session cookie to HTTPS-only and
trusts the platform's TLS-terminating proxy.

Not yet handled for production: rate limiting on auth routes, and a
persistent session store for multi-instance deployments (the default
express-session store is in-memory and fine for one instance only).
