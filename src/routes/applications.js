// Matches are review-first: this route lists them and records that the
// candidate went and applied on the job's own site. No auto-submit - see
// the note in services/greenhouse.js for why.
const express = require('express');
const db = require('../../db');

const router = express.Router();

const listMatchesForUser = db.prepare(`
  SELECT matches.id AS match_id, matches.score, matches.status AS match_status, matches.created_at,
         jobs.title, jobs.company, jobs.location, jobs.apply_url, jobs.source,
         loops.title AS loop_title
  FROM matches
  JOIN loops ON loops.id = matches.loop_id
  JOIN jobs ON jobs.id = matches.job_id
  WHERE loops.user_id = ?
  ORDER BY matches.created_at DESC
`);

const getMatchForUser = db.prepare(`
  SELECT matches.* FROM matches
  JOIN loops ON loops.id = matches.loop_id
  WHERE matches.id = ? AND loops.user_id = ?
`);

const markMatchStatus = db.prepare("UPDATE matches SET status = ? WHERE id = ?");
const insertApplication = db.prepare(`
  INSERT INTO applications (match_id, user_id, status, method, note)
  VALUES (?, ?, ?, 'manual', ?)
`);
const listApplicationsForUser = db.prepare(`
  SELECT applications.*, jobs.title, jobs.company
  FROM applications
  JOIN matches ON matches.id = applications.match_id
  JOIN jobs ON jobs.id = matches.job_id
  WHERE applications.user_id = ?
  ORDER BY applications.applied_at DESC
`);

router.get('/matches', (req, res) => {
  res.json(listMatchesForUser.all(req.session.userId));
});

// Candidate confirms they applied on the job's own site (review-first: we
// never submit on their behalf without a real ATS credential).
router.post('/matches/:id/applied', (req, res) => {
  const match = getMatchForUser.get(req.params.id, req.session.userId);
  if (!match) return res.status(404).json({ error: 'Match not found.' });

  markMatchStatus.run('applied', match.id);
  insertApplication.run(match.id, req.session.userId, 'submitted', req.body?.note || '');
  res.json({ ok: true });
});

router.post('/matches/:id/dismiss', (req, res) => {
  const match = getMatchForUser.get(req.params.id, req.session.userId);
  if (!match) return res.status(404).json({ error: 'Match not found.' });

  markMatchStatus.run('dismissed', match.id);
  res.json({ ok: true });
});

router.get('/', (req, res) => {
  res.json(listApplicationsForUser.all(req.session.userId));
});

module.exports = router;
