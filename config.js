// ── Turso credentials ──────────────────────────────────────
// For LOCAL development only — paste your values here.
// In production (Vercel), these are ignored; /api/query proxy
// reads from Vercel environment variables instead.
const TURSO_URL   = '';
const TURSO_TOKEN = '';

// Export for use in other files
if (typeof module !== 'undefined') {
  module.exports = { TURSO_URL, TURSO_TOKEN };
}
