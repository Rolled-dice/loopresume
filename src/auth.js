// Signup/login/logout + a guard middleware. Sessions via express-session
// (in-memory store is fine for a single-process MVP - swap to a session
// store only if this ever runs multi-process).
const bcrypt = require('bcryptjs');
const db = require('../db');

const insertUser = db.prepare(
  'INSERT INTO users (email, password_hash) VALUES (?, ?)'
);
const findUserByEmail = db.prepare('SELECT * FROM users WHERE email = ?');
const insertCandidate = db.prepare(
  'INSERT INTO candidates (user_id) VALUES (?)'
);

function signup(req, res) {
  const { email, password } = req.body || {};
  if (!email || !password || password.length < 8) {
    return res.status(400).json({ error: 'Email and password (min 8 chars) are required.' });
  }
  if (findUserByEmail.get(email)) {
    return res.status(409).json({ error: 'An account with this email already exists.' });
  }

  const passwordHash = bcrypt.hashSync(password, 10);
  const { lastInsertRowid: userId } = insertUser.run(email, passwordHash);
  insertCandidate.run(userId);

  req.session.userId = userId;
  res.status(201).json({ id: userId, email });
}

function login(req, res) {
  const { email, password } = req.body || {};
  const user = email && findUserByEmail.get(email);
  if (!user || !bcrypt.compareSync(password || '', user.password_hash)) {
    return res.status(401).json({ error: 'Incorrect email or password.' });
  }

  req.session.userId = user.id;
  res.json({ id: user.id, email: user.email });
}

function logout(req, res) {
  req.session.destroy(() => res.json({ ok: true }));
}

function requireAuth(req, res, next) {
  if (!req.session.userId) {
    return res.status(401).json({ error: 'Sign in required.' });
  }
  next();
}

module.exports = { signup, login, logout, requireAuth };
