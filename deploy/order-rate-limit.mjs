import { chmodSync, mkdirSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { dirname } from 'node:path';
import { createHash, randomBytes } from 'node:crypto';

// SQLite transactions serialize limits across overlapping deployments on one host.
// The database and its WAL must live on the same durable local volume.
// No request bodies, names or phone numbers are stored. Client addresses are salted.
export class OrderRateLimiter {
  constructor(file, { peerMinute = 15, peerHour = 120, globalMinute = 30, globalHour = 300 } = {}) {
    this.file = file;
    this.limits = { peerMinute, peerHour, globalMinute, globalHour };
    mkdirSync(dirname(file), { recursive: true, mode: 0o700 });
    try {
      this.database = new DatabaseSync(file);
      chmodSync(file, 0o600);
      this.database.exec('PRAGMA journal_mode = WAL; PRAGMA synchronous = FULL; PRAGMA busy_timeout = 1000; CREATE TABLE IF NOT EXISTS rate_state (id INTEGER PRIMARY KEY CHECK (id = 1), state TEXT NOT NULL)');
      const initial = { salt: randomBytes(32).toString('hex'), minute: { window: -1, total: 0, peers: {} }, hour: { window: -1, total: 0, peers: {} } };
      this.database.prepare('INSERT OR IGNORE INTO rate_state (id,state) VALUES (1,?)').run(JSON.stringify(initial));
      this.state = JSON.parse(this.database.prepare('SELECT state FROM rate_state WHERE id=1').get().state);
      const validWindow = (v) => v && Number.isInteger(v.window) && Number.isInteger(v.total) && v.total >= 0 &&
        v.peers && typeof v.peers === 'object' && !Array.isArray(v.peers) &&
        Object.entries(v.peers).every(([k,n]) => /^[0-9a-f]{64}$/.test(k) && Number.isInteger(n) && n >= 0);
      if (!/^[0-9a-f]{64}$/.test(this.state.salt) || !validWindow(this.state.minute) || !validWindow(this.state.hour)) throw Error('Invalid limit state');
    } catch {
      this.database?.close();
      throw Error('Cannot load order limit state');
    }
  }
  close() { this.database.close(); }
  save() { this.database.prepare('UPDATE rate_state SET state=? WHERE id=1').run(JSON.stringify(this.state)); }
  consume(address, now = Date.now()) {
    this.database.exec('BEGIN IMMEDIATE');
    try {
    this.state = JSON.parse(this.database.prepare('SELECT state FROM rate_state WHERE id=1').get().state);
    const key = createHash('sha256').update(this.state.salt).update(address || 'unknown').digest('hex');
    const windows = [['minute', 60_000], ['hour', 3_600_000]];
    let retryAfter = 0;
    for (const [name, size] of windows) {
      const window = Math.floor(now / size);
      if (this.state[name].window !== window) this.state[name] = { window, total: 0, peers: {} };
      const state = this.state[name];
      const suffix = name === 'minute' ? 'Minute' : 'Hour';
      if (state.total >= this.limits[`global${suffix}`] || (state.peers[key] || 0) >= this.limits[`peer${suffix}`]) {
        retryAfter = Math.max(retryAfter, Math.ceil(((window + 1) * size - now) / 1000));
      }
    }
    if (retryAfter) { this.database.exec('COMMIT'); return { allowed: false, retryAfter }; }
    for (const [name] of windows) {
      this.state[name].total++;
      this.state[name].peers[key] = (this.state[name].peers[key] || 0) + 1;
    }
    // Fail closed if persistence fails: caller returns 503 without writing an order.
    this.save();
    this.database.exec('COMMIT');
    return { allowed: true, retryAfter: 0 };
    } catch (error) { this.database.exec('ROLLBACK'); throw error; }
  }
}
