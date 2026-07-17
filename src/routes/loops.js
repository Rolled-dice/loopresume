const express = require('express');
const db = require('../../db');

const router = express.Router();

const listLoops = db.prepare('SELECT * FROM loops WHERE user_id = ? ORDER BY created_at DESC');
const getLoop = db.prepare('SELECT * FROM loops WHERE id = ? AND user_id = ?');
const insertLoop = db.prepare(`
  INSERT INTO loops (user_id, title, keywords, locations, remote_ok, active)
  VALUES (?, ?, ?, ?, ?, ?)
`);
const updateLoop = db.prepare(`
  UPDATE loops SET title = ?, keywords = ?, locations = ?, remote_ok = ?, active = ?
  WHERE id = ? AND user_id = ?
`);
const deleteLoop = db.prepare('DELETE FROM loops WHERE id = ? AND user_id = ?');

function serialize(loop) {
  return { ...loop, keywords: JSON.parse(loop.keywords), locations: JSON.parse(loop.locations) };
}

router.get('/', (req, res) => {
  res.json(listLoops.all(req.session.userId).map(serialize));
});

router.post('/', (req, res) => {
  const { title, keywords = [], locations = [], remoteOk = true } = req.body || {};
  if (!title) return res.status(400).json({ error: 'A loop needs a title, e.g. the job title you want.' });

  const { lastInsertRowid } = insertLoop.run(
    req.session.userId,
    title,
    JSON.stringify(keywords),
    JSON.stringify(locations),
    remoteOk ? 1 : 0,
    1
  );
  res.status(201).json(serialize(getLoop.get(lastInsertRowid, req.session.userId)));
});

router.put('/:id', (req, res) => {
  const existing = getLoop.get(req.params.id, req.session.userId);
  if (!existing) return res.status(404).json({ error: 'Loop not found.' });

  const {
    title = existing.title,
    keywords = JSON.parse(existing.keywords),
    locations = JSON.parse(existing.locations),
    remoteOk = !!existing.remote_ok,
    active = !!existing.active,
  } = req.body || {};

  updateLoop.run(
    title,
    JSON.stringify(keywords),
    JSON.stringify(locations),
    remoteOk ? 1 : 0,
    active ? 1 : 0,
    req.params.id,
    req.session.userId
  );
  res.json(serialize(getLoop.get(req.params.id, req.session.userId)));
});

router.delete('/:id', (req, res) => {
  deleteLoop.run(req.params.id, req.session.userId);
  res.json({ ok: true });
});

module.exports = router;
