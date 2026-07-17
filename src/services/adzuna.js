// Pulls jobs from the Adzuna search API (https://developer.adzuna.com/docs/search).
// Adzuna is an aggregator with no submission endpoint - matches from this
// source are always "manual apply" via the posting's own apply_url.
const db = require('../../db');

const upsertJob = db.prepare(`
  INSERT INTO jobs (source, source_job_id, title, company, location, description, remote, apply_url)
  VALUES ('adzuna', ?, ?, ?, ?, ?, ?, ?)
  ON CONFLICT(source, source_job_id) DO UPDATE SET
    title = excluded.title, company = excluded.company, location = excluded.location,
    description = excluded.description, apply_url = excluded.apply_url
`);

function isConfigured() {
  return !!(process.env.ADZUNA_APP_ID && process.env.ADZUNA_APP_KEY);
}

// loop: { keywords: string[], locations: string[] }
// Returns the jobs it stored/updated (as row objects), for the caller to score.
async function fetchJobsForLoop(loop) {
  if (!isConfigured()) return [];

  const country = process.env.ADZUNA_COUNTRY || 'us';
  const what = loop.keywords.join(' ');
  const where = loop.locations[0] || '';

  const url = new URL(`https://api.adzuna.com/v1/api/jobs/${country}/search/1`);
  url.searchParams.set('app_id', process.env.ADZUNA_APP_ID);
  url.searchParams.set('app_key', process.env.ADZUNA_APP_KEY);
  url.searchParams.set('results_per_page', '20');
  url.searchParams.set('content-type', 'application/json');
  if (what) url.searchParams.set('what', what);
  if (where) url.searchParams.set('where', where);

  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Adzuna API returned ${response.status}`);
  }
  const { results = [] } = await response.json();

  const stored = [];
  for (const r of results) {
    upsertJob.run(
      String(r.id),
      r.title || 'Untitled role',
      r.company?.display_name || '',
      r.location?.display_name || '',
      r.description || '',
      /remote/i.test(r.location?.display_name || '') ? 1 : 0,
      r.redirect_url
    );
    stored.push(db.prepare('SELECT * FROM jobs WHERE source = ? AND source_job_id = ?').get('adzuna', String(r.id)));
  }
  return stored;
}

module.exports = { fetchJobsForLoop, isConfigured };
