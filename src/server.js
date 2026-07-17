require('dotenv').config();
const path = require('path');
const express = require('express');
const session = require('express-session');

const auth = require('./auth');
const candidatesRouter = require('./routes/candidates');
const loopsRouter = require('./routes/loops');
const applicationsRouter = require('./routes/applications');
const { startWorker } = require('./worker');

const app = express();
const isProduction = process.env.NODE_ENV === 'production';

if (isProduction) {
  app.set('trust proxy', 1); // Render/Fly terminate TLS at a proxy in front of us
}

app.use(express.json());
app.use(
  session({
    secret: process.env.SESSION_SECRET || 'dev-secret-change-me',
    resave: false,
    saveUninitialized: false,
    cookie: {
      maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days
      secure: isProduction, // HTTPS-only cookie once actually deployed
    },
  })
);

app.post('/api/auth/signup', auth.signup);
app.post('/api/auth/login', auth.login);
app.post('/api/auth/logout', auth.logout);
app.get('/api/auth/me', (req, res) => {
  res.json({ authenticated: !!req.session.userId });
});

app.use('/api/candidates', auth.requireAuth, candidatesRouter);
app.use('/api/loops', auth.requireAuth, loopsRouter);
app.use('/api/applications', auth.requireAuth, applicationsRouter);

app.use(express.static(path.join(__dirname, '..', 'public')));

// Fallback errors as JSON, not HTML stack traces
app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ error: 'Something went wrong on our end.' });
});

const PORT = process.env.PORT || 3000;
if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`LoopCV running at http://localhost:${PORT}`);
    startWorker();
  });
}

module.exports = app;
