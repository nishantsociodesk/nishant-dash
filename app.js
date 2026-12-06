(function () {
  'use strict';

  /* ── State ─────────────────────────────────── */
  let db = null, connected = false;
  let page = 'accounts';
  let data = { accounts: [], campaigns: [], adsets: [], ads: [] };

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
    if (IS_LOCAL && (!TURSO_URL || !TURSO_TOKEN)) {
      $('#conn-text').textContent = 'No credentials in config.js';
      return;
    }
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
      updateCounts();
      renderPage();
    } catch (e) { toast('Load failed: ' + e.message, false); }
  }

  function updateCounts() {
    $('#count-accounts').textContent = data.accounts.length;
    $('#count-campaigns').textContent = data.campaigns.length;
    $('#count-adsets').textContent = data.adsets.length;
    $('#count-ads').textContent = data.ads.length;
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
    const r = { accounts: renderAccounts, campaigns: renderCampaigns, adsets: renderAdsets, ads: renderAds };
    (r[page] || r.accounts)();
  }

  /* ── ACCOUNTS ──────────────────────────────── */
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
        }).join('') : '<tr><td colspan="6"><div class="empty-state">No accounts yet. Click "+ Add Account" to get started.</div></td></tr>'}</tbody></table>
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
      // Delete children first (SQLite foreign keys may not cascade via HTTP)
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

  /* ── CAMPAIGNS ─────────────────────────────── */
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

  /* ── AD SETS ───────────────────────────────── */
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

  /* ── ADS ───────────────────────────────────── */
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

  /* ── Init ──────────────────────────────────── */
  window.closeModal = closeModal;
  connect();
})();
