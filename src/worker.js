// Interval poller: for each active loop, pull jobs from both sources, score
// them against the loop owner's candidate profile, and store matches above
// threshold. No queue library - a single setInterval is the honest amount
// of infrastructure for one process polling two APIs a few times an hour.
const db = require('../db');
const adzuna = require('./services/adzuna');
const greenhouse = require('./services/greenhouse');
const { scoreJob, MATCH_THRESHOLD } = require('./services/matching');

const listActiveLoops = db.prepare('SELECT * FROM loops WHERE active = 1');
const getCandidateByUserId = db.prepare('SELECT * FROM candidates WHERE user_id = ?');
const insertMatch = db.prepare(`
  INSERT INTO matches (loop_id, job_id, score)
  VALUES (?, ?, ?)
  ON CONFLICT(loop_id, job_id) DO UPDATE SET score = excluded.score
`);

function deserializeLoop(row) {
  return {
    ...row,
    keywords: JSON.parse(row.keywords),
    locations: JSON.parse(row.locations),
    remoteOk: !!row.remote_ok,
  };
}

async function runLoop(loopRow) {
  const loop = deserializeLoop(loopRow);
  const candidate = getCandidateByUserId.get(loop.user_id);
  if (!candidate) return;

  const [adzunaJobs, greenhouseJobs] = await Promise.all([
    adzuna.fetchJobsForLoop(loop).catch(() => []),
    greenhouse.fetchJobsForLoop(loop).catch(() => []),
  ]);

  for (const job of [...adzunaJobs, ...greenhouseJobs]) {
    const score = scoreJob(job, candidate, loop);
    if (score >= MATCH_THRESHOLD) {
      insertMatch.run(loop.id, job.id, score);
    }
  }
}

async function pollAllLoops() {
  const loops = listActiveLoops.all();
  for (const loop of loops) {
    await runLoop(loop); // sequential: polite to source APIs, avoids rate limits
  }
}

function startWorker(intervalMs = 30 * 60 * 1000) {
  pollAllLoops().catch((err) => console.error('Initial poll failed:', err.message));
  return setInterval(() => {
    pollAllLoops().catch((err) => console.error('Poll failed:', err.message));
  }, intervalMs);
}

module.exports = { startWorker, pollAllLoops, runLoop };
