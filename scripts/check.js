// The one runnable check Ponytail requires: no framework, just asserts.
// Verifies the schema exists, the matching heuristic scores sanely, and
// the server boots and responds - the smallest thing that fails if any
// of these break.
const assert = require('node:assert');
const http = require('node:http');

// 1. DB boots and has the expected tables
const db = require('../db');
const tables = db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all().map((r) => r.name);
for (const t of ['users', 'candidates', 'loops', 'jobs', 'matches', 'applications']) {
  assert(tables.includes(t), `missing table: ${t}`);
}

// 2. Matching heuristic behaves sanely
const { scoreJob, MATCH_THRESHOLD } = require('../src/services/matching');
const candidate = { skills: JSON.stringify(['react', 'typescript']) };
const loop = { keywords: ['frontend engineer'], locations: ['Berlin'], remoteOk: true };
const strongJob = { title: 'Frontend Engineer', description: 'react typescript role', location: 'Berlin', remote: 0 };
const weakJob = { title: 'Warehouse Associate', description: 'forklift', location: 'Madrid', remote: 0 };

assert(scoreJob(strongJob, candidate, loop) >= MATCH_THRESHOLD, 'strong match should clear threshold');
assert(scoreJob(weakJob, candidate, loop) < MATCH_THRESHOLD, 'irrelevant job should not clear threshold');

// 3. Server boots and responds
const app = require('../src/server');
const server = app.listen(0, () => {
  const { port } = server.address();
  http.get(`http://localhost:${port}/api/auth/me`, (res) => {
    assert.strictEqual(res.statusCode, 200, 'GET /api/auth/me should respond 200');
    server.close();
    console.log('check.js: all checks passed');
  }).on('error', (err) => {
    server.close();
    throw err;
  });
});
