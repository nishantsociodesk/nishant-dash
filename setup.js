/* ── Database schema setup ──────────────────────────────────
   Run this once (from the admin panel "Setup DB" button)
   to create all tables in Turso.                             */

async function setupDatabase(db) {
  await db.batch([
    // ── Meta Ads tables ──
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
     )`],

    // ── Shopify Stores table ──
    [`CREATE TABLE IF NOT EXISTS shopify_stores (
       id INTEGER PRIMARY KEY AUTOINCREMENT,
       name TEXT NOT NULL,
       tagline TEXT DEFAULT '',
       period TEXT DEFAULT 'Last 60 days',
       product_price REAL DEFAULT 499,
       currency_symbol TEXT DEFAULT '₹',
       total_orders INTEGER DEFAULT 0,
       sessions TEXT DEFAULT '0',
       total_sales TEXT DEFAULT '₹ 0',
       total_sales_raw REAL DEFAULT 0,
       conversion_rate TEXT DEFAULT '0%',
       growth_sessions TEXT DEFAULT '+0%',
       growth_sales TEXT DEFAULT '+0%',
       growth_orders TEXT DEFAULT '+0%',
       growth_conversion TEXT DEFAULT '+0%',
       pending_orders INTEGER DEFAULT 0,
       today_orders INTEGER DEFAULT 0,
       today_items INTEGER DEFAULT 0,
       today_fulfilled INTEGER DEFAULT 0,
       today_delivered INTEGER DEFAULT 0,
       avatar_bg TEXT DEFAULT 'bg-[#e5a000]',
       avatar_text TEXT DEFAULT '01',
       color TEXT DEFAULT '#e5a000',
       channel_name TEXT DEFAULT 'Online Store',
       customer_pool TEXT DEFAULT '[]',
       created_at TEXT DEFAULT (datetime('now'))
     )`],

    // ── Shopify Abandoned Checkouts ──
    [`CREATE TABLE IF NOT EXISTS shopify_checkouts (
       id INTEGER PRIMARY KEY AUTOINCREMENT,
       store_id INTEGER NOT NULL REFERENCES shopify_stores(id) ON DELETE CASCADE,
       checkout_id TEXT DEFAULT '',
       created_label TEXT DEFAULT '',
       customer TEXT DEFAULT '',
       region TEXT DEFAULT 'India',
       status TEXT DEFAULT 'Not recovered',
       total TEXT DEFAULT '₹ 0',
       created_at TEXT DEFAULT (datetime('now'))
     )`],

    // ── Shopify Orders ──
    [`CREATE TABLE IF NOT EXISTS shopify_orders (
       id INTEGER PRIMARY KEY AUTOINCREMENT,
       store_id INTEGER NOT NULL REFERENCES shopify_stores(id) ON DELETE CASCADE,
       order_code TEXT NOT NULL,
       date_label TEXT DEFAULT '',
       customer TEXT DEFAULT '',
       channel TEXT DEFAULT 'Online Store',
       total TEXT DEFAULT '₹ 0.00',
       payment_status TEXT DEFAULT 'Payment pending',
       fulfillment_status TEXT DEFAULT 'Unfulfilled',
       items TEXT DEFAULT '1 item',
       delivery_status TEXT DEFAULT '',
       delivery_method TEXT DEFAULT 'Free shipping',
       tags TEXT DEFAULT 'releasit_cod_form',
       is_voided INTEGER DEFAULT 0,
       created_at TEXT DEFAULT (datetime('now'))
     )`],

    // ── Shopify Store Date Range Overrides ──
    [`CREATE TABLE IF NOT EXISTS shopify_store_date_ranges (
       id INTEGER PRIMARY KEY AUTOINCREMENT,
       store_id INTEGER NOT NULL REFERENCES shopify_stores(id) ON DELETE CASCADE,
       range_key TEXT NOT NULL,
       range_label TEXT NOT NULL,
       start_date TEXT DEFAULT '',
       end_date TEXT DEFAULT '',
       days_count INTEGER DEFAULT 30,
       orders_count INTEGER NOT NULL DEFAULT 0,
       sessions_count TEXT DEFAULT '',
       total_sales TEXT DEFAULT '',
       conversion_rate TEXT DEFAULT '',
       created_at TEXT DEFAULT (datetime('now'))
     )`],

    // ── Sharkship Stores table ──
    [`CREATE TABLE IF NOT EXISTS sharkship_stores (
       id INTEGER PRIMARY KEY AUTOINCREMENT,
       name TEXT NOT NULL,
       short_name TEXT DEFAULT '',
       avatar TEXT DEFAULT '01',
       avatar_bg TEXT DEFAULT 'bg-[#e5a000]',
       product_price REAL DEFAULT 499,
       created_at TEXT DEFAULT (datetime('now'))
     )`],

    // ── Sharkship Period Data ──
    [`CREATE TABLE IF NOT EXISTS sharkship_periods (
       id INTEGER PRIMARY KEY AUTOINCREMENT,
       store_id INTEGER NOT NULL REFERENCES sharkship_stores(id) ON DELETE CASCADE,
       period_key TEXT NOT NULL DEFAULT 'today',
       label TEXT DEFAULT 'Today',
       date_range TEXT DEFAULT '',
       total_orders INTEGER DEFAULT 0,
       revenue TEXT DEFAULT '₹ 0',
       growth_revenue TEXT DEFAULT '+0%',
       avg_shipping TEXT DEFAULT '₹ 0',
       min_shipping TEXT DEFAULT 'Min: ₹0',
       delivery_count INTEGER DEFAULT 0,
       growth_delivery TEXT DEFAULT '0%',
       ship_to_process INTEGER DEFAULT 0,
       ship_ready INTEGER DEFAULT 0,
       ship_in_transit INTEGER DEFAULT 0,
       ship_out_for_delivery INTEGER DEFAULT 0,
       ship_delivered INTEGER DEFAULT 0,
       ship_rto INTEGER DEFAULT 0,
       ndr_order INTEGER DEFAULT 0,
       ndr_reattempted INTEGER DEFAULT 0,
       ndr_delivered INTEGER DEFAULT 0,
       ndr_returned INTEGER DEFAULT 0,
       courier_total INTEGER DEFAULT 0,
       courier_delivered INTEGER DEFAULT 0,
       courier_returned INTEGER DEFAULT 0,
       courier_delivery_percent TEXT DEFAULT '0%',
       courier_in_transit INTEGER DEFAULT 0,
       created_at TEXT DEFAULT (datetime('now'))
     )`],

    // ── Dropdash Shipments ──
    [`CREATE TABLE IF NOT EXISTS dropdash_shipments (
       id INTEGER PRIMARY KEY AUTOINCREMENT,
       order_id TEXT NOT NULL,
       sub_order_id TEXT DEFAULT '',
       shopify_order_id TEXT DEFAULT '',
       awb_no TEXT DEFAULT '',
       order_date TEXT DEFAULT '',
       confirm_date TEXT DEFAULT '',
       awb_date TEXT DEFAULT '',
       pickup_date TEXT DEFAULT '',
       price TEXT DEFAULT '₹ 999.00',
       payment TEXT DEFAULT 'COD',
       customer_name TEXT DEFAULT '',
       phone TEXT DEFAULT '',
       store_name TEXT DEFAULT '',
       status TEXT DEFAULT 'Delivered',
       created_at TEXT DEFAULT (datetime('now'))
     )`],

    // ── Dropdash Analytics ──
    [`CREATE TABLE IF NOT EXISTS dropdash_analytics (
       id INTEGER PRIMARY KEY AUTOINCREMENT,
       store_name TEXT NOT NULL,
       synced_orders INTEGER DEFAULT 0,
       margin REAL DEFAULT 0,
       delivered_pct REAL DEFAULT 0,
       rto_pct REAL DEFAULT 0,
       ndr_pct REAL DEFAULT 0,
       created_at TEXT DEFAULT (datetime('now'))
     )`]
  ]);
  return true;
}
