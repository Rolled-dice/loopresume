// Extracts plain text from an uploaded CV (PDF or DOCX) and derives a rough
// skill list by intersecting the CV text against a known skills vocabulary.
// ponytail: keyword-intersection is a naive heuristic, not NLP; ceiling is
// missing skills phrased differently than the vocabulary. Upgrade path:
// swap KNOWN_SKILLS matching for an embedding-based extractor if precision
// becomes a real problem.
const fs = require('fs');
const path = require('path');
const pdfParse = require('pdf-parse');
const mammoth = require('mammoth');

const KNOWN_SKILLS = [
  'javascript', 'typescript', 'python', 'java', 'go', 'rust', 'c++', 'c#',
  'react', 'vue', 'angular', 'node', 'express', 'django', 'flask', 'rails',
  'sql', 'postgres', 'mysql', 'mongodb', 'sqlite', 'redis',
  'aws', 'gcp', 'azure', 'docker', 'kubernetes', 'terraform',
  'html', 'css', 'graphql', 'rest', 'api', 'git',
  'product management', 'project management', 'figma', 'ux', 'ui',
  'sales', 'marketing', 'seo', 'excel', 'salesforce',
];

async function extractText(filePath, mimetype) {
  const buffer = fs.readFileSync(filePath);
  if (mimetype === 'application/pdf' || filePath.endsWith('.pdf')) {
    const { text } = await pdfParse(buffer);
    return text;
  }
  if (filePath.endsWith('.docx')) {
    const { value } = await mammoth.extractRawText({ buffer });
    return value;
  }
  // Plain text fallback
  return buffer.toString('utf8');
}

function extractSkills(text) {
  const lower = text.toLowerCase();
  return KNOWN_SKILLS.filter((skill) => lower.includes(skill));
}

// Rough years-of-experience guess: look for the highest "N years" mention.
// ponytail: regex heuristic, not a resume-structure parser; ceiling is it
// can misread unrelated numbers. Upgrade path: parse date ranges from
// experience sections if this proves inaccurate in practice.
function extractExperienceYears(text) {
  const matches = [...text.matchAll(/(\d{1,2})\+?\s*years?/gi)];
  const years = matches.map((m) => parseInt(m[1], 10)).filter((n) => n > 0 && n < 50);
  return years.length ? Math.max(...years) : 0;
}

async function parseCV(filePath, mimetype) {
  const text = await extractText(filePath, mimetype);
  return {
    text,
    skills: extractSkills(text),
    experienceYears: extractExperienceYears(text),
  };
}

module.exports = { parseCV };
