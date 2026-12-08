/* ── Turso HTTP API wrapper ─────────────────────────────────
   In production (Vercel): calls /api/query proxy (token stays server-side).
   In local dev: calls Turso directly using config.js credentials.          */

class TursoDB {
  constructor(url, token) {
    this.directUrl = url.replace('libsql://', 'https://') + '/v2/pipeline';
    this.token = token;
    // Use /api/query proxy unless explicit local credentials are set in config.js
    const isLocal = location.hostname === 'localhost' || location.hostname === '127.0.0.1' || location.hostname.endsWith('.local');
    const hasCreds = url && url !== 'proxy' && token && token !== 'proxy';
    this.useProxy = !(isLocal && hasCreds);
    this.proxyUrl = '/api/query';
  }

  async _fetch(body) {
    if (this.useProxy) {
      const res = await fetch(this.proxyUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
      });
      if (!res.ok) throw new Error(`API error ${res.status}: ${await res.text()}`);
      return res.json();
    }
    // Local dev — call Turso directly
    const res = await fetch(this.directUrl, {
      method: 'POST',
      headers: { 'Authorization': `Bearer ${this.token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    });
    if (!res.ok) throw new Error(`Turso error ${res.status}: ${await res.text()}`);
    return res.json();
  }

  async execute(sql, args = []) {
    const body = {
      requests: [
        { type: 'execute', stmt: { sql, args: args.map(a => ({ type: typeof a === 'number' ? 'integer' : 'text', value: String(a) })) } },
        { type: 'close' }
      ]
    };
    const json = await this._fetch(body);
    const result = json.results?.[0]?.response?.result;
    if (!result) return [];
    const cols = result.cols.map(c => c.name);
    return (result.rows || []).map(row => {
      const obj = {};
      row.forEach((cell, i) => { obj[cols[i]] = cell.value; });
      return obj;
    });
  }

  async batch(statements) {
    const requests = statements.map(([sql, args = []]) => ({
      type: 'execute',
      stmt: { sql, args: args.map(a => ({ type: typeof a === 'number' ? 'integer' : a === null ? 'null' : 'text', value: a === null ? null : String(a) })) }
    }));
    requests.push({ type: 'close' });
    return this._fetch({ requests });
  }
}
