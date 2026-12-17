(function () {
  'use strict';

  /* ── State ─────────────────────────────────── */
  let db = null, connected = false;
  let page = 'accounts';
  let data = { accounts: [], campaigns: [], adsets: [], ads: [], shopifyStores: [], shopifyOrders: [], shopifyCheckouts: [], sharkshipStores: [], sharkshipPeriods: [], dropdashShipments: [], dropdashAnalytics: [] };
  let orderStoreFilter = 'all';
  let checkoutStoreFilter = 'all';
  let dropdashStatusFilter = 'all';
  let dropdashStoreFilter = 'all';

  const $ = (s) => document.querySelector(s);
  const inr = (n) => '₹' + Number(n).toLocaleString('en-IN', { maximumFractionDigits: 0 });

  /* ── Toast ─────────────────────────────────── */
  function toast(msg, ok = true) {
    const t = $('#toast');
    t.textContent = msg;
    t.className = `toast show ${ok ? 'toast-ok' : 'toast-err'}`;
    setTimeout(() => t.classList.remove('show'), 3000);
  }

  /* ── Connection ────────────────────────────── */
  const IS_LOCAL = location.hostname === 'localhost' || location.hostname === '127.0.0.1' || location.hostname.endsWith('.local');

  async function connect() {
    db = new TursoDB(TURSO_URL || 'proxy', TURSO_TOKEN || 'proxy');
    try {
      await db.execute("SELECT 1");
      connected = true;
      $('#conn-dot').classList.add('on');
      $('#conn-text').textContent = 'Connected to Turso';
      $('#setup-btn').textContent = 'Re-setup Database';
      await loadAll();
    } catch (e) {
      $('#conn-text').textContent = 'Connection failed';
      toast('Failed to connect: ' + e.message, false);
    }
  }

  window.setupDB = async function () {
    if (!db) { toast('Connect first', false); return; }
    try {
      await setupDatabase(db);
      toast('Database tables created!');
      await loadAll();
    } catch (e) { toast('Setup failed: ' + e.message, false); }
  };

  /* ── Data loading ──────────────────────────── */
  async function loadAll() {
    if (!connected) return;
    try {
      data.accounts = await db.execute("SELECT * FROM accounts ORDER BY id");
      data.campaigns = await db.execute("SELECT c.*, a.name as account_name FROM campaigns c LEFT JOIN accounts a ON c.account_id = a.id ORDER BY c.id");
      data.adsets = await db.execute("SELECT s.*, c.name as campaign_name FROM adsets s LEFT JOIN campaigns c ON s.campaign_id = c.id ORDER BY s.id");
      data.ads = await db.execute("SELECT d.*, s.name as adset_name FROM ads d LEFT JOIN adsets s ON d.adset_id = s.id ORDER BY d.id");
      // Shopify
      try { data.shopifyStores = await db.execute("SELECT * FROM shopify_stores ORDER BY id"); } catch(e) { data.shopifyStores = []; }
      try { data.shopifyOrders = await db.execute("SELECT o.*, s.name as store_name FROM shopify_orders o LEFT JOIN shopify_stores s ON o.store_id = s.id ORDER BY o.id DESC"); } catch(e) { data.shopifyOrders = []; }
      try { data.shopifyCheckouts = await db.execute("SELECT c.*, s.name as store_name FROM shopify_checkouts c LEFT JOIN shopify_stores s ON c.store_id = s.id ORDER BY c.id"); } catch(e) { data.shopifyCheckouts = []; }
      try { data.shopifyDateRanges = await db.execute("SELECT d.*, s.name as store_name FROM shopify_store_date_ranges d LEFT JOIN shopify_stores s ON d.store_id = s.id ORDER BY d.store_id, d.days_count"); } catch(e) { data.shopifyDateRanges = []; }
      // Sharkship
      try { data.sharkshipStores = await db.execute("SELECT * FROM sharkship_stores ORDER BY id"); } catch(e) { data.sharkshipStores = []; }
      try { data.sharkshipPeriods = await db.execute("SELECT p.*, s.name as store_name FROM sharkship_periods p LEFT JOIN sharkship_stores s ON p.store_id = s.id ORDER BY p.id"); } catch(e) { data.sharkshipPeriods = []; }
      // Dropdash
      try { data.dropdashShipments = await db.execute("SELECT * FROM dropdash_shipments ORDER BY id DESC"); } catch(e) { data.dropdashShipments = []; }
      try { data.dropdashAnalytics = await db.execute("SELECT * FROM dropdash_analytics ORDER BY id"); } catch(e) { data.dropdashAnalytics = []; }
      // CJ Clone
      try { data.cjOrders = await db.execute("SELECT * FROM cj_orders ORDER BY id DESC"); } catch(e) { data.cjOrders = []; }
      try { data.cjProfile = await db.execute("SELECT * FROM cj_user_profile LIMIT 1"); } catch(e) { data.cjProfile = []; }
      updateCounts();
      renderPage();
    } catch (e) { toast('Load failed: ' + e.message, false); }
  }

  function updateCounts() {
    $('#count-accounts').textContent = data.accounts.length;
    $('#count-campaigns').textContent = data.campaigns.length;
    $('#count-adsets').textContent = data.adsets.length;
    $('#count-ads').textContent = data.ads.length;
    $('#count-shopify-stores').textContent = data.shopifyStores.length;
    $('#count-shopify-orders').textContent = data.shopifyOrders.length;
    $('#count-shopify-checkouts').textContent = data.shopifyCheckouts.length;
    const drCountEl = $('#count-shopify-date-ranges');
    if (drCountEl) drCountEl.textContent = (data.shopifyDateRanges || []).length;
    $('#count-sharkship-stores').textContent = data.sharkshipStores.length;
    $('#count-sharkship-periods').textContent = data.sharkshipPeriods.length;
    $('#count-dropdash-shipments').textContent = data.dropdashShipments.length;
    $('#count-dropdash-analytics').textContent = data.dropdashAnalytics.length;
    const cjOrdEl = $('#count-cj-orders');
    if (cjOrdEl) cjOrdEl.textContent = (data.cjOrders || []).length;
  }

  /* ── Modal ─────────────────────────────────── */
  function openModal(html) {
    $('#modal').innerHTML = html;
    $('#modal-overlay').classList.add('open');
  }
  function closeModal() { $('#modal-overlay').classList.remove('open'); }
  $('#modal-overlay').addEventListener('click', (e) => { if (e.target === e.currentTarget) closeModal(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeModal(); });

  /* ── Navigation ────────────────────────────── */
  $('#nav').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-page]');
    if (!btn) return;
    page = btn.dataset.page;
    document.querySelectorAll('.nav-item').forEach(b => b.classList.toggle('active', b === btn));
    renderPage();
  });

  /* ── Render pages ──────────────────────────── */
  function renderPage() {
    if (!connected) {
      $('#main-content').innerHTML = `<div class="empty-state"><h2>Welcome to Nishant Dash</h2><p style="margin-top:12px;max-width:400px;margin-inline:auto">Add your Turso credentials (locally in config.js, on Vercel in env vars), then refresh. Click "Setup Database" to create the tables.</p></div>`;
      return;
    }
    const r = {
      accounts: renderAccounts, campaigns: renderCampaigns, adsets: renderAdsets, ads: renderAds,
      shopify_stores: renderShopifyStores, shopify_orders: renderShopifyOrders, shopify_checkouts: renderShopifyCheckouts,
      shopify_date_ranges: renderShopifyDateRanges,
      sharkship_stores: renderSharkshipStores, sharkship_periods: renderSharkshipPeriods,
      dropdash_shipments: renderDropdashShipments, dropdash_analytics: renderDropdashAnalytics,
      cj_orders: renderCjOrders, cj_profile: renderCjProfile
    };
    (r[page] || r.accounts)();
  }

  /* ═══════════════════════════════════════════════
     META ADS — ACCOUNTS
     ═══════════════════════════════════════════════ */
  function renderAccounts() {
    const totalCamp = data.campaigns.length;
    const totalSpent = data.campaigns.reduce((t, c) => t + Number(c.amount_spent || 0), 0);
    const totalResults = data.campaigns.reduce((t, c) => t + Number(c.results || 0), 0);
    const html = `
      <div class="page-header"><h1>Accounts</h1><button class="btn btn-primary" onclick="showAccountForm()">+ Add Account</button></div>
      <div class="stats">
        <div class="stat"><div class="stat-label">Total Accounts</div><div class="stat-value">${data.accounts.length}</div></div>
        <div class="stat"><div class="stat-label">Total Campaigns</div><div class="stat-value">${totalCamp}</div></div>
        <div class="stat"><div class="stat-label">Total Spent</div><div class="stat-value inr">${inr(totalSpent)}</div></div>
        <div class="stat"><div class="stat-label">Total Results</div><div class="stat-value">${totalResults.toLocaleString('en-IN')}</div></div>
      </div>
      <div class="card">
        <table><thead><tr><th>Account Name</th><th>Account ID</th><th>Days</th><th>Campaigns</th><th>Total Spent</th><th>Actions</th></tr></thead>
        <tbody>${data.accounts.length ? data.accounts.map(a => {
          const camps = data.campaigns.filter(c => c.account_id == a.id);
          const spent = camps.reduce((t, c) => t + Number(c.amount_spent || 0), 0);
          return `<tr><td><b>${a.name}</b></td><td style="color:var(--muted)">${a.account_id}</td><td>${a.days}</td><td>${camps.length}</td><td class="inr">${inr(spent)}</td>
            <td><div class="row-actions"><button title="Edit" onclick="showAccountForm(${a.id})">✏️</button><button title="Delete" onclick="deleteAccount(${a.id})">🗑️</button></div></td></tr>`;
        }).join('') : '<tr><td colspan="6"><div class="empty-state">No accounts yet.</div></td></tr>'}</tbody></table>
      </div>`;
    $('#main-content').innerHTML = html;
  }

  window.showAccountForm = function (id) {
    const a = id ? data.accounts.find(x => x.id == id) : null;
    openModal(`<h2>${a ? 'Edit' : 'Add'} Account</h2>
      <div class="form-row"><label>Account Name *</label><input id="f-name" value="${a?.name || ''}" placeholder="e.g. ONE STOP EMPORIUM"></div>
      <div class="form-grid">
        <div class="form-row"><label>Account ID</label><input id="f-aid" value="${a?.account_id || ''}" placeholder="e.g. 2184765093412876"></div>
        <div class="form-row"><label>Reporting Days</label><input id="f-days" type="number" value="${a?.days || 90}" min="1" max="365"></div>
      </div>
      <div class="form-actions"><button class="btn btn-ghost" onclick="closeModal()">Cancel</button><button class="btn btn-primary" onclick="saveAccount(${id || 'null'})">${a ? 'Update' : 'Create'}</button></div>`);
  };

  window.saveAccount = async function (id) {
    const name = $('#f-name').value.trim(), aid = $('#f-aid').value.trim(), days = +$('#f-days').value || 90;
    if (!name) { toast('Account name is required', false); return; }
    try {
      if (id) await db.execute("UPDATE accounts SET name=?, account_id=?, days=? WHERE id=?", [name, aid, days, id]);
      else await db.execute("INSERT INTO accounts (name, account_id, days) VALUES (?, ?, ?)", [name, aid, days]);
      closeModal(); toast(id ? 'Account updated' : 'Account created'); await loadAll();
    } catch (e) { toast('Error: ' + e.message, false); }
  };

  window.deleteAccount = async function (id) {
    if (!confirm('Delete this account and ALL its campaigns, ad sets, and ads?')) return;
    try {
      const camps = data.campaigns.filter(c => c.account_id == id);
      for (const c of camps) {
        const sets = data.adsets.filter(s => s.campaign_id == c.id);
        for (const s of sets) await db.execute("DELETE FROM ads WHERE adset_id=?", [s.id]);
        await db.execute("DELETE FROM adsets WHERE campaign_id=?", [c.id]);
      }
      await db.execute("DELETE FROM campaigns WHERE account_id=?", [id]);
      await db.execute("DELETE FROM accounts WHERE id=?", [id]);
      toast('Account deleted'); await loadAll();
    } catch (e) { toast('Error: ' + e.message, false); }
  };

  /* ═══════════════════════════════════════════════
     META ADS — CAMPAIGNS
     ═══════════════════════════════════════════════ */
  function renderCampaigns() {
    const html = `
      <div class="page-header"><h1>Campaigns</h1><button class="btn btn-primary" onclick="showCampaignForm()">+ Add Campaign</button></div>
      <div class="card">
        <table><thead><tr><th>Campaign</th><th>Account</th><th>Status</th><th>Results</th><th>Cost/Result</th><th>Budget</th><th>Spent</th><th>Impressions</th><th>Reach</th><th>Actions</th></tr></thead>
        <tbody>${data.campaigns.length ? data.campaigns.map(c => `<tr>
          <td><b>${c.name}</b></td><td style="color:var(--muted)">${c.account_name || '—'}</td>
          <td><span class="badge ${c.is_active == 1 ? 'badge-active' : 'badge-off'}">${c.is_active == 1 ? 'Active' : 'Off'}</span></td>
          <td>${Number(c.results).toLocaleString('en-IN')}</td><td class="inr">${inr(c.cost_per_result)}</td><td class="inr">${inr(c.budget)}</td>
          <td class="inr">${inr(c.amount_spent)}</td><td>${Number(c.impressions).toLocaleString('en-IN')}</td><td>${Number(c.reach).toLocaleString('en-IN')}</td>
          <td><div class="row-actions"><button onclick="showCampaignForm(${c.id})">✏️</button><button onclick="deleteCampaign(${c.id})">🗑️</button></div></td>
        </tr>`).join('') : '<tr><td colspan="10"><div class="empty-state">No campaigns yet.</div></td></tr>'}</tbody></table>
      </div>`;
    $('#main-content').innerHTML = html;
  }

  window.showCampaignForm = function (id) {
    const c = id ? data.campaigns.find(x => x.id == id) : null;
    const opts = data.accounts.map(a => `<option value="${a.id}" ${c && c.account_id == a.id ? 'selected' : ''}>${a.name}</option>`).join('');
    openModal(`<h2>${c ? 'Edit' : 'Add'} Campaign</h2>
      <div class="form-row"><label>Campaign Name *</label><input id="f-name" value="${c?.name || ''}" placeholder="e.g. Sales DXB 14 Nov"></div>
      <div class="form-grid">
        <div class="form-row"><label>Account *</label><select id="f-account">${opts || '<option>No accounts — create one first</option>'}</select></div>
        <div class="form-row"><label>Status</label><select id="f-active"><option value="1" ${!c || c.is_active == 1 ? 'selected' : ''}>Active</option><option value="0" ${c && c.is_active == 0 ? 'selected' : ''}>Off</option></select></div>
      </div>
      <div class="form-grid">
        <div class="form-row"><label>Results</label><input id="f-results" type="number" value="${c?.results || 0}"></div>
        <div class="form-row"><label>Cost per Result (₹)</label><input id="f-cpr" type="number" step="0.01" value="${c?.cost_per_result || 0}"></div>
      </div>
      <div class="form-grid">
        <div class="form-row"><label>Budget (₹)</label><input id="f-budget" type="number" value="${c?.budget || 0}"></div>
        <div class="form-row"><label>Amount Spent (₹)</label><input id="f-spent" type="number" value="${c?.amount_spent || 0}"></div>
      </div>
      <div class="form-grid">
        <div class="form-row"><label>Impressions</label><input id="f-imp" type="number" value="${c?.impressions || 0}"></div>
        <div class="form-row"><label>Reach</label><input id="f-reach" type="number" value="${c?.reach || 0}"></div>
      </div>
      <div class="form-actions"><button class="btn btn-ghost" onclick="closeModal()">Cancel</button><button class="btn btn-primary" onclick="saveCampaign(${id || 'null'})">${c ? 'Update' : 'Create'}</button></div>`);
  };

  window.saveCampaign = async function (id) {
    const v = { name: $('#f-name').value.trim(), account_id: +$('#f-account').value, is_active: +$('#f-active').value,
      results: +$('#f-results').value, cost_per_result: +$('#f-cpr').value, budget: +$('#f-budget').value,
      amount_spent: +$('#f-spent').value, impressions: +$('#f-imp').value, reach: +$('#f-reach').value };
    if (!v.name) { toast('Campaign name is required', false); return; }
    try {
      if (id) await db.execute("UPDATE campaigns SET name=?,account_id=?,is_active=?,results=?,cost_per_result=?,budget=?,amount_spent=?,impressions=?,reach=? WHERE id=?",
        [v.name, v.account_id, v.is_active, v.results, v.cost_per_result, v.budget, v.amount_spent, v.impressions, v.reach, id]);
      else await db.execute("INSERT INTO campaigns (name,account_id,is_active,results,cost_per_result,budget,amount_spent,impressions,reach) VALUES (?,?,?,?,?,?,?,?,?)",
        [v.name, v.account_id, v.is_active, v.results, v.cost_per_result, v.budget, v.amount_spent, v.impressions, v.reach]);
      closeModal(); toast(id ? 'Campaign updated' : 'Campaign created'); await loadAll();
    } catch (e) { toast('Error: ' + e.message, false); }
  };

  window.deleteCampaign = async function (id) {
    if (!confirm('Delete this campaign and all its ad sets / ads?')) return;
    try {
      const sets = data.adsets.filter(s => s.campaign_id == id);
      for (const s of sets) await db.execute("DELETE FROM ads WHERE adset_id=?", [s.id]);
      await db.execute("DELETE FROM adsets WHERE campaign_id=?", [id]);
      await db.execute("DELETE FROM campaigns WHERE id=?", [id]);
      toast('Campaign deleted'); await loadAll();
    } catch (e) { toast('Error: ' + e.message, false); }
  };

  /* ═══════════════════════════════════════════════
     META ADS — AD SETS
     ═══════════════════════════════════════════════ */
  function renderAdsets() {
    const html = `
      <div class="page-header"><h1>Ad Sets</h1><button class="btn btn-primary" onclick="showAdsetForm()">+ Add Ad Set</button></div>
      <div class="card">
        <table><thead><tr><th>Ad Set</th><th>Campaign</th><th>Status</th><th>Results</th><th>Cost/Result</th><th>Spent</th><th>Impressions</th><th>Reach</th><th>Actions</th></tr></thead>
        <tbody>${data.adsets.length ? data.adsets.map(s => `<tr>
          <td><b>${s.name}</b></td><td style="color:var(--muted)">${s.campaign_name || '—'}</td>
          <td><span class="badge ${s.is_active == 1 ? 'badge-active' : 'badge-off'}">${s.is_active == 1 ? 'Active' : 'Off'}</span></td>
          <td>${Number(s.results).toLocaleString('en-IN')}</td><td class="inr">${inr(s.cost_per_result)}</td>
          <td class="inr">${inr(s.amount_spent)}</td><td>${Number(s.impressions).toLocaleString('en-IN')}</td><td>${Number(s.reach).toLocaleString('en-IN')}</td>
          <td><div class="row-actions"><button onclick="showAdsetForm(${s.id})">✏️</button><button onclick="deleteAdset(${s.id})">🗑️</button></div></td>
        </tr>`).join('') : '<tr><td colspan="9"><div class="empty-state">No ad sets yet.</div></td></tr>'}</tbody></table>
      </div>`;
    $('#main-content').innerHTML = html;
  }

  window.showAdsetForm = function (id) {
    const s = id ? data.adsets.find(x => x.id == id) : null;
    const opts = data.campaigns.map(c => `<option value="${c.id}" ${s && s.campaign_id == c.id ? 'selected' : ''}>${c.name}</option>`).join('');
    openModal(`<h2>${s ? 'Edit' : 'Add'} Ad Set</h2>
      <div class="form-row"><label>Ad Set Name *</label><input id="f-name" value="${s?.name || ''}" placeholder="e.g. BROAD"></div>
      <div class="form-grid">
        <div class="form-row"><label>Campaign *</label><select id="f-campaign">${opts || '<option>No campaigns</option>'}</select></div>
        <div class="form-row"><label>Status</label><select id="f-active"><option value="1" ${!s || s.is_active == 1 ? 'selected' : ''}>Active</option><option value="0" ${s && s.is_active == 0 ? 'selected' : ''}>Off</option></select></div>
      </div>
      <div class="form-grid">
        <div class="form-row"><label>Results</label><input id="f-results" type="number" value="${s?.results || 0}"></div>
        <div class="form-row"><label>Cost per Result (₹)</label><input id="f-cpr" type="number" step="0.01" value="${s?.cost_per_result || 0}"></div>
      </div>
      <div class="form-grid">
        <div class="form-row"><label>Amount Spent (₹)</label><input id="f-spent" type="number" value="${s?.amount_spent || 0}"></div>
        <div class="form-row"><label>Bid Strategy</label><input id="f-bid" value="${s?.bid_strategy || 'Highest volume'}"></div>
      </div>
      <div class="form-grid">
        <div class="form-row"><label>Impressions</label><input id="f-imp" type="number" value="${s?.impressions || 0}"></div>
        <div class="form-row"><label>Reach</label><input id="f-reach" type="number" value="${s?.reach || 0}"></div>
      </div>
      <div class="form-actions"><button class="btn btn-ghost" onclick="closeModal()">Cancel</button><button class="btn btn-primary" onclick="saveAdset(${id || 'null'})">${s ? 'Update' : 'Create'}</button></div>`);
  };

  window.saveAdset = async function (id) {
    const v = { name: $('#f-name').value.trim(), campaign_id: +$('#f-campaign').value, is_active: +$('#f-active').value,
      results: +$('#f-results').value, cost_per_result: +$('#f-cpr').value, amount_spent: +$('#f-spent').value,
      bid_strategy: $('#f-bid').value.trim(), impressions: +$('#f-imp').value, reach: +$('#f-reach').value };
    if (!v.name) { toast('Ad set name is required', false); return; }
    try {
      if (id) await db.execute("UPDATE adsets SET name=?,campaign_id=?,is_active=?,results=?,cost_per_result=?,amount_spent=?,bid_strategy=?,impressions=?,reach=? WHERE id=?",
        [v.name, v.campaign_id, v.is_active, v.results, v.cost_per_result, v.amount_spent, v.bid_strategy, v.impressions, v.reach, id]);
      else await db.execute("INSERT INTO adsets (name,campaign_id,is_active,results,cost_per_result,amount_spent,bid_strategy,impressions,reach) VALUES (?,?,?,?,?,?,?,?,?)",
        [v.name, v.campaign_id, v.is_active, v.results, v.cost_per_result, v.amount_spent, v.bid_strategy, v.impressions, v.reach]);
      closeModal(); toast(id ? 'Ad set updated' : 'Ad set created'); await loadAll();
    } catch (e) { toast('Error: ' + e.message, false); }
  };

  window.deleteAdset = async function (id) {
    if (!confirm('Delete this ad set and all its ads?')) return;
    try {
      await db.execute("DELETE FROM ads WHERE adset_id=?", [id]);
      await db.execute("DELETE FROM adsets WHERE id=?", [id]);
      toast('Ad set deleted'); await loadAll();
    } catch (e) { toast('Error: ' + e.message, false); }
  };

  /* ═══════════════════════════════════════════════
     META ADS — ADS
     ═══════════════════════════════════════════════ */
  function renderAds() {
    const html = `
      <div class="page-header"><h1>Ads</h1><button class="btn btn-primary" onclick="showAdForm()">+ Add Ad</button></div>
      <div class="card">
        <table><thead><tr><th>Ad</th><th>Ad Set</th><th>Status</th><th>Results</th><th>Cost/Result</th><th>Spent</th><th>Impressions</th><th>Reach</th><th>Quality</th><th>Actions</th></tr></thead>
        <tbody>${data.ads.length ? data.ads.map(a => `<tr>
          <td><b>${a.name}</b></td><td style="color:var(--muted)">${a.adset_name || '—'}</td>
          <td><span class="badge ${a.is_active == 1 ? 'badge-active' : 'badge-off'}">${a.is_active == 1 ? 'Active' : 'Off'}</span></td>
          <td>${Number(a.results).toLocaleString('en-IN')}</td><td class="inr">${inr(a.cost_per_result)}</td>
          <td class="inr">${inr(a.amount_spent)}</td><td>${Number(a.impressions).toLocaleString('en-IN')}</td><td>${Number(a.reach).toLocaleString('en-IN')}</td>
          <td>${a.quality_ranking}</td>
          <td><div class="row-actions"><button onclick="showAdForm(${a.id})">✏️</button><button onclick="deleteAd(${a.id})">🗑️</button></div></td>
        </tr>`).join('') : '<tr><td colspan="10"><div class="empty-state">No ads yet.</div></td></tr>'}</tbody></table>
      </div>`;
    $('#main-content').innerHTML = html;
  }

  window.showAdForm = function (id) {
    const a = id ? data.ads.find(x => x.id == id) : null;
    const opts = data.adsets.map(s => `<option value="${s.id}" ${a && a.adset_id == s.id ? 'selected' : ''}>${s.name}</option>`).join('');
    const rank = (val) => ['Above average', 'Average', 'Below average'].map(r => `<option ${val === r ? 'selected' : ''}>${r}</option>`).join('');
    openModal(`<h2>${a ? 'Edit' : 'Add'} Ad</h2>
      <div class="form-row"><label>Ad Name *</label><input id="f-name" value="${a?.name || ''}" placeholder="e.g. A1 - Sales DXB"></div>
      <div class="form-grid">
        <div class="form-row"><label>Ad Set *</label><select id="f-adset">${opts || '<option>No ad sets</option>'}</select></div>
        <div class="form-row"><label>Status</label><select id="f-active"><option value="1" ${!a || a.is_active == 1 ? 'selected' : ''}>Active</option><option value="0" ${a && a.is_active == 0 ? 'selected' : ''}>Off</option></select></div>
      </div>
      <div class="form-grid">
        <div class="form-row"><label>Results</label><input id="f-results" type="number" value="${a?.results || 0}"></div>
        <div class="form-row"><label>Cost per Result (₹)</label><input id="f-cpr" type="number" step="0.01" value="${a?.cost_per_result || 0}"></div>
      </div>
      <div class="form-grid">
        <div class="form-row"><label>Amount Spent (₹)</label><input id="f-spent" type="number" value="${a?.amount_spent || 0}"></div>
        <div class="form-row"><label>Impressions</label><input id="f-imp" type="number" value="${a?.impressions || 0}"></div>
      </div>
      <div class="form-grid">
        <div class="form-row"><label>Reach</label><input id="f-reach" type="number" value="${a?.reach || 0}"></div>
        <div class="form-row"><label>Thumbnail Path</label><input id="f-thumb" value="${a?.thumb || ''}" placeholder="e.g. assets/img/thumb1.png"></div>
      </div>
      <div class="form-grid">
        <div class="form-row"><label>Quality Ranking</label><select id="f-qual">${rank(a?.quality_ranking || 'Average')}</select></div>
        <div class="form-row"><label>Engagement Ranking</label><select id="f-engage">${rank(a?.engagement_ranking || 'Average')}</select></div>
      </div>
      <div class="form-row"><label>Conversion Ranking</label><select id="f-conv">${rank(a?.conversion_ranking || 'Average')}</select></div>
      <div class="form-actions"><button class="btn btn-ghost" onclick="closeModal()">Cancel</button><button class="btn btn-primary" onclick="saveAd(${id || 'null'})">${a ? 'Update' : 'Create'}</button></div>`);
  };

  window.saveAd = async function (id) {
    const v = { name: $('#f-name').value.trim(), adset_id: +$('#f-adset').value, is_active: +$('#f-active').value,
      results: +$('#f-results').value, cost_per_result: +$('#f-cpr').value, amount_spent: +$('#f-spent').value,
      impressions: +$('#f-imp').value, reach: +$('#f-reach').value, thumb: $('#f-thumb').value.trim(),
      quality_ranking: $('#f-qual').value, engagement_ranking: $('#f-engage').value, conversion_ranking: $('#f-conv').value };
    if (!v.name) { toast('Ad name is required', false); return; }
    try {
      if (id) await db.execute("UPDATE ads SET name=?,adset_id=?,is_active=?,results=?,cost_per_result=?,amount_spent=?,impressions=?,reach=?,thumb=?,quality_ranking=?,engagement_ranking=?,conversion_ranking=? WHERE id=?",
        [v.name, v.adset_id, v.is_active, v.results, v.cost_per_result, v.amount_spent, v.impressions, v.reach, v.thumb, v.quality_ranking, v.engagement_ranking, v.conversion_ranking, id]);
      else await db.execute("INSERT INTO ads (name,adset_id,is_active,results,cost_per_result,amount_spent,impressions,reach,thumb,quality_ranking,engagement_ranking,conversion_ranking) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)",
        [v.name, v.adset_id, v.is_active, v.results, v.cost_per_result, v.amount_spent, v.impressions, v.reach, v.thumb, v.quality_ranking, v.engagement_ranking, v.conversion_ranking]);
      closeModal(); toast(id ? 'Ad updated' : 'Ad created'); await loadAll();
    } catch (e) { toast('Error: ' + e.message, false); }
  };

  window.deleteAd = async function (id) {
    if (!confirm('Delete this ad?')) return;
    try { await db.execute("DELETE FROM ads WHERE id=?", [id]); toast('Ad deleted'); await loadAll(); }
    catch (e) { toast('Error: ' + e.message, false); }
  };

  /* ═══════════════════════════════════════════════
     SHOPIFY CLONE — STORES
     ═══════════════════════════════════════════════ */
  function renderShopifyStores() {
    const totalSales = data.shopifyStores.reduce((t, s) => t + Number(s.total_sales_raw || 0), 0);
    const totalOrders = data.shopifyStores.reduce((t, s) => t + Number(s.total_orders || 0), 0);
    const html = `
      <div class="page-header"><h1>Shopify Stores</h1><button class="btn btn-primary" onclick="showShopifyStoreForm()">+ Add Store</button></div>
      <div class="stats">
        <div class="stat"><div class="stat-label">Total Stores</div><div class="stat-value">${data.shopifyStores.length}</div></div>
        <div class="stat"><div class="stat-label">Total Orders</div><div class="stat-value">${totalOrders.toLocaleString('en-IN')}</div></div>
        <div class="stat"><div class="stat-label">Total Sales</div><div class="stat-value inr">${inr(totalSales)}</div></div>
        <div class="stat"><div class="stat-label">Checkouts</div><div class="stat-value">${data.shopifyCheckouts.length}</div></div>
      </div>
      <div class="card">
        <table><thead><tr><th>Store</th><th>Tagline</th><th>Currency</th><th>Orders</th><th>Sales</th><th>Conv. Rate</th><th>Sessions</th><th>Actions</th></tr></thead>
        <tbody>${data.shopifyStores.length ? data.shopifyStores.map(s => `<tr>
          <td><span class="color-swatch" style="background:${s.color || '#e5a000'}"></span><b>${s.name}</b></td>
          <td style="color:var(--muted)">${s.tagline || '—'}</td>
          <td>${s.currency_symbol || '₹'}</td>
          <td>${Number(s.total_orders).toLocaleString('en-IN')}</td>
          <td>${s.total_sales || '—'}</td>
          <td>${s.conversion_rate || '—'}</td>
          <td>${s.sessions || '—'}</td>
          <td><div class="row-actions"><button title="Set Date Range Orders" onclick="showDateRangeOrderForm(null, ${s.id})">📅</button><button onclick="showShopifyStoreForm(${s.id})">✏️</button><button onclick="deleteShopifyStore(${s.id})">🗑️</button></div></td>
        </tr>`).join('') : '<tr><td colspan="8"><div class="empty-state">No stores yet. Add one to populate the Shopify clone dashboard.</div></td></tr>'}</tbody></table>
      </div>`;
    $('#main-content').innerHTML = html;
  }

  window.showShopifyStoreForm = function (id) {
    const s = id ? data.shopifyStores.find(x => x.id == id) : null;
    openModal(`<h2>${s ? 'Edit' : 'Add'} Shopify Store</h2>
      <div class="form-grid">
        <div class="form-row"><label>Store Name *</label><input id="f-name" value="${s?.name || ''}" placeholder="e.g. Store 01"></div>
        <div class="form-row"><label>Tagline</label><input id="f-tagline" value="${s?.tagline || ''}" placeholder="e.g. EVOC LAB Official"></div>
      </div>
      <div class="form-grid">
        <div class="form-row"><label>Period Label</label><input id="f-period" value="${s?.period || 'Last 60 days'}"></div>
        <div class="form-row"><label>Product Price</label><input id="f-price" type="number" value="${s?.product_price || 499}"></div>
      </div>
      <div class="form-grid">
        <div class="form-row"><label>Currency Symbol</label><input id="f-currency" value="${s?.currency_symbol || '₹'}"></div>
        <div class="form-row"><label>Total Orders</label><input id="f-orders" type="number" value="${s?.total_orders || 0}"></div>
      </div>
      <div class="form-grid">
        <div class="form-row"><label>Sessions</label><input id="f-sessions" value="${s?.sessions || '0'}"></div>
        <div class="form-row"><label>Total Sales (display)</label><input id="f-sales" value="${s?.total_sales || '₹ 0'}"></div>
      </div>
      <div class="form-grid">
        <div class="form-row"><label>Total Sales (raw number)</label><input id="f-salesraw" type="number" value="${s?.total_sales_raw || 0}"></div>
        <div class="form-row"><label>Conversion Rate</label><input id="f-conv" value="${s?.conversion_rate || '0%'}"></div>
      </div>
      <div class="form-grid">
        <div class="form-row"><label>Growth Sessions</label><input id="f-gs" value="${s?.growth_sessions || '+0%'}"></div>
        <div class="form-row"><label>Growth Sales</label><input id="f-gsa" value="${s?.growth_sales || '+0%'}"></div>
      </div>
      <div class="form-grid">
        <div class="form-row"><label>Growth Orders</label><input id="f-go" value="${s?.growth_orders || '+0%'}"></div>
        <div class="form-row"><label>Growth Conversion</label><input id="f-gc" value="${s?.growth_conversion || '+0%'}"></div>
      </div>
      <div class="form-grid">
        <div class="form-row"><label>Pending Orders</label><input id="f-pending" type="number" value="${s?.pending_orders || 0}"></div>
        <div class="form-row"><label>Today Orders</label><input id="f-todayo" type="number" value="${s?.today_orders || 0}"></div>
      </div>
      <div class="form-grid">
        <div class="form-row"><label>Today Fulfilled</label><input id="f-todayf" type="number" value="${s?.today_fulfilled || 0}"></div>
        <div class="form-row"><label>Today Delivered</label><input id="f-todayd" type="number" value="${s?.today_delivered || 0}"></div>
      </div>
      <div class="form-grid">
        <div class="form-row"><label>Avatar BG (Tailwind)</label><input id="f-avatarbg" value="${s?.avatar_bg || 'bg-[#e5a000]'}"></div>
        <div class="form-row"><label>Avatar Text</label><input id="f-avatartxt" value="${s?.avatar_text || '01'}"></div>
      </div>
      <div class="form-grid">
        <div class="form-row"><label>Color (hex)</label><input id="f-color" type="color" value="${s?.color || '#e5a000'}"></div>
        <div class="form-row"><label>Channel Name</label><input id="f-channel" value="${s?.channel_name || 'Online Store'}"></div>
      </div>
      <div class="form-row"><label>Customer Pool (comma-separated names)</label><textarea id="f-customers">${s?.customer_pool ? (typeof s.customer_pool === 'string' ? s.customer_pool.replace(/^\[|]$/g, '').replace(/"/g, '') : '') : ''}</textarea></div>
      <div class="form-actions"><button class="btn btn-ghost" onclick="closeModal()">Cancel</button><button class="btn btn-primary" onclick="saveShopifyStore(${id || 'null'})">${s ? 'Update' : 'Create'}</button></div>`);
  };

  window.saveShopifyStore = async function (id) {
    const custStr = $('#f-customers').value.trim();
    const custJSON = JSON.stringify(custStr ? custStr.split(',').map(s => s.trim()).filter(Boolean) : []);
    const v = [
      $('#f-name').value.trim(), $('#f-tagline').value.trim(), $('#f-period').value.trim(),
      +$('#f-price').value, $('#f-currency').value.trim(), +$('#f-orders').value,
      $('#f-sessions').value.trim(), $('#f-sales').value.trim(), +$('#f-salesraw').value,
      $('#f-conv').value.trim(), $('#f-gs').value.trim(), $('#f-gsa').value.trim(),
      $('#f-go').value.trim(), $('#f-gc').value.trim(), +$('#f-pending').value,
      +$('#f-todayo').value, +$('#f-todayo').value, +$('#f-todayf').value, +$('#f-todayd').value,
      $('#f-avatarbg').value.trim(), $('#f-avatartxt').value.trim(), $('#f-color').value,
      $('#f-channel').value.trim(), custJSON
    ];
    if (!v[0]) { toast('Store name is required', false); return; }
    try {
      if (id) {
        await db.execute(`UPDATE shopify_stores SET name=?,tagline=?,period=?,product_price=?,currency_symbol=?,total_orders=?,sessions=?,total_sales=?,total_sales_raw=?,conversion_rate=?,growth_sessions=?,growth_sales=?,growth_orders=?,growth_conversion=?,pending_orders=?,today_orders=?,today_items=?,today_fulfilled=?,today_delivered=?,avatar_bg=?,avatar_text=?,color=?,channel_name=?,customer_pool=? WHERE id=?`, [...v, id]);
      } else {
        await db.execute(`INSERT INTO shopify_stores (name,tagline,period,product_price,currency_symbol,total_orders,sessions,total_sales,total_sales_raw,conversion_rate,growth_sessions,growth_sales,growth_orders,growth_conversion,pending_orders,today_orders,today_items,today_fulfilled,today_delivered,avatar_bg,avatar_text,color,channel_name,customer_pool) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`, v);
      }
      closeModal(); toast(id ? 'Store updated' : 'Store created'); await loadAll();
    } catch (e) { toast('Error: ' + e.message, false); }
  };

  window.deleteShopifyStore = async function (id) {
    if (!confirm('Delete this store and all its checkouts?')) return;
    try {
      await db.execute("DELETE FROM shopify_checkouts WHERE store_id=?", [id]);
      await db.execute("DELETE FROM shopify_stores WHERE id=?", [id]);
      toast('Store deleted'); await loadAll();
    } catch (e) { toast('Error: ' + e.message, false); }
  };

  /* ═══════════════════════════════════════════════
     SHOPIFY CLONE — DATE RANGE ORDERS
     ═══════════════════════════════════════════════ */
  let dateRangeStoreFilter = 'all';

  const DATE_RANGE_PRESETS = [
    { key: 'today', label: 'Today', days: 1 },
    { key: 'yesterday', label: 'Yesterday', days: 1 },
    { key: '7days', label: 'Last 7 days', days: 7 },
    { key: '30days', label: 'Last 30 days', days: 30 },
    { key: '60days', label: 'Last 60 days', days: 60 },
    { key: '90days', label: 'Last 90 days', days: 90 },
    { key: '3months', label: 'Last 3 months', days: 90 },
    { key: '6months', label: 'Last 6 months', days: 180 },
    { key: '9months', label: 'Last 9 months', days: 270 },
    { key: '12months', label: 'Last 12 months', days: 365 },
    { key: 'bfcm2026', label: 'BFCM 2026 (Nov 27 – Nov 30)', days: 4 },
    { key: 'custom', label: 'Custom Date Range', days: 30 }
  ];

  function renderShopifyDateRanges() {
    const all = data.shopifyDateRanges || [];
    const filtered = dateRangeStoreFilter === 'all' ? all : all.filter(r => String(r.store_id) === String(dateRangeStoreFilter));
    const storeOptions = data.shopifyStores.map(s => `<option value="${s.id}" ${String(dateRangeStoreFilter) === String(s.id) ? 'selected' : ''}>${s.name}</option>`).join('');

    const html = `
      <div class="page-header">
        <h1>Shopify Date Range Orders</h1>
        <div style="display:flex;gap:10px;align-items:center">
          <select onchange="window._setDateRangeStoreFilter(this.value)" style="padding:8px 12px;border-radius:8px;border:1px solid var(--border);background:var(--input-bg);color:var(--text);font-size:13px">
            <option value="all">All Stores (${all.length})</option>
            ${storeOptions}
          </select>
          <button class="btn btn-primary" onclick="showDateRangeOrderForm()">+ Set Date Range Orders</button>
        </div>
      </div>
      <div class="card">
        <table>
          <thead><tr><th>Store</th><th>Date Range</th><th>Key / Dates</th><th>Days</th><th>Orders</th><th>Sessions</th><th>Total Sales</th><th>Conv. Rate</th><th>Actions</th></tr></thead>
          <tbody>${filtered.length ? filtered.map(r => `<tr>
            <td><b>${r.store_name || 'Store #' + r.store_id}</b></td>
            <td>${r.range_label}</td>
            <td style="color:var(--muted);font-size:12px">${r.start_date && r.end_date ? `${r.start_date} → ${r.end_date}` : r.range_key}</td>
            <td>${r.days_count}d</td>
            <td><b>${Number(r.orders_count).toLocaleString('en-IN')}</b></td>
            <td>${r.sessions_count || 'Auto'}</td>
            <td>${r.total_sales || 'Auto'}</td>
            <td>${r.conversion_rate || 'Auto'}</td>
            <td><div class="row-actions"><button onclick="showDateRangeOrderForm(${r.id})">✏️</button><button onclick="deleteDateRangeOrder(${r.id})">🗑️</button></div></td>
          </tr>`).join('') : '<tr><td colspan="9"><div class="empty-state">No date-range overrides configured yet. Click "+ Set Date Range Orders" to set exact order counts for any store and date range.</div></td></tr>'}</tbody>
        </table>
      </div>`;
    $('#main-content').innerHTML = html;
  }

  window._setDateRangeStoreFilter = function (val) {
    dateRangeStoreFilter = val;
    renderShopifyDateRanges();
  };

  window._onDateRangePresetChange = function () {
    const key = $('#f-dr-preset').value;
    const preset = DATE_RANGE_PRESETS.find(p => p.key === key);
    const customBox = $('#f-dr-custom-dates');
    if (customBox) customBox.style.display = key === 'custom' ? 'grid' : 'none';
    if (preset && key !== 'custom') {
      $('#f-dr-label').value = preset.label;
      $('#f-dr-days').value = preset.days;
    }
  };

  window.showDateRangeOrderForm = function (id, preselectedStoreId) {
    const r = id ? (data.shopifyDateRanges || []).find(x => x.id == id) : null;
    const currentKey = r?.range_key || '6months';
    const selectedStoreId = r?.store_id || preselectedStoreId || (data.shopifyStores[0]?.id || '');
    const storeOpts = data.shopifyStores.map(s => `<option value="${s.id}" ${String(s.id) === String(selectedStoreId) ? 'selected' : ''}>${s.name}</option>`).join('');
    const presetOpts = DATE_RANGE_PRESETS.map(p => `<option value="${p.key}" ${p.key === currentKey ? 'selected' : ''}>${p.label}</option>`).join('');

    openModal(`<h2>${r ? 'Edit' : 'Set'} Store Orders by Date Range</h2>
      <div class="form-grid">
        <div class="form-row"><label>Store *</label><select id="f-dr-store">${storeOpts}</select></div>
        <div class="form-row"><label>Date Range Preset *</label><select id="f-dr-preset" onchange="window._onDateRangePresetChange()">${presetOpts}</select></div>
      </div>
      <div id="f-dr-custom-dates" class="form-grid" style="display:${currentKey === 'custom' ? 'grid' : 'none'}">
        <div class="form-row"><label>Start Date (YYYY-MM-DD)</label><input id="f-dr-start" type="date" value="${r?.start_date || ''}"></div>
        <div class="form-row"><label>End Date (YYYY-MM-DD)</label><input id="f-dr-end" type="date" value="${r?.end_date || ''}"></div>
      </div>
      <div class="form-grid-3">
        <div class="form-row"><label>Display Label</label><input id="f-dr-label" value="${r?.range_label || 'Last 6 months'}" placeholder="Last 6 months"></div>
        <div class="form-row"><label>Days Count</label><input id="f-dr-days" type="number" min="1" value="${r?.days_count || 180}"></div>
        <div class="form-row"><label>Orders Count *</label><input id="f-dr-orders" type="number" min="0" value="${r?.orders_count ?? ''}" placeholder="e.g. 7592"></div>
      </div>
      <div class="form-grid-3">
        <div class="form-row"><label>Sessions (optional)</label><input id="f-dr-sessions" value="${r?.sessions_count || ''}" placeholder="Auto if blank"></div>
        <div class="form-row"><label>Total Sales (optional)</label><input id="f-dr-sales" value="${r?.total_sales || ''}" placeholder="Auto if blank"></div>
        <div class="form-row"><label>Conv. Rate (optional)</label><input id="f-dr-conv" value="${r?.conversion_rate || ''}" placeholder="Auto if blank"></div>
      </div>
      <div class="form-actions">
        <button class="btn btn-ghost" onclick="closeModal()">Cancel</button>
        <button class="btn btn-primary" onclick="saveDateRangeOrder(${r ? r.id : 'null'})">Save</button>
      </div>`);
  };

  window.saveDateRangeOrder = async function (id) {
    const storeId = parseInt($('#f-dr-store').value, 10);
    const rangeKey = $('#f-dr-preset').value;
    const startDate = rangeKey === 'custom' ? ($('#f-dr-start').value || '') : '';
    const endDate = rangeKey === 'custom' ? ($('#f-dr-end').value || '') : '';
    let daysCount = parseInt($('#f-dr-days').value, 10) || 30;
    if (rangeKey === 'custom' && startDate && endDate) {
      const s = new Date(startDate);
      const e = new Date(endDate);
      if (!isNaN(s) && !isNaN(e)) {
        daysCount = Math.max(1, Math.round(Math.abs(e - s) / 86400000) + 1);
      }
    }
    const rangeLabel = $('#f-dr-label').value.trim() || (startDate && endDate ? `${startDate} – ${endDate}` : rangeKey);
    const ordersCount = parseInt($('#f-dr-orders').value, 10);
    if (!storeId || isNaN(ordersCount)) return toast('Store and Orders Count are required', false);
    const sessionsCount = $('#f-dr-sessions').value.trim();
    const totalSales = $('#f-dr-sales').value.trim();
    const conversionRate = $('#f-dr-conv').value.trim();

    const vals = [storeId, rangeKey, rangeLabel, startDate, endDate, daysCount, ordersCount, sessionsCount, totalSales, conversionRate];
    if (id) {
      await db.execute(
        `UPDATE shopify_store_date_ranges SET store_id=?, range_key=?, range_label=?, start_date=?, end_date=?, days_count=?, orders_count=?, sessions_count=?, total_sales=?, conversion_rate=? WHERE id=?`,
        [...vals, id]
      );
    } else {
      await db.execute(
        `INSERT INTO shopify_store_date_ranges (store_id, range_key, range_label, start_date, end_date, days_count, orders_count, sessions_count, total_sales, conversion_rate) VALUES (?,?,?,?,?,?,?,?,?,?)`,
        vals
      );
    }
    closeModal();
    toast('Date range orders saved');
    await loadAll();
  };

  window.deleteDateRangeOrder = async function (id) {
    if (!confirm('Delete this date-range order rule?')) return;
    await db.execute("DELETE FROM shopify_store_date_ranges WHERE id=?", [id]);
    toast('Deleted');
    await loadAll();
  };

  /* ═══════════════════════════════════════════════
     SHOPIFY CLONE — ABANDONED CHECKOUTS
     ═══════════════════════════════════════════════ */
  function renderShopifyCheckouts() {
    const storeOpts = data.shopifyStores.map(s => `<option value="${s.id}" ${checkoutStoreFilter == s.id ? 'selected' : ''}>${s.name} (${s.tagline || ''})</option>`).join('');
    const filtered = checkoutStoreFilter === 'all'
      ? data.shopifyCheckouts
      : data.shopifyCheckouts.filter(c => String(c.store_id) === String(checkoutStoreFilter));

    const html = `
      <div class="page-header">
        <h1>Abandoned Checkouts</h1>
        <div style="display:flex;gap:10px;align-items:center">
          <select onchange="window._setCheckoutStoreFilter(this.value)" style="padding:8px 12px;border-radius:8px;border:1px solid var(--border);background:var(--input-bg);color:var(--text);font-size:13px">
            <option value="all">All Stores (${data.shopifyCheckouts.length})</option>
            ${storeOpts}
          </select>
          <button class="btn btn-primary" onclick="showCheckoutForm()">+ Add Checkout</button>
        </div>
      </div>
      <div class="card">
        <table><thead><tr><th>Checkout ID</th><th>Store</th><th>Customer</th><th>Region</th><th>Status</th><th>Total</th><th>Created</th><th>Actions</th></tr></thead>
        <tbody>${filtered.length ? filtered.map(c => `<tr>
          <td style="color:var(--muted)">${c.checkout_id}</td>
          <td><b>${c.store_name || '—'}</b></td>
          <td>${c.customer}</td>
          <td>${c.region}</td>
          <td><span class="badge badge-off">${c.status}</span></td>
          <td>${c.total}</td>
          <td style="color:var(--muted)">${c.created_label}</td>
          <td><div class="row-actions"><button onclick="showCheckoutForm(${c.id})">✏️</button><button onclick="deleteCheckout(${c.id})">🗑️</button></div></td>
        </tr>`).join('') : '<tr><td colspan="8"><div class="empty-state">No checkouts yet.</div></td></tr>'}</tbody></table>
      </div>`;
    $('#main-content').innerHTML = html;
  }

  window._setCheckoutStoreFilter = function (val) {
    checkoutStoreFilter = val;
    renderShopifyCheckouts();
  };

  window.showCheckoutForm = function (id) {
    const c = id ? data.shopifyCheckouts.find(x => x.id == id) : null;
    const defaultStoreId = c ? c.store_id : (checkoutStoreFilter !== 'all' ? checkoutStoreFilter : (data.shopifyStores[0]?.id || ''));
    const opts = data.shopifyStores.map(s => `<option value="${s.id}" ${String(defaultStoreId) === String(s.id) ? 'selected' : ''}>${s.name}</option>`).join('');
    openModal(`<h2>${c ? 'Edit' : 'Add'} Checkout</h2>
      <div class="form-grid">
        <div class="form-row"><label>Checkout ID</label><input id="f-cid" value="${c?.checkout_id || ''}" placeholder="#41948726886592"></div>
        <div class="form-row"><label>Store *</label><select id="f-store">${opts || '<option>No stores</option>'}</select></div>
      </div>
      <div class="form-grid">
        <div class="form-row"><label>Customer</label><input id="f-customer" value="${c?.customer || ''}" placeholder="email@example.com"></div>
        <div class="form-row"><label>Region</label><input id="f-region" value="${c?.region || 'India'}"></div>
      </div>
      <div class="form-grid">
        <div class="form-row"><label>Status</label><input id="f-status" value="${c?.status || 'Not recovered'}"></div>
        <div class="form-row"><label>Total</label><input id="f-total" value="${c?.total || '₹ 0'}"></div>
      </div>
      <div class="form-row"><label>Created Label</label><input id="f-created" value="${c?.created_label || ''}" placeholder="Nov 30 at 6:28 pm"></div>
      <div class="form-actions"><button class="btn btn-ghost" onclick="closeModal()">Cancel</button><button class="btn btn-primary" onclick="saveCheckout(${id || 'null'})">${c ? 'Update' : 'Create'}</button></div>`);
  };

  window.saveCheckout = async function (id) {
    const v = [$('#f-store').value, $('#f-cid').value.trim(), $('#f-created').value.trim(), $('#f-customer').value.trim(), $('#f-region').value.trim(), $('#f-status').value.trim(), $('#f-total').value.trim()];
    try {
      if (id) await db.execute("UPDATE shopify_checkouts SET store_id=?,checkout_id=?,created_label=?,customer=?,region=?,status=?,total=? WHERE id=?", [...v, id]);
      else await db.execute("INSERT INTO shopify_checkouts (store_id,checkout_id,created_label,customer,region,status,total) VALUES (?,?,?,?,?,?,?)", v);
      closeModal(); toast(id ? 'Checkout updated' : 'Checkout created'); await loadAll();
    } catch (e) { toast('Error: ' + e.message, false); }
  };

  window.deleteCheckout = async function (id) {
    if (!confirm('Delete this checkout?')) return;
    try { await db.execute("DELETE FROM shopify_checkouts WHERE id=?", [id]); toast('Deleted'); await loadAll(); } catch (e) { toast('Error: ' + e.message, false); }
  };

  /* ═══════════════════════════════════════════════
     SHOPIFY CLONE — ORDERS
     ═══════════════════════════════════════════════ */
  function renderShopifyOrders() {
    const storeOpts = data.shopifyStores.map(s => `<option value="${s.id}" ${orderStoreFilter == s.id ? 'selected' : ''}>${s.name} (${s.tagline || ''})</option>`).join('');
    const filtered = orderStoreFilter === 'all'
      ? data.shopifyOrders
      : data.shopifyOrders.filter(o => String(o.store_id) === String(orderStoreFilter));

    const html = `
      <div class="page-header">
        <h1>Shopify Orders</h1>
        <div style="display:flex;gap:10px;align-items:center">
          <select id="order-store-filter" onchange="window._setOrderStoreFilter(this.value)" style="padding:8px 12px;border-radius:8px;border:1px solid var(--border);background:var(--input-bg);color:var(--text);font-size:13px">
            <option value="all">All Stores (${data.shopifyOrders.length})</option>
            ${storeOpts}
          </select>
          <button class="btn btn-ghost" onclick="showBulkOrdersForm()">⚡ Bulk Generate</button>
          <button class="btn btn-primary" onclick="showOrderForm()">+ Add Order</button>
        </div>
      </div>
      <div class="stats">
        <div class="stat"><div class="stat-label">Showing Orders</div><div class="stat-value">${filtered.length}</div></div>
        <div class="stat"><div class="stat-label">Total DB Orders</div><div class="stat-value">${data.shopifyOrders.length}</div></div>
        <div class="stat"><div class="stat-label">Unfulfilled</div><div class="stat-value">${filtered.filter(o => o.fulfillment_status === 'Unfulfilled').length}</div></div>
        <div class="stat"><div class="stat-label">Voided</div><div class="stat-value">${filtered.filter(o => Number(o.is_voided) === 1).length}</div></div>
      </div>
      <div class="card">
        <div class="card-head"><span>Orders (showing latest 200)</span></div>
        ${filtered.length === 0 ? '<div class="empty-state">No orders yet. Click "+ Add Order" or seed data.</div>' : `
        <table><thead><tr><th>Order</th><th>Store</th><th>Date</th><th>Customer</th><th>Total</th><th>Payment</th><th>Fulfillment</th><th>Actions</th></tr></thead><tbody>
          ${filtered.slice(0, 200).map(o => `<tr>
            <td><strong>${o.order_code}</strong></td>
            <td>${o.store_name || '—'}</td>
            <td>${o.date_label || '—'}</td>
            <td>${o.customer || '—'}</td>
            <td class="inr">${o.total || '₹ 0.00'}</td>
            <td><span class="badge ${Number(o.is_voided) ? 'badge-off' : 'badge-active'}">${o.payment_status}</span></td>
            <td>${o.fulfillment_status}</td>
            <td class="row-actions">
              <button onclick="showOrderForm(${o.id})" title="Edit">✏️</button>
              <button onclick="deleteOrder(${o.id})" title="Delete">🗑️</button>
            </td>
          </tr>`).join('')}
        </tbody></table>`}
      </div>`;
    $('#main-content').innerHTML = html;
  }

  window._setOrderStoreFilter = function (val) {
    orderStoreFilter = val;
    renderShopifyOrders();
  };

  window.showOrderForm = function (id) {
    const o = id ? data.shopifyOrders.find(x => x.id == id) : null;
    const defaultStoreId = o ? o.store_id : (orderStoreFilter !== 'all' ? orderStoreFilter : (data.shopifyStores[0]?.id || ''));
    const opts = data.shopifyStores.map(s => `<option value="${s.id}" ${String(defaultStoreId) === String(s.id) ? 'selected' : ''}>${s.name}</option>`).join('');
    openModal(`<h2>${o ? 'Edit' : 'Add'} Shopify Order</h2>
      <div class="form-grid">
        <div class="form-row"><label>Order Code *</label><input id="f-ocode" value="${o?.order_code || ''}" placeholder="#1087"></div>
        <div class="form-row"><label>Store *</label><select id="f-ostore">${opts || '<option>No stores</option>'}</select></div>
      </div>
      <div class="form-grid">
        <div class="form-row"><label>Customer Name *</label><input id="f-ocustomer" value="${o?.customer || ''}" placeholder="Aarav Patel"></div>
        <div class="form-row"><label>Date Label</label><input id="f-odate" value="${o?.date_label || 'Nov 30 at 6:30 pm'}"></div>
      </div>
      <div class="form-grid-3">
        <div class="form-row"><label>Total</label><input id="f-ototal" value="${o?.total || '₹ 499.00'}"></div>
        <div class="form-row"><label>Items</label><input id="f-oitems" value="${o?.items || '1 item'}"></div>
        <div class="form-row"><label>Channel</label><input id="f-ochannel" value="${o?.channel || 'Releasit COD Form'}"></div>
      </div>
      <div class="form-grid-3">
        <div class="form-row"><label>Payment Status</label><select id="f-opay">
          <option value="Payment pending" ${(o?.payment_status || 'Payment pending') === 'Payment pending' ? 'selected' : ''}>Payment pending</option>
          <option value="Paid" ${o?.payment_status === 'Paid' ? 'selected' : ''}>Paid</option>
          <option value="Voided" ${o?.payment_status === 'Voided' ? 'selected' : ''}>Voided</option>
        </select></div>
        <div class="form-row"><label>Fulfillment Status</label><select id="f-ofulfill">
          <option value="Unfulfilled" ${(o?.fulfillment_status || 'Unfulfilled') === 'Unfulfilled' ? 'selected' : ''}>Unfulfilled</option>
          <option value="Fulfilled" ${o?.fulfillment_status === 'Fulfilled' ? 'selected' : ''}>Fulfilled</option>
          <option value="Fulfillment not required" ${o?.fulfillment_status === 'Fulfillment not required' ? 'selected' : ''}>Fulfillment not required</option>
        </select></div>
        <div class="form-row"><label>Voided?</label><select id="f-ovoid">
          <option value="0" ${!Number(o?.is_voided) ? 'selected' : ''}>No</option>
          <option value="1" ${Number(o?.is_voided) ? 'selected' : ''}>Yes</option>
        </select></div>
      </div>
      <div class="form-grid">
        <div class="form-row"><label>Delivery Method</label><input id="f-odm" value="${o?.delivery_method || 'Free shipping'}"></div>
        <div class="form-row"><label>Tags</label><input id="f-otags" value="${o?.tags || 'releasit_cod_form'}"></div>
      </div>
      <div class="form-actions"><button class="btn btn-ghost" onclick="closeModal()">Cancel</button><button class="btn btn-primary" onclick="saveOrder(${id || 'null'})">${o ? 'Update' : 'Create'}</button></div>`);
  };

  window.saveOrder = async function (id) {
    const v = [
      $('#f-ostore').value,
      $('#f-ocode').value.trim(),
      $('#f-odate').value.trim(),
      $('#f-ocustomer').value.trim(),
      $('#f-ochannel').value.trim(),
      $('#f-ototal').value.trim(),
      $('#f-opay').value,
      $('#f-ofulfill').value,
      $('#f-oitems').value.trim(),
      '',
      $('#f-odm').value.trim(),
      $('#f-otags').value.trim(),
      parseInt($('#f-ovoid').value, 10) || 0
    ];
    if (!v[1]) { toast('Order code is required', false); return; }
    try {
      if (id) {
        await db.execute("UPDATE shopify_orders SET store_id=?,order_code=?,date_label=?,customer=?,channel=?,total=?,payment_status=?,fulfillment_status=?,items=?,delivery_status=?,delivery_method=?,tags=?,is_voided=? WHERE id=?", [...v, id]);
      } else {
        await db.execute("INSERT INTO shopify_orders (store_id,order_code,date_label,customer,channel,total,payment_status,fulfillment_status,items,delivery_status,delivery_method,tags,is_voided) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)", v);
      }
      closeModal(); toast(id ? 'Order updated' : 'Order created'); await loadAll();
    } catch (e) { toast('Error: ' + e.message, false); }
  };

  window.deleteOrder = async function (id) {
    if (!confirm('Delete this order?')) return;
    try { await db.execute("DELETE FROM shopify_orders WHERE id=?", [id]); toast('Deleted'); await loadAll(); } catch (e) { toast('Error: ' + e.message, false); }
  };

  window.showBulkOrdersForm = function () {
    const defaultStoreId = orderStoreFilter !== 'all' ? orderStoreFilter : (data.shopifyStores[0]?.id || '');
    const opts = data.shopifyStores.map(s => `<option value="${s.id}" ${String(defaultStoreId) === String(s.id) ? 'selected' : ''}>${s.name} (${s.tagline || ''})</option>`).join('');
    openModal(`<h2>Bulk Generate Orders</h2>
      <div class="form-row"><label>Target Store *</label><select id="f-bstore">${opts || '<option>No stores</option>'}</select></div>
      <div class="form-grid">
        <div class="form-row"><label>Number of Orders</label><input id="f-bcount" type="number" min="1" max="200" value="25"></div>
        <div class="form-row"><label>Starting Order #</label><input id="f-bstart" type="number" value="2000"></div>
      </div>
      <div class="form-grid">
        <div class="form-row"><label>Date Label</label><input id="f-bdate" value="Dec 08 at 4:15 pm"></div>
        <div class="form-row"><label>Channel</label><input id="f-bchan" value="Releasit COD Form"></div>
      </div>
      <div class="form-actions"><button class="btn btn-ghost" onclick="closeModal()">Cancel</button><button class="btn btn-primary" onclick="runBulkOrders()">Generate</button></div>`);
  };

  window.runBulkOrders = async function () {
    const storeId = $('#f-bstore').value;
    const store = data.shopifyStores.find(s => String(s.id) === String(storeId));
    if (!store) { toast('Select a store', false); return; }
    const count = Math.min(200, Math.max(1, parseInt($('#f-bcount').value, 10) || 10));
    const startNum = parseInt($('#f-bstart').value, 10) || 2000;
    const dateLabel = $('#f-bdate').value.trim() || 'Dec 08 at 4:15 pm';
    const channel = $('#f-bchan').value.trim() || store.channel_name || 'Online Store';
    let pool = [];
    try { pool = JSON.parse(store.customer_pool || '[]'); } catch(e) { pool = []; }
    if (!pool.length) pool = ['Aarav Patel', 'Priya Sharma', 'Rohan Verma', 'Sneha Iyer', 'Aditya Nair'];
    const sym = store.currency_symbol || '₹';
    const price = store.product_price || 499;

    const stmts = [];
    for (let i = 0; i < count; i++) {
      const code = `#${startNum - i}`;
      const cust = pool[i % pool.length];
      stmts.push([
        `INSERT INTO shopify_orders (store_id,order_code,date_label,customer,channel,total,payment_status,fulfillment_status,items,delivery_status,delivery_method,tags,is_voided) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`,
        [store.id, code, dateLabel, cust, channel, `${sym} ${Number(price).toFixed(2)}`, 'Payment pending', 'Unfulfilled', '1 item', '', 'Free shipping', 'releasit_cod_form', 0]
      ]);
    }
    try {
      for (let i = 0; i < stmts.length; i += 50) {
        await db.batch(stmts.slice(i, i + 50));
      }
      closeModal();
      toast(`Generated ${count} orders for ${store.name}`);
      await loadAll();
    } catch (e) { toast('Error: ' + e.message, false); }
  };

  /* ═══════════════════════════════════════════════
     SHARKSHIP CLONE — STORES
     ═══════════════════════════════════════════════ */
  function renderSharkshipStores() {
    const html = `
      <div class="page-header"><h1>Sharkship Stores</h1><button class="btn btn-primary" onclick="showSharkStoreForm()">+ Add Store</button></div>
      <div class="stats">
        <div class="stat"><div class="stat-label">Total Stores</div><div class="stat-value">${data.sharkshipStores.length}</div></div>
        <div class="stat"><div class="stat-label">Total Periods</div><div class="stat-value">${data.sharkshipPeriods.length}</div></div>
      </div>
      <div class="card">
        <table><thead><tr><th>Store</th><th>Short Name</th><th>Avatar</th><th>Product Price</th><th>Periods</th><th>Actions</th></tr></thead>
        <tbody>${data.sharkshipStores.length ? data.sharkshipStores.map(s => {
          const pCount = data.sharkshipPeriods.filter(p => p.store_id == s.id).length;
          return `<tr>
            <td><b>${s.name}</b></td><td style="color:var(--muted)">${s.short_name || '—'}</td>
            <td>${s.avatar}</td><td>${inr(s.product_price)}</td><td>${pCount}</td>
            <td><div class="row-actions"><button onclick="showSharkStoreForm(${s.id})">✏️</button><button onclick="deleteSharkStore(${s.id})">🗑️</button></div></td>
          </tr>`;
        }).join('') : '<tr><td colspan="6"><div class="empty-state">No stores yet. Add one to populate the Sharkship clone dashboard.</div></td></tr>'}</tbody></table>
      </div>`;
    $('#main-content').innerHTML = html;
  }

  window.showSharkStoreForm = function (id) {
    const s = id ? data.sharkshipStores.find(x => x.id == id) : null;
    openModal(`<h2>${s ? 'Edit' : 'Add'} Sharkship Store</h2>
      <div class="form-row"><label>Store Name *</label><input id="f-name" value="${s?.name || ''}" placeholder="e.g. Store 01 (EVOC LAB)"></div>
      <div class="form-grid">
        <div class="form-row"><label>Short Name</label><input id="f-short" value="${s?.short_name || ''}" placeholder="e.g. Store 01"></div>
        <div class="form-row"><label>Avatar Text</label><input id="f-avatar" value="${s?.avatar || '01'}"></div>
      </div>
      <div class="form-grid">
        <div class="form-row"><label>Avatar BG (Tailwind)</label><input id="f-bg" value="${s?.avatar_bg || 'bg-[#e5a000]'}"></div>
        <div class="form-row"><label>Product Price</label><input id="f-price" type="number" value="${s?.product_price || 499}"></div>
      </div>
      <div class="form-actions"><button class="btn btn-ghost" onclick="closeModal()">Cancel</button><button class="btn btn-primary" onclick="saveSharkStore(${id || 'null'})">${s ? 'Update' : 'Create'}</button></div>`);
  };

  window.saveSharkStore = async function (id) {
    const v = [$('#f-name').value.trim(), $('#f-short').value.trim(), $('#f-avatar').value.trim(), $('#f-bg').value.trim(), +$('#f-price').value];
    if (!v[0]) { toast('Store name is required', false); return; }
    try {
      if (id) await db.execute("UPDATE sharkship_stores SET name=?,short_name=?,avatar=?,avatar_bg=?,product_price=? WHERE id=?", [...v, id]);
      else await db.execute("INSERT INTO sharkship_stores (name,short_name,avatar,avatar_bg,product_price) VALUES (?,?,?,?,?)", v);
      closeModal(); toast(id ? 'Store updated' : 'Store created'); await loadAll();
    } catch (e) { toast('Error: ' + e.message, false); }
  };

  window.deleteSharkStore = async function (id) {
    if (!confirm('Delete this store and all its period data?')) return;
    try {
      await db.execute("DELETE FROM sharkship_periods WHERE store_id=?", [id]);
      await db.execute("DELETE FROM sharkship_stores WHERE id=?", [id]);
      toast('Store deleted'); await loadAll();
    } catch (e) { toast('Error: ' + e.message, false); }
  };

  /* ═══════════════════════════════════════════════
     SHARKSHIP CLONE — PERIODS
     ═══════════════════════════════════════════════ */
  function renderSharkshipPeriods() {
    const html = `
      <div class="page-header"><h1>Sharkship Periods</h1><button class="btn btn-primary" onclick="showPeriodForm()">+ Add Period</button></div>
      <div class="card">
        <table><thead><tr><th>Store</th><th>Period</th><th>Orders</th><th>Revenue</th><th>Delivered</th><th>RTO</th><th>NDR Orders</th><th>Actions</th></tr></thead>
        <tbody>${data.sharkshipPeriods.length ? data.sharkshipPeriods.map(p => `<tr>
          <td><b>${p.store_name || '—'}</b></td>
          <td>${p.label} <span style="color:var(--muted);font-size:12px">(${p.period_key})</span></td>
          <td>${Number(p.total_orders).toLocaleString('en-IN')}</td>
          <td>${p.revenue}</td>
          <td>${Number(p.ship_delivered).toLocaleString('en-IN')}</td>
          <td>${Number(p.ship_rto).toLocaleString('en-IN')}</td>
          <td>${Number(p.ndr_order).toLocaleString('en-IN')}</td>
          <td><div class="row-actions"><button onclick="showPeriodForm(${p.id})">✏️</button><button onclick="deletePeriod(${p.id})">🗑️</button></div></td>
        </tr>`).join('') : '<tr><td colspan="8"><div class="empty-state">No periods yet.</div></td></tr>'}</tbody></table>
      </div>`;
    $('#main-content').innerHTML = html;
  }

  window.showPeriodForm = function (id) {
    const p = id ? data.sharkshipPeriods.find(x => x.id == id) : null;
    const storeOpts = data.sharkshipStores.map(s => `<option value="${s.id}" ${p && p.store_id == s.id ? 'selected' : ''}>${s.name}</option>`).join('');
    const periodOpts = ['today', '7days', '30days', '60days', '90days'].map(k => `<option value="${k}" ${p && p.period_key === k ? 'selected' : ''}>${k}</option>`).join('');
    openModal(`<h2>${p ? 'Edit' : 'Add'} Period Data</h2>
      <div class="form-grid">
        <div class="form-row"><label>Store *</label><select id="f-store">${storeOpts || '<option>No stores</option>'}</select></div>
        <div class="form-row"><label>Period Key *</label><select id="f-pkey">${periodOpts}</select></div>
      </div>
      <div class="form-grid">
        <div class="form-row"><label>Label</label><input id="f-label" value="${p?.label || 'Today'}"></div>
        <div class="form-row"><label>Date Range</label><input id="f-daterange" value="${p?.date_range || ''}"></div>
      </div>
      <div class="form-grid">
        <div class="form-row"><label>Total Orders</label><input id="f-orders" type="number" value="${p?.total_orders || 0}"></div>
        <div class="form-row"><label>Revenue</label><input id="f-revenue" value="${p?.revenue || '₹ 0'}"></div>
      </div>
      <div class="form-grid">
        <div class="form-row"><label>Growth Revenue</label><input id="f-grev" value="${p?.growth_revenue || '+0%'}"></div>
        <div class="form-row"><label>Avg Shipping</label><input id="f-avgship" value="${p?.avg_shipping || '₹ 0'}"></div>
      </div>
      <div class="form-grid">
        <div class="form-row"><label>Min Shipping</label><input id="f-minship" value="${p?.min_shipping || 'Min: ₹0'}"></div>
        <div class="form-row"><label>Delivery Count</label><input id="f-delcount" type="number" value="${p?.delivery_count || 0}"></div>
      </div>
      <div class="form-row"><label>Growth Delivery</label><input id="f-gdel" value="${p?.growth_delivery || '0%'}"></div>
      <h3 style="margin:16px 0 8px;font-size:15px;color:var(--blue)">Shipments</h3>
      <div class="form-grid-3">
        <div class="form-row"><label>To Process</label><input id="f-sp" type="number" value="${p?.ship_to_process || 0}"></div>
        <div class="form-row"><label>Ready to Ship</label><input id="f-sr" type="number" value="${p?.ship_ready || 0}"></div>
        <div class="form-row"><label>In Transit</label><input id="f-st" type="number" value="${p?.ship_in_transit || 0}"></div>
      </div>
      <div class="form-grid-3">
        <div class="form-row"><label>Out for Delivery</label><input id="f-so" type="number" value="${p?.ship_out_for_delivery || 0}"></div>
        <div class="form-row"><label>Delivered</label><input id="f-sd" type="number" value="${p?.ship_delivered || 0}"></div>
        <div class="form-row"><label>RTO</label><input id="f-srto" type="number" value="${p?.ship_rto || 0}"></div>
      </div>
      <h3 style="margin:16px 0 8px;font-size:15px;color:var(--blue)">NDR</h3>
      <div class="form-grid">
        <div class="form-row"><label>Orders</label><input id="f-no" type="number" value="${p?.ndr_order || 0}"></div>
        <div class="form-row"><label>Reattempted</label><input id="f-nr" type="number" value="${p?.ndr_reattempted || 0}"></div>
      </div>
      <div class="form-grid">
        <div class="form-row"><label>Delivered</label><input id="f-nd" type="number" value="${p?.ndr_delivered || 0}"></div>
        <div class="form-row"><label>Returned</label><input id="f-nret" type="number" value="${p?.ndr_returned || 0}"></div>
      </div>
      <h3 style="margin:16px 0 8px;font-size:15px;color:var(--blue)">Courier</h3>
      <div class="form-grid">
        <div class="form-row"><label>Total</label><input id="f-ct" type="number" value="${p?.courier_total || 0}"></div>
        <div class="form-row"><label>Delivered</label><input id="f-cd" type="number" value="${p?.courier_delivered || 0}"></div>
      </div>
      <div class="form-grid-3">
        <div class="form-row"><label>Returned</label><input id="f-cr" type="number" value="${p?.courier_returned || 0}"></div>
        <div class="form-row"><label>Delivery %</label><input id="f-cp" value="${p?.courier_delivery_percent || '0%'}"></div>
        <div class="form-row"><label>In Transit</label><input id="f-ci" type="number" value="${p?.courier_in_transit || 0}"></div>
      </div>
      <div class="form-actions"><button class="btn btn-ghost" onclick="closeModal()">Cancel</button><button class="btn btn-primary" onclick="savePeriod(${id || 'null'})">${p ? 'Update' : 'Create'}</button></div>`);
  };

  window.savePeriod = async function (id) {
    const v = [
      +$('#f-store').value, $('#f-pkey').value, $('#f-label').value.trim(), $('#f-daterange').value.trim(),
      +$('#f-orders').value, $('#f-revenue').value.trim(), $('#f-grev').value.trim(),
      $('#f-avgship').value.trim(), $('#f-minship').value.trim(), +$('#f-delcount').value, $('#f-gdel').value.trim(),
      +$('#f-sp').value, +$('#f-sr').value, +$('#f-st').value, +$('#f-so').value, +$('#f-sd').value, +$('#f-srto').value,
      +$('#f-no').value, +$('#f-nr').value, +$('#f-nd').value, +$('#f-nret').value,
      +$('#f-ct').value, +$('#f-cd').value, +$('#f-cr').value, $('#f-cp').value.trim(), +$('#f-ci').value
    ];
    try {
      const cols = 'store_id,period_key,label,date_range,total_orders,revenue,growth_revenue,avg_shipping,min_shipping,delivery_count,growth_delivery,ship_to_process,ship_ready,ship_in_transit,ship_out_for_delivery,ship_delivered,ship_rto,ndr_order,ndr_reattempted,ndr_delivered,ndr_returned,courier_total,courier_delivered,courier_returned,courier_delivery_percent,courier_in_transit';
      if (id) {
        const sets = cols.split(',').map(c => c + '=?').join(',');
        await db.execute(`UPDATE sharkship_periods SET ${sets} WHERE id=?`, [...v, id]);
      } else {
        const qs = v.map(() => '?').join(',');
        await db.execute(`INSERT INTO sharkship_periods (${cols}) VALUES (${qs})`, v);
      }
      closeModal(); toast(id ? 'Period updated' : 'Period created'); await loadAll();
    } catch (e) { toast('Error: ' + e.message, false); }
  };

  window.deletePeriod = async function (id) {
    if (!confirm('Delete this period data?')) return;
    try { await db.execute("DELETE FROM sharkship_periods WHERE id=?", [id]); toast('Deleted'); await loadAll(); } catch (e) { toast('Error: ' + e.message, false); }
  };

  /* ═══════════════════════════════════════════════
     DROPDASH CLONE — SHIPMENTS
     ═══════════════════════════════════════════════ */
  function renderDropdashShipments() {
    const stores = [...new Set(data.dropdashShipments.map(s => s.store_name).filter(Boolean))].sort();
    const statuses = ['Pickups', 'In-Transit', 'Out For Delivery', 'Delivered', 'RTO', 'Cancelled'];
    const storeOpts = stores.map(st => `<option value="${st}" ${dropdashStoreFilter === st ? 'selected' : ''}>${st}</option>`).join('');
    const statusOpts = statuses.map(st => `<option value="${st}" ${dropdashStatusFilter === st ? 'selected' : ''}>${st}</option>`).join('');

    const filtered = data.dropdashShipments.filter(o => {
      if (dropdashStoreFilter !== 'all' && o.store_name !== dropdashStoreFilter) return false;
      if (dropdashStatusFilter !== 'all' && o.status !== dropdashStatusFilter) return false;
      return true;
    });

    const html = `
      <div class="page-header">
        <h1>Dropdash Shipments</h1>
        <div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap">
          <select onchange="window._setDropdashStoreFilter(this.value)" style="padding:8px 12px;border-radius:8px;border:1px solid var(--border);background:var(--input-bg);color:var(--text);font-size:13px">
            <option value="all">All Stores (${stores.length})</option>
            ${storeOpts}
          </select>
          <select onchange="window._setDropdashStatusFilter(this.value)" style="padding:8px 12px;border-radius:8px;border:1px solid var(--border);background:var(--input-bg);color:var(--text);font-size:13px">
            <option value="all">All Statuses (${data.dropdashShipments.length})</option>
            ${statusOpts}
          </select>
          <button class="btn btn-ghost" onclick="showBulkDropdashForm()">⚡ Bulk Generate</button>
          <button class="btn btn-primary" onclick="showDropdashShipmentForm()">+ Add Shipment</button>
        </div>
      </div>
      <div class="stats">
        <div class="stat"><div class="stat-label">Showing Shipments</div><div class="stat-value">${filtered.length}</div></div>
        <div class="stat"><div class="stat-label">Total DB Shipments</div><div class="stat-value">${data.dropdashShipments.length}</div></div>
        <div class="stat"><div class="stat-label">Delivered</div><div class="stat-value">${filtered.filter(o => o.status === 'Delivered').length}</div></div>
        <div class="stat"><div class="stat-label">Pickups / Transit</div><div class="stat-value">${filtered.filter(o => o.status === 'Pickups' || o.status === 'In-Transit' || o.status === 'Out For Delivery').length}</div></div>
      </div>
      <div class="card">
        <div class="card-head"><span>Shipments (showing latest 200)</span></div>
        ${filtered.length === 0 ? '<div class="empty-state">No shipments yet. Click "+ Add Shipment" or "⚡ Bulk Generate".</div>' : `
        <table><thead><tr><th>Order ID</th><th>Store</th><th>Date</th><th>Customer</th><th>Phone</th><th>AWB</th><th>Price</th><th>Payment</th><th>Status</th><th>Actions</th></tr></thead><tbody>
          ${filtered.slice(0, 200).map(o => `<tr>
            <td><strong>#${o.order_id}</strong></td>
            <td>${o.store_name || '—'}</td>
            <td>${o.order_date || '—'}</td>
            <td>${o.customer_name || '—'}</td>
            <td>${o.phone || '—'}</td>
            <td style="color:var(--muted)">${o.awb_no || '—'}</td>
            <td class="inr">${o.price || '₹ 0.00'}</td>
            <td>${o.payment || 'COD'}</td>
            <td><span class="badge ${o.status === 'Delivered' ? 'badge-active' : 'badge-off'}">${o.status}</span></td>
            <td class="row-actions">
              <button onclick="showDropdashShipmentForm(${o.id})" title="Edit">✏️</button>
              <button onclick="deleteDropdashShipment(${o.id})" title="Delete">🗑️</button>
            </td>
          </tr>`).join('')}
        </tbody></table>`}
      </div>`;
    $('#main-content').innerHTML = html;
  }

  window._setDropdashStoreFilter = function (v) { dropdashStoreFilter = v; renderDropdashShipments(); };
  window._setDropdashStatusFilter = function (v) { dropdashStatusFilter = v; renderDropdashShipments(); };

  window.showDropdashShipmentForm = function (id) {
    const o = id ? data.dropdashShipments.find(x => x.id == id) : null;
    const defaultStore = o?.store_name || (dropdashStoreFilter !== 'all' ? dropdashStoreFilter : 'Dropdash Prime');
    const defaultStatus = o?.status || (dropdashStatusFilter !== 'all' ? dropdashStatusFilter : 'Delivered');
    const statuses = ['Pickups', 'In-Transit', 'Out For Delivery', 'Delivered', 'RTO', 'Cancelled'];
    openModal(`<h2>${o ? 'Edit' : 'Add'} Dropdash Shipment</h2>
      <div class="form-grid-3">
        <div class="form-row"><label>Order ID *</label><input id="f-doid" value="${o?.order_id || ''}" placeholder="1401"></div>
        <div class="form-row"><label>Sub Order ID</label><input id="f-dsoid" value="${o?.sub_order_id || ''}" placeholder="1401-1"></div>
        <div class="form-row"><label>Store Name *</label><input id="f-dstore" value="${defaultStore}" placeholder="Dropdash Prime"></div>
      </div>
      <div class="form-grid-3">
        <div class="form-row"><label>Customer Name *</label><input id="f-dcust" value="${o?.customer_name || ''}" placeholder="Aarav Patel"></div>
        <div class="form-row"><label>Phone</label><input id="f-dphone" value="${o?.phone || ''}" placeholder="9876543210"></div>
        <div class="form-row"><label>AWB No</label><input id="f-dawb" value="${o?.awb_no || ''}" placeholder="7854422969200"></div>
      </div>
      <div class="form-grid-3">
        <div class="form-row"><label>Price</label><input id="f-dprice" value="${o?.price || '₹ 999.00'}"></div>
        <div class="form-row"><label>Payment</label><select id="f-dpay">
          <option value="COD" ${(o?.payment || 'COD') === 'COD' ? 'selected' : ''}>COD</option>
          <option value="Prepaid" ${o?.payment === 'Prepaid' ? 'selected' : ''}>Prepaid</option>
        </select></div>
        <div class="form-row"><label>Status</label><select id="f-dstatus">
          ${statuses.map(s => `<option value="${s}" ${defaultStatus === s ? 'selected' : ''}>${s}</option>`).join('')}
        </select></div>
      </div>
      <div class="form-grid">
        <div class="form-row"><label>Order Date (DD-MM-YYYY)</label><input id="f-dodate" value="${o?.order_date || '30-11-2026'}"></div>
        <div class="form-row"><label>Shopify Order ID</label><input id="f-dshid" value="${o?.shopify_order_id || ''}" placeholder="7854422969200"></div>
      </div>
      <div class="form-actions"><button class="btn btn-ghost" onclick="closeModal()">Cancel</button><button class="btn btn-primary" onclick="saveDropdashShipment(${id || 'null'})">${o ? 'Update' : 'Create'}</button></div>`);
  };

  window.saveDropdashShipment = async function (id) {
    const orderId = $('#f-doid').value.trim();
    if (!orderId) { toast('Order ID is required', false); return; }
    const d = $('#f-dodate').value.trim() || '30-11-2026';
    const awb = $('#f-dawb').value.trim() || String(7854422900000 + Math.floor(Math.random() * 999999));
    const shid = $('#f-dshid').value.trim() || awb;
    const subId = $('#f-dsoid').value.trim() || `${orderId}-1`;
    const v = [
      orderId, subId, shid, awb, d, d, d, d,
      $('#f-dprice').value.trim(), $('#f-dpay').value,
      $('#f-dcust').value.trim(), $('#f-dphone').value.trim(),
      $('#f-dstore').value.trim(), $('#f-dstatus').value
    ];
    try {
      if (id) {
        await db.execute("UPDATE dropdash_shipments SET order_id=?,sub_order_id=?,shopify_order_id=?,awb_no=?,order_date=?,confirm_date=?,awb_date=?,pickup_date=?,price=?,payment=?,customer_name=?,phone=?,store_name=?,status=? WHERE id=?", [...v, id]);
      } else {
        await db.execute("INSERT INTO dropdash_shipments (order_id,sub_order_id,shopify_order_id,awb_no,order_date,confirm_date,awb_date,pickup_date,price,payment,customer_name,phone,store_name,status) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)", v);
      }
      closeModal(); toast(id ? 'Shipment updated' : 'Shipment created'); await loadAll();
    } catch (e) { toast('Error: ' + e.message, false); }
  };

  window.deleteDropdashShipment = async function (id) {
    if (!confirm('Delete this shipment?')) return;
    try { await db.execute("DELETE FROM dropdash_shipments WHERE id=?", [id]); toast('Deleted'); await loadAll(); } catch (e) { toast('Error: ' + e.message, false); }
  };

  window.showBulkDropdashForm = function () {
    const defaultStore = dropdashStoreFilter !== 'all' ? dropdashStoreFilter : 'Dropdash Prime';
    const defaultStatus = dropdashStatusFilter !== 'all' ? dropdashStatusFilter : 'Delivered';
    const statuses = ['Pickups', 'In-Transit', 'Out For Delivery', 'Delivered', 'RTO', 'Cancelled'];
    openModal(`<h2>Bulk Generate Dropdash Shipments</h2>
      <div class="form-grid">
        <div class="form-row"><label>Store Name *</label><input id="f-dbstore" value="${defaultStore}" placeholder="Dropdash Prime"></div>
        <div class="form-row"><label>Status</label><select id="f-dbstatus">
          ${statuses.map(s => `<option value="${s}" ${defaultStatus === s ? 'selected' : ''}>${s}</option>`).join('')}
        </select></div>
      </div>
      <div class="form-grid-3">
        <div class="form-row"><label>Count (1-200)</label><input id="f-dbcount" type="number" min="1" max="200" value="25"></div>
        <div class="form-row"><label>Starting Order #</label><input id="f-dbstart" type="number" value="1500"></div>
        <div class="form-row"><label>Price</label><input id="f-dbprice" value="₹ 999.00"></div>
      </div>
      <div class="form-grid">
        <div class="form-row"><label>Date (DD-MM-YYYY)</label><input id="f-dbdate" value="08-12-2026"></div>
        <div class="form-row"><label>Payment</label><select id="f-dbpay"><option value="COD">COD</option><option value="Prepaid">Prepaid</option></select></div>
      </div>
      <div class="form-actions"><button class="btn btn-ghost" onclick="closeModal()">Cancel</button><button class="btn btn-primary" onclick="runBulkDropdash()">Generate</button></div>`);
  };

  window.runBulkDropdash = async function () {
    const storeName = $('#f-dbstore').value.trim() || 'Dropdash Prime';
    const status = $('#f-dbstatus').value;
    const count = Math.min(200, Math.max(1, parseInt($('#f-dbcount').value, 10) || 10));
    const startNum = parseInt($('#f-dbstart').value, 10) || 1500;
    const price = $('#f-dbprice').value.trim() || '₹ 999.00';
    const d = $('#f-dbdate').value.trim() || '08-12-2026';
    const payment = $('#f-dbpay').value;
    const names = ['Aarav Patel', 'Priya Sharma', 'Rohan Verma', 'Sneha Iyer', 'Aditya Nair', 'Ananya Gupta', 'Vikram Singh', 'Neha Patel', 'Karan Johar', 'Pooja Mishra'];

    const stmts = [];
    for (let i = 0; i < count; i++) {
      const oid = String(startNum - i);
      const awb = String(7854423000000 + startNum - i);
      const cust = names[i % names.length];
      const phone = String(9810000000 + ((startNum - i) * 7919) % 89999999);
      stmts.push([
        `INSERT INTO dropdash_shipments (order_id,sub_order_id,shopify_order_id,awb_no,order_date,confirm_date,awb_date,pickup_date,price,payment,customer_name,phone,store_name,status) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
        [oid, `${oid}-1`, awb, awb, d, d, d, d, price, payment, cust, phone, storeName, status]
      ]);
    }
    try {
      for (let i = 0; i < stmts.length; i += 50) {
        await db.batch(stmts.slice(i, i + 50));
      }
      closeModal();
      toast(`Generated ${count} shipments for ${storeName}`);
      await loadAll();
    } catch (e) { toast('Error: ' + e.message, false); }
  };

  /* ═══════════════════════════════════════════════
     DROPDASH CLONE — ANALYTICS
     ═══════════════════════════════════════════════ */
  function renderDropdashAnalytics() {
    const html = `
      <div class="page-header"><h1>Dropdash Analytics</h1><button class="btn btn-primary" onclick="showDropdashAnalyticsForm()">+ Add Store Analytics</button></div>
      <div class="stats">
        <div class="stat"><div class="stat-label">Total Stores</div><div class="stat-value">${data.dropdashAnalytics.length}</div></div>
        <div class="stat"><div class="stat-label">Total Synced Orders</div><div class="stat-value">${data.dropdashAnalytics.reduce((s, a) => s + (parseInt(a.synced_orders) || 0), 0).toLocaleString('en-IN')}</div></div>
      </div>
      <div class="card">
        <table><thead><tr><th>Store Name</th><th>Synced Orders</th><th>Margin (₹)</th><th>Delivered %</th><th>RTO %</th><th>NDR %</th><th>Actions</th></tr></thead>
        <tbody>${data.dropdashAnalytics.length ? data.dropdashAnalytics.map(a => `<tr>
          <td><strong>${a.store_name}</strong></td>
          <td>${Number(a.synced_orders).toLocaleString('en-IN')}</td>
          <td class="inr">₹ ${a.margin}</td>
          <td><span class="badge badge-active">${a.delivered_pct}%</span></td>
          <td>${a.rto_pct}%</td>
          <td>${a.ndr_pct}%</td>
          <td class="row-actions">
            <button onclick="showDropdashAnalyticsForm(${a.id})" title="Edit">✏️</button>
            <button onclick="deleteDropdashAnalytics(${a.id})" title="Delete">🗑️</button>
          </td>
        </tr>`).join('') : '<tr><td colspan="7"><div class="empty-state">No Dropdash analytics yet.</div></td></tr>'}</tbody></table>
      </div>`;
    $('#main-content').innerHTML = html;
  }

  window.showDropdashAnalyticsForm = function (id) {
    const a = id ? data.dropdashAnalytics.find(x => x.id == id) : null;
    openModal(`<h2>${a ? 'Edit' : 'Add'} Dropdash Analytics</h2>
      <div class="form-row"><label>Store Name *</label><input id="f-daname" value="${a?.store_name || ''}" placeholder="DROPDASH 05"></div>
      <div class="form-grid">
        <div class="form-row"><label>Synced Orders</label><input id="f-daorders" type="number" value="${a?.synced_orders ?? 1000}"></div>
        <div class="form-row"><label>Margin (₹)</label><input id="f-damargin" type="number" step="0.01" value="${a?.margin ?? 250}"></div>
      </div>
      <div class="form-grid-3">
        <div class="form-row"><label>Delivered %</label><input id="f-dadel" type="number" step="0.1" value="${a?.delivered_pct ?? 75}"></div>
        <div class="form-row"><label>RTO %</label><input id="f-darto" type="number" step="0.1" value="${a?.rto_pct ?? 25}"></div>
        <div class="form-row"><label>NDR %</label><input id="f-dandr" type="number" step="0.1" value="${a?.ndr_pct ?? 10}"></div>
      </div>
      <div class="form-actions"><button class="btn btn-ghost" onclick="closeModal()">Cancel</button><button class="btn btn-primary" onclick="saveDropdashAnalytics(${id || 'null'})">${a ? 'Update' : 'Create'}</button></div>`);
  };

  window.saveDropdashAnalytics = async function (id) {
    const name = $('#f-daname').value.trim();
    if (!name) { toast('Store name is required', false); return; }
    const v = [name, +$('#f-daorders').value || 0, +$('#f-damargin').value || 0, +$('#f-dadel').value || 0, +$('#f-darto').value || 0, +$('#f-dandr').value || 0];
    try {
      if (id) await db.execute("UPDATE dropdash_analytics SET store_name=?,synced_orders=?,margin=?,delivered_pct=?,rto_pct=?,ndr_pct=? WHERE id=?", [...v, id]);
      else await db.execute("INSERT INTO dropdash_analytics (store_name,synced_orders,margin,delivered_pct,rto_pct,ndr_pct) VALUES (?,?,?,?,?,?)", v);
      closeModal(); toast(id ? 'Updated' : 'Created'); await loadAll();
    } catch (e) { toast('Error: ' + e.message, false); }
  };

  window.deleteDropdashAnalytics = async function (id) {
    if (!confirm('Delete this Dropdash analytics store?')) return;
    try { await db.execute("DELETE FROM dropdash_analytics WHERE id=?", [id]); toast('Deleted'); await loadAll(); } catch (e) { toast('Error: ' + e.message, false); }
  };

  /* ═══════════════════════════════════════════════
     CJ CLONE — ORDERS & PROFILE
     ═══════════════════════════════════════════════ */
  function renderCjOrders() {
    const orders = data.cjOrders || [];
    const html = `
      <div class="page-header"><h1>CJdropshipping Orders</h1><button class="btn btn-primary" onclick="showCjOrderForm()">+ Add CJ Order</button></div>
      <div class="card">
        <table>
          <thead><tr><th>Store Order #</th><th>CJ Order #</th><th>Store</th><th>Status</th><th>Product</th><th>Qty</th><th>Total ($)</th><th>Warehouse</th><th>Actions</th></tr></thead>
          <tbody>${orders.length ? orders.map(o => `<tr>
            <td><b>${o.store_order_no}</b></td>
            <td style="color:var(--muted)">${o.cj_order_no}</td>
            <td>${o.store_name}</td>
            <td><span class="badge badge-active">${o.status}</span></td>
            <td>${o.product_title}</td>
            <td>${o.quantity}</td>
            <td>$${Number(o.total_cost || 0).toFixed(2)}</td>
            <td>${o.warehouse}</td>
            <td><div class="row-actions"><button onclick="showCjOrderForm(${o.id})">✏️</button><button onclick="deleteCjOrder(${o.id})">🗑️</button></div></td>
          </tr>`).join('') : '<tr><td colspan="9"><div class="empty-state">No CJ orders yet.</div></td></tr>'}</tbody>
        </table>
      </div>`;
    $('#main-content').innerHTML = html;
  }

  window.showCjOrderForm = function (id) {
    const o = id ? (data.cjOrders || []).find(x => x.id == id) : null;
    const statuses = ['imported', 'orders_picking', 'awaiting_payment', 'pending', 'processing', 'dispatched', 'completed', 'closed', 'abnormal', 'trash'];
    openModal(`<h2>${o ? 'Edit' : 'Add'} CJ Order</h2>
      <div class="form-grid">
        <div class="form-row"><label>Store Order No *</label><input id="f-cj-sno" value="${o?.store_order_no || '#' + Math.floor(10600 + Math.random()*900)}"></div>
        <div class="form-row"><label>Status *</label><select id="f-cj-status">${statuses.map(s => `<option value="${s}" ${(o?.status || 'imported') === s ? 'selected' : ''}>${s}</option>`).join('')}</select></div>
      </div>
      <div class="form-grid">
        <div class="form-row"><label>Store Name</label><input id="f-cj-store" value="${o?.store_name || 'ApexGoods US'}"></div>
        <div class="form-row"><label>Warehouse</label><select id="f-cj-wh"><option ${o?.warehouse === 'US Warehouse' ? 'selected' : ''}>US Warehouse</option><option ${o?.warehouse === 'China Warehouse' ? 'selected' : ''}>China Warehouse</option></select></div>
      </div>
      <div class="form-row"><label>Product Title *</label><input id="f-cj-title" value="${o?.product_title || 'Magnetic Wireless 3-in-1 Fast Charging Station Foldable'}"></div>
      <div class="form-grid-3">
        <div class="form-row"><label>Qty</label><input id="f-cj-qty" type="number" min="1" value="${o?.quantity || 1}"></div>
        <div class="form-row"><label>Product Cost ($)</label><input id="f-cj-pcost" type="number" step="0.01" value="${o?.product_cost ?? 14.85}"></div>
        <div class="form-row"><label>Shipping ($)</label><input id="f-cj-scost" type="number" step="0.01" value="${o?.shipping_cost ?? 5.40}"></div>
      </div>
      <div class="form-grid">
        <div class="form-row"><label>Customer Name</label><input id="f-cj-cust" value="${o?.customer_name || 'Alex Morgan'}"></div>
        <div class="form-row"><label>Country</label><input id="f-cj-country" value="${o?.country || 'United States'}"></div>
      </div>
      <div class="form-actions">
        <button class="btn btn-ghost" onclick="closeModal()">Cancel</button>
        <button class="btn btn-primary" onclick="saveCjOrder(${o ? o.id : 'null'})">Save</button>
      </div>`);
  };

  window.saveCjOrder = async function (id) {
    const sno = $('#f-cj-sno').value.trim();
    const status = $('#f-cj-status').value;
    const store = $('#f-cj-store').value.trim();
    const wh = $('#f-cj-wh').value;
    const title = $('#f-cj-title').value.trim();
    const qty = Math.max(1, parseInt($('#f-cj-qty').value, 10) || 1);
    const pcost = parseFloat($('#f-cj-pcost').value) || 0;
    const scost = parseFloat($('#f-cj-scost').value) || 0;
    const total = Number((pcost * qty + scost).toFixed(2));
    const cust = $('#f-cj-cust').value.trim();
    const country = $('#f-cj-country').value.trim();
    if (!sno || !title) return toast('Order # and Product Title required', false);

    if (id) {
      await db.execute(
        `UPDATE cj_orders SET store_order_no=?, status=?, store_name=?, warehouse=?, product_title=?, quantity=?, product_cost=?, shipping_cost=?, total_cost=?, customer_name=?, country=? WHERE id=?`,
        [sno, status, store, wh, title, qty, pcost, scost, total, cust, country, id]
      );
    } else {
      const nowStr = new Date().toISOString().replace('T', ' ').slice(0, 19);
      const cjNo = 'CJ' + Date.now().toString().slice(-12);
      await db.execute(
        `INSERT INTO cj_orders (store_order_no, cj_order_no, store_id, store_name, status, sub_status, your_order_time, cj_time, product_title, variant_sku, product_image, quantity, product_cost, shipping_cost, total_cost, warehouse, country, customer_name) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
        [sno, cjNo, 1, store, status, 'orders', nowStr, nowStr, title, 'CJ-SKU-1001', '/images/prod-charger.png', qty, pcost, scost, total, wh, country, cust]
      );
    }
    closeModal(); toast('CJ Order saved'); await loadAll();
  };

  window.deleteCjOrder = async function (id) {
    if (!confirm('Delete this CJ order?')) return;
    await db.execute("DELETE FROM cj_orders WHERE id=?", [id]);
    toast('Deleted'); await loadAll();
  };

  function renderCjProfile() {
    const p = (data.cjProfile && data.cjProfile[0]) || { username: 'nishant', cj_id: 'CJ5247062', level: 'LV1', wallet_balance: 0, points: 0, cj_skills: 5, ai_credits: 0 };
    $('#main-content').innerHTML = `
      <div class="page-header"><h1>CJdropshipping Profile &amp; Wallet</h1></div>
      <div class="card" style="padding:24px;max-width:640px">
        <div class="form-grid">
          <div class="form-row"><label>Username</label><input id="f-cjp-user" value="${p.username}"></div>
          <div class="form-row"><label>CJ ID</label><input id="f-cjp-id" value="${p.cj_id}"></div>
        </div>
        <div class="form-grid-3">
          <div class="form-row"><label>Level</label><input id="f-cjp-lvl" value="${p.level}"></div>
          <div class="form-row"><label>Wallet ($)</label><input id="f-cjp-wallet" type="number" step="0.01" value="${p.wallet_balance}"></div>
          <div class="form-row"><label>Points</label><input id="f-cjp-pts" type="number" value="${p.points}"></div>
        </div>
        <div class="form-grid">
          <div class="form-row"><label>CJ Skills</label><input id="f-cjp-skills" type="number" value="${p.cj_skills}"></div>
          <div class="form-row"><label>AI Credits</label><input id="f-cjp-ai" type="number" value="${p.ai_credits}"></div>
        </div>
        <div class="form-actions"><button class="btn btn-primary" onclick="saveCjProfile(${p.id || 1})">Save CJ Profile</button></div>
      </div>`;
  }

  window.saveCjProfile = async function (id) {
    await db.execute(
      `UPDATE cj_user_profile SET username=?, cj_id=?, level=?, wallet_balance=?, points=?, cj_skills=?, ai_credits=? WHERE id=?`,
      [$('#f-cjp-user').value.trim(), $('#f-cjp-id').value.trim(), $('#f-cjp-lvl').value.trim(), parseFloat($('#f-cjp-wallet').value) || 0, parseInt($('#f-cjp-pts').value, 10) || 0, parseInt($('#f-cjp-skills').value, 10) || 0, parseInt($('#f-cjp-ai').value, 10) || 0, id]
    );
    toast('CJ Profile saved'); await loadAll();
  };

  /* ── Init ──────────────────────────────────── */
  window.closeModal = closeModal;
  connect();
})();
