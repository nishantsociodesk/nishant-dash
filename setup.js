/* ── Database schema setup ──────────────────────────────────
   Run this once (from the admin panel "Setup DB" button)
   to create all tables in Turso.                             */

async function setupDatabase(db) {
  await db.batch([
    [`CREATE TABLE IF NOT EXISTS accounts (
       id INTEGER PRIMARY KEY AUTOINCREMENT,
       name TEXT NOT NULL,
       account_id TEXT NOT NULL DEFAULT '',
       days INTEGER DEFAULT 90,
       created_at TEXT DEFAULT (datetime('now'))
     )`],

    [`CREATE TABLE IF NOT EXISTS campaigns (
       id INTEGER PRIMARY KEY AUTOINCREMENT,
       account_id INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
       name TEXT NOT NULL,
       is_active INTEGER DEFAULT 1,
       delivery TEXT DEFAULT 'Active',
       results INTEGER DEFAULT 0,
       results_type TEXT DEFAULT 'Website purchases',
       cost_per_result REAL DEFAULT 0,
       budget REAL DEFAULT 0,
       budget_type TEXT DEFAULT 'Daily',
       amount_spent REAL DEFAULT 0,
       impressions INTEGER DEFAULT 0,
       reach INTEGER DEFAULT 0,
       ends TEXT DEFAULT 'Ongoing',
       created_at TEXT DEFAULT (datetime('now'))
     )`],

    [`CREATE TABLE IF NOT EXISTS adsets (
       id INTEGER PRIMARY KEY AUTOINCREMENT,
       campaign_id INTEGER NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
       name TEXT NOT NULL,
       is_active INTEGER DEFAULT 1,
       delivery TEXT DEFAULT 'Active',
       results INTEGER DEFAULT 0,
       results_type TEXT DEFAULT 'Website purchases',
       cost_per_result REAL DEFAULT 0,
       budget TEXT DEFAULT 'Using campaign...',
       amount_spent REAL DEFAULT 0,
       impressions INTEGER DEFAULT 0,
       reach INTEGER DEFAULT 0,
       bid_strategy TEXT DEFAULT 'Highest volume',
       schedule_start TEXT DEFAULT '',
       schedule_end TEXT DEFAULT 'Ongoing',
       created_at TEXT DEFAULT (datetime('now'))
     )`],

    [`CREATE TABLE IF NOT EXISTS ads (
       id INTEGER PRIMARY KEY AUTOINCREMENT,
       adset_id INTEGER NOT NULL REFERENCES adsets(id) ON DELETE CASCADE,
       name TEXT NOT NULL,
       is_active INTEGER DEFAULT 1,
       delivery TEXT DEFAULT 'Active',
       results INTEGER DEFAULT 0,
       results_type TEXT DEFAULT 'Website purchases',
       cost_per_result REAL DEFAULT 0,
       amount_spent REAL DEFAULT 0,
       impressions INTEGER DEFAULT 0,
       reach INTEGER DEFAULT 0,
       quality_ranking TEXT DEFAULT 'Average',
       engagement_ranking TEXT DEFAULT 'Average',
       conversion_ranking TEXT DEFAULT 'Average',
       thumb TEXT DEFAULT '',
       created_at TEXT DEFAULT (datetime('now'))
     )`]
  ]);
  return true;
}
