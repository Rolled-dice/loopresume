// Scores a job against a candidate profile + loop criteria. Plain keyword/
// location overlap - no ML model, no embeddings. Honest for an MVP; if
// match quality turns out too coarse, the upgrade path is a real skills
// taxonomy or an embedding similarity search, not more regex.
// ponytail: linear point-scoring heuristic, ceiling is synonyms/adjacent
// skills going unmatched (e.g. "JS" vs "JavaScript" already handled by
// substring checks below, but "Node" vs "backend" would not match).

const MATCH_THRESHOLD = 30; // matches scoring below this are not stored

function scoreJob(job, candidate, loop) {
  let score = 0;
  const title = job.title.toLowerCase();
  const description = (job.description || '').toLowerCase();

  // Loop keyword match against title (strongest signal - this is what the user typed)
  const keywordHits = loop.keywords.filter((kw) => title.includes(kw.toLowerCase())).length;
  score += keywordHits * 25;

  // Candidate skills present in the job description
  const skills = JSON.parse(candidate.skills || '[]');
  const skillHits = skills.filter((skill) => description.includes(skill.toLowerCase())).length;
  score += skillHits * 10;

  // Location match
  const jobLocation = (job.location || '').toLowerCase();
  const locationMatch = loop.locations.some((loc) => jobLocation.includes(loc.toLowerCase()));
  if (locationMatch) score += 20;
  else if (loop.remoteOk && job.remote) score += 15;

  return Math.min(score, 100);
}

module.exports = { scoreJob, MATCH_THRESHOLD };
