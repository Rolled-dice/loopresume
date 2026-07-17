const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const db = require('../../db');
const { parseCV } = require('../services/cvParser');

const router = express.Router();

const uploadDir = path.join(__dirname, '..', '..', 'uploads');
fs.mkdirSync(uploadDir, { recursive: true });

const upload = multer({
  dest: uploadDir,
  limits: { fileSize: 5 * 1024 * 1024 }, // 5MB
  fileFilter(req, file, cb) {
    const ok = ['application/pdf', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'text/plain']
      .includes(file.mimetype);
    cb(ok ? null : new Error('Only PDF, DOCX, or plain text CVs are accepted.'), ok);
  },
});

const getCandidate = db.prepare('SELECT * FROM candidates WHERE user_id = ?');
const updateProfile = db.prepare(`
  UPDATE candidates SET name = ?, location = ?, updated_at = datetime('now')
  WHERE user_id = ?
`);
const updateCV = db.prepare(`
  UPDATE candidates
  SET cv_filename = ?, cv_text = ?, skills = ?, experience_years = ?, updated_at = datetime('now')
  WHERE user_id = ?
`);

router.get('/me', (req, res) => {
  const candidate = getCandidate.get(req.session.userId);
  res.json({ ...candidate, skills: JSON.parse(candidate.skills) });
});

router.put('/me', (req, res) => {
  const { name = '', location = '' } = req.body || {};
  updateProfile.run(name, location, req.session.userId);
  res.json(getCandidate.get(req.session.userId));
});

router.post('/me/cv', upload.single('cv'), async (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: 'Attach a CV file under the "cv" field.' });
  }
  try {
    const parsed = await parseCV(req.file.path, req.file.mimetype);
    updateCV.run(
      req.file.originalname,
      parsed.text.slice(0, 20000), // cap stored text, resumes aren't novels
      JSON.stringify(parsed.skills),
      parsed.experienceYears,
      req.session.userId
    );
    res.json({
      filename: req.file.originalname,
      skills: parsed.skills,
      experienceYears: parsed.experienceYears,
    });
  } catch (err) {
    res.status(422).json({ error: `Could not read that CV: ${err.message}` });
  } finally {
    fs.unlink(req.file.path, () => {}); // extracted text is stored in DB; drop the temp upload
  }
});

module.exports = router;
