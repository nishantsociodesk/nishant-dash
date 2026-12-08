// ── Turso credentials ──────────────────────────────────────
// Keep credentials in .env (never commit secrets).
// On Vercel / vercel dev, /api/query reads TURSO_URL and TURSO_TOKEN from .env.
const TURSO_URL   = '';
const TURSO_TOKEN = '';

if (typeof module !== 'undefined') {
  module.exports = { TURSO_URL, TURSO_TOKEN };
}
