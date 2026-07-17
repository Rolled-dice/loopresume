// Pulls published jobs from specific companies' Greenhouse boards
// (https://developer.greenhouse.io/job-board.html - GET endpoints are public,
// no auth needed). Board tokens come from GREENHOUSE_BOARD_TOKENS.
//
// Note on submission: Greenhouse's application POST endpoint requires Basic
// Auth with the *employer's own* Job Board API key. We don't hold that key
// for arbitrary companies, so there is no real auto-submit path here - this
// is a read-only source. Applying means opening the job's own apply URL,
// same as Adzuna.
const db = require('../../db');

const upsertJob = db.prepare(`
  INSERT INTO jobs (source, source_job_id, title, company, location, description, remote, apply_url, greenhouse_board)
  VALUES ('greenhouse', ?, ?, ?, ?, ?, ?, ?, ?)
  ON CONFLICT(source, source_job_id) DO UPDATE SET
    title = excluded.title, location = excluded.location,
    description = excluded.description, apply_url = excluded.apply_url
`);

function configuredBoards() {
  return (process.env.GREENHOUSE_BOARD_TOKENS || '')
    .split(',')
    .map((t) => t.trim())
    .filter(Boolean);
}

async function fetchBoardJobs(boardToken) {
  const url = `https://boards-api.greenhouse.io/v1/boards/${boardToken}/jobs?content=true`;
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Greenhouse board "${boardToken}" returned ${response.status}`);
  }
  const { jobs = [] } = await response.json();
  return jobs;
}

function matchesLoopKeywords(job, loop) {
  if (!loop.keywords.length) return true;
  const haystack = job.title.toLowerCase();
  return loop.keywords.some((kw) => haystack.includes(kw.toLowerCase()));
}

// loop: { keywords: string[], locations: string[] }
async function fetchJobsForLoop(loop) {
  const boards = configuredBoards();
  if (!boards.length) return [];

  const stored = [];
  for (const boardToken of boards) {
    let jobs;
    try {
      jobs = await fetchBoardJobs(boardToken);
    } catch {
      continue; // one bad board token shouldn't break the whole poll
    }

    for (const job of jobs) {
      if (!matchesLoopKeywords(job, loop)) continue;

      upsertJob.run(
        String(job.id),
        job.title,
        boardToken,
        job.location?.name || '',
        (job.content || '').replace(/<[^>]+>/g, ' ').slice(0, 5000),
        /remote/i.test(job.location?.name || '') ? 1 : 0,
        job.absolute_url,
        boardToken
      );
      stored.push(db.prepare('SELECT * FROM jobs WHERE source = ? AND source_job_id = ?').get('greenhouse', String(job.id)));
    }
  }
  return stored;
}

module.exports = { fetchJobsForLoop, configuredBoards };
