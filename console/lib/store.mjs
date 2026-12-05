import path from 'node:path';
import { promises as fs } from 'node:fs';
import { appendNdjson, readJson, readNdjson, writeJson, token, sha256, ageSeconds } from './util.mjs';

const MAX_HISTORY = 7200;
const MAX_INCIDENTS = 240;
const MAX_AUDIT = 600;
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export class Store {
  constructor(dataDir, legacyDir = '') {
    this.dataDir = dataDir;
    this.legacyDir = legacyDir;
    this.history = [];
    this.incidents = [];
    this.audit = [];
    this.sessions = new Map();
    this.states = new Map();
    this.lastSampleAt = 0;
    this.historyWrites = 0;
    this.writeQueue = Promise.resolve();
  }

  file(name) { return path.join(this.dataDir, name); }

  async init() {
    await fs.mkdir(this.dataDir, { recursive: true, mode: 0o700 });
    this.history = (await readNdjson(this.file('history.ndjson'), MAX_HISTORY))
      .filter((row) => Number.isFinite(row?.t) && Number.isFinite(row?.cpu) && Number.isFinite(row?.mem));
    this.incidents = await readNdjson(this.file('incidents.ndjson'), MAX_INCIDENTS);
    this.audit = await readNdjson(this.file('audit.ndjson'), MAX_AUDIT);

    if (!this.history.length && this.legacyDir) {
      const legacy = await readNdjson(path.join(this.legacyDir, 'history.ndjson'), MAX_HISTORY);
      this.history = legacy.filter((row) => Number.isFinite(row?.t) && Number.isFinite(row?.cpu));
      await this.rewriteHistory();
    }
    if (!this.incidents.length && this.legacyDir) {
      this.incidents = await readNdjson(path.join(this.legacyDir, 'incidents.ndjson'), MAX_INCIDENTS);
      await this.rewriteIncidents();
    }
    if (!this.audit.length && this.legacyDir) {
      this.audit = await readNdjson(path.join(this.legacyDir, 'audit.ndjson'), MAX_AUDIT);
      await this.rewriteAudit();
    }

    const stored = await readJson(this.file('sessions.json'), { sessions: [] });
    const now = Date.now();
    for (const session of Array.isArray(stored?.sessions) ? stored.sessions : []) {
      if (session?.id && Number(session.exp) > now) this.sessions.set(session.id, session);
    }
    await this.persistSessions();
  }

  async rewriteHistory() {
    const text = this.history.slice(-MAX_HISTORY).map((row) => JSON.stringify(row)).join('\n');
    await fs.writeFile(this.file('history.ndjson'), text ? `${text}\n` : '');
  }

  async rewriteIncidents() {
    const text = this.incidents.slice(-MAX_INCIDENTS).map((row) => JSON.stringify(row)).join('\n');
    await fs.writeFile(this.file('incidents.ndjson'), text ? `${text}\n` : '');
  }

  async rewriteAudit() {
    const text = this.audit.slice(-MAX_AUDIT).map((row) => JSON.stringify(row)).join('\n');
    await fs.writeFile(this.file('audit.ndjson'), text ? `${text}\n` : '');
  }

  addSample(sample) {
    const now = Date.now();
    if (now - this.lastSampleAt < 25000) return;
    this.lastSampleAt = now;
    const row = {
      t: now,
      cpu: Math.round(sample.cpu * 10) / 10,
      mem: Math.round(sample.mem * 10) / 10,
      disk: Math.round(sample.disk * 10) / 10,
      rx: Math.round(sample.rx || 0),
      tx: Math.round(sample.tx || 0),
      services: sample.services || 0,
      down: sample.down || 0
    };
    this.history.push(row);
    if (this.history.length > MAX_HISTORY) this.history.splice(0, this.history.length - MAX_HISTORY);
    this.enqueue(() => appendNdjson(this.file('history.ndjson'), row));
    this.historyWrites += 1;
    if (this.historyWrites % 240 === 0) this.enqueue(() => this.rewriteHistory());
  }

  historyFor(hours = 24) {
    const since = Date.now() - Math.max(1, Math.min(72, hours)) * 3600 * 1000;
    return this.history.filter((row) => row.t >= since);
  }

  observeComponents(components) {
    const now = Date.now();
    let changed = false;
    for (const component of components) {
      const previous = this.states.get(component.id);
      this.states.set(component.id, component.state);
      if (!previous || previous === component.state) continue;
      const incident = {
        t: now,
        id: component.id,
        label: component.label,
        from: previous,
        to: component.state,
        detail: component.detail || ''
      };
      this.incidents.push(incident);
      if (this.incidents.length > MAX_INCIDENTS) this.incidents.splice(0, this.incidents.length - MAX_INCIDENTS);
      this.enqueue(() => appendNdjson(this.file('incidents.ndjson'), incident));
      changed = true;
    }
    return changed;
  }

  recentIncidents(limit = 12) {
    return this.incidents.slice(-limit).reverse();
  }

  activeProblems(components) {
    return components.filter((component) => component.state !== 'ok');
  }

  enqueue(task) {
    this.writeQueue = this.writeQueue.then(task).catch((error) => {
      console.error('[store] tulis gagal:', error.message);
    });
    return this.writeQueue;
  }

  async flush() { await this.writeQueue; }

  async createSession(ip, userAgent) {
    const raw = token(32);
    const id = sha256(raw);
    const now = Date.now();
    const session = { id, created: now, last: now, exp: now + SESSION_TTL_MS, ip, ua: String(userAgent || '').slice(0, 180) };
    this.sessions.set(id, session);
    await this.persistSessions();
    return { raw, session };
  }

  getSession(raw) {
    if (!raw) return null;
    const id = sha256(raw);
    const session = this.sessions.get(id);
    if (!session || session.exp <= Date.now()) {
      if (session) this.sessions.delete(id);
      return null;
    }
    session.last = Date.now();
    return { ...session, tokenId: id };
  }

  revokeSession(raw) {
    if (!raw) return false;
    const removed = this.sessions.delete(sha256(raw));
    if (removed) this.enqueue(() => this.persistSessions());
    return removed;
  }

  revokeOtherSessions(keepRaw) {
    const keep = sha256(keepRaw || '');
    let removed = 0;
    for (const id of [...this.sessions.keys()]) {
      if (id !== keep) { this.sessions.delete(id); removed += 1; }
    }
    if (removed) this.enqueue(() => this.persistSessions());
    return removed;
  }

  listSessions(currentRaw) {
    const current = sha256(currentRaw || '');
    return [...this.sessions.values()]
      .filter((session) => session.exp > Date.now())
      .sort((a, b) => b.last - a.last)
      .map((session) => ({
        id: session.id.slice(0, 10),
        created: session.created,
        last: session.last,
        expires: session.exp,
        ip: session.ip || 'lokal',
        ua: session.ua || 'peramban',
        current: session.id === current,
        ageSec: ageSeconds(session.created)
      }));
  }

  async persistSessions() {
    const sessions = [...this.sessions.values()].filter((session) => session.exp > Date.now());
    await writeJson(this.file('sessions.json'), { sessions });
  }

  auditEvent(action, detail, ip) {
    const event = { t: new Date().toISOString(), ip: ip || 'lokal', action, detail: String(detail || '').slice(0, 500) };
    this.audit.push(event);
    if (this.audit.length > MAX_AUDIT) this.audit.splice(0, this.audit.length - MAX_AUDIT);
    this.enqueue(() => appendNdjson(this.file('audit.ndjson'), event));
    return event;
  }

  recentAudit(limit = 40) {
    return this.audit.slice(-limit).reverse();
  }
}
