// ─────────────────────────────────────────────────────────────
// One-time data migration kallax.abpq.cc → kubik.abpq.cc.
//
// The app used to live on https://kallax.abpq.cc; it is now Kubik on
// https://kubik.abpq.cc. localStorage is per origin, so local projects,
// components, the working document and preferences stayed behind on the old
// host. On the first launch on the new host (before any module reads
// localStorage — see boot.ts), a hidden iframe loads
// https://kallax.abpq.cc/migrate.html (public/migrate.html), which answers one
// postMessage with every `kallax-designer:*` entry of its localStorage. Both
// hosts are same-site (abpq.cc), so the framed page sees its real,
// unpartitioned storage.
//
// Rules: a key is only written when absent here (never overwritten); list
// entries (projects index, components, "already imported" id lists) are
// merged by id. Then the flag below is set, whatever happened (timeout,
// error, nothing to import), so it runs once.
//
// Storage keys keep their historical `kallax-designer:` prefix on purpose:
// they are internal, and renaming them would lose every user's data.
//
// Keep this module free of app imports: it runs in the tiny boot chunk.
// ─────────────────────────────────────────────────────────────

const PREFIX = 'kallax-designer:';
const FLAG = `${PREFIX}migrated-from-kallax`;
const LS_DEBUG = `${PREFIX}debug`;
/** Test hook (only with `kallax-designer:debug` = '1'): origin serving migrate.html, e.g. http://localhost:4201. */
const LS_DEBUG_FROM = `${PREFIX}debug-migrate-from`;

export const NEW_ORIGIN = 'https://kubik.abpq.cc';
export const OLD_ORIGIN = 'https://kallax.abpq.cc';
const TIMEOUT_MS = 2500;
/** Query parameter of the iframe URL (lets boot.ts recognise a migration frame that was redirected to the app). */
export const MIGRATE_QUERY = 'kubik-migrate';

/** Never copied from the old host: debug hooks, this migration's own flag, and the
 *  signed-in hint (the session cookie is host-only: users sign in again here). */
const SKIP = new Set([FLAG, LS_DEBUG, LS_DEBUG_FROM, `${PREFIX}debug-migrate-to`, `${PREFIX}account-hint`]);
/** Keys whose import means "the user's projects came back" (→ toast). */
const isUserData = (k: string) =>
  k === `${PREFIX}doc` || k === `${PREFIX}projects` || k.startsWith(`${PREFIX}project:`) || k === `${PREFIX}components`;

export interface MigrationResult { ran: boolean; imported: string[]; projectsRecovered: boolean }
/** What the startup migration did (read by main.ts for the toast). */
export const migration: MigrationResult = { ran: false, imported: [], projectsRecovered: false };

function lsGet(k: string): string | null { try { return localStorage.getItem(k); } catch { return null; } }
function lsSet(k: string, v: string): boolean { try { localStorage.setItem(k, v); return true; } catch { return false; } }

/** Source origin to migrate from, or null when the migration must not run here. */
function sourceOrigin(): string | null {
  if (window.parent !== window) return null;   // framed (e.g. a redirected migrate.html): never chain
  if (lsGet(FLAG) === '1') return null;          // already done
  if (lsGet(LS_DEBUG) === '1') {
    const o = lsGet(LS_DEBUG_FROM);
    if (o) {
      try { const u = new URL(o); if (u.origin === o && o !== location.origin) return o; } catch { /* invalid */ }
      return null;
    }
  }
  return location.origin === NEW_ORIGIN ? OLD_ORIGIN : null;
}

/** Ask `from`/migrate.html for its entries. Resolves null on timeout / error. */
function fetchEntries(from: string): Promise<Record<string, string> | null> {
  return new Promise(resolve => {
    const frame = document.createElement('iframe');
    frame.setAttribute('aria-hidden', 'true');
    frame.tabIndex = -1;
    frame.title = 'migration';
    frame.style.cssText = 'position:absolute;width:0;height:0;border:0;visibility:hidden';
    let done = false;
    const finish = (v: Record<string, string> | null) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      window.removeEventListener('message', onMessage);
      frame.remove();
      resolve(v);
    };
    const onMessage = (e: MessageEvent) => {
      if (e.origin !== from || e.source !== frame.contentWindow) return;
      const d = e.data as { type?: unknown; entries?: unknown } | null;
      if (!d || d.type !== 'kubik-migrate-data' || !d.entries || typeof d.entries !== 'object') return;
      const out: Record<string, string> = {};
      for (const [k, v] of Object.entries(d.entries as Record<string, unknown>)) {
        if (k.startsWith(PREFIX) && typeof v === 'string') out[k] = v;
      }
      finish(out);
    };
    const timer = setTimeout(() => finish(null), TIMEOUT_MS);
    window.addEventListener('message', onMessage);
    // targetOrigin = the old host: if migrate.html is missing / redirected elsewhere, nothing is delivered
    frame.addEventListener('load', () => {
      try { frame.contentWindow?.postMessage({ type: 'kubik-migrate-request' }, from); } catch { finish(null); }
    });
    frame.src = `${from}/migrate.html?${MIGRATE_QUERY}=1`;
    (document.body ?? document.documentElement).appendChild(frame);
  });
}

function parse(v: string | null): unknown { try { return v === null ? null : JSON.parse(v); } catch { return undefined; } }
const isIdList = (v: unknown): v is { id: string; updatedAt?: number }[] =>
  Array.isArray(v) && v.every(x => !!x && typeof x === 'object' && typeof (x as { id?: unknown }).id === 'string');
const isStringList = (v: unknown): v is string[] => Array.isArray(v) && v.every(x => typeof x === 'string');

/**
 * Merge an entry already present here with the old host's one. Lists of
 * `{id}` (projects index, components) → union by id, local entries win,
 * newest first; lists of strings ("already imported" ids) → union.
 * Anything else → keep local (null = no change).
 */
function merge(local: string, remote: string): string | null {
  const l = parse(local), r = parse(remote);
  if (isIdList(l) && isIdList(r)) {
    const ids = new Set(l.map(x => x.id));
    const add = r.filter(x => !ids.has(x.id));
    if (!add.length) return null;
    return JSON.stringify([...l, ...add].sort((a, b) => (Number(b.updatedAt) || 0) - (Number(a.updatedAt) || 0)));
  }
  if (isStringList(l) && isStringList(r)) {
    const set = new Set(l);
    const add = r.filter(x => !set.has(x));
    return add.length ? JSON.stringify([...l, ...add]) : null;
  }
  return null;
}

/** Write the old host's entries here (absent keys only, lists merged). Returns the keys written. */
export function applyEntries(entries: Record<string, string>): string[] {
  const written: string[] = [];
  // the working document and "which saved project it is" travel together
  const hadDoc = lsGet(`${PREFIX}doc`) !== null;
  for (const [k, v] of Object.entries(entries)) {
    if (!k.startsWith(PREFIX) || SKIP.has(k)) continue;
    if (k === `${PREFIX}current-project` && hadDoc) continue;
    const cur = lsGet(k);
    const next = cur === null ? v : merge(cur, v);
    if (next !== null && lsSet(k, next)) written.push(k);
  }
  return written;
}

/** Run the migration if needed. Always resolves (≤ ~2.5 s); never throws. */
export async function migrateFromOldHost(): Promise<MigrationResult> {
  const from = sourceOrigin();
  if (!from) return migration;
  migration.ran = true;
  try {
    const entries = await fetchEntries(from);
    if (entries) {
      migration.imported = applyEntries(entries);
      migration.projectsRecovered = migration.imported.some(isUserData);
    }
  } catch (e) {
    console.warn('migration failed', e);
  }
  lsSet(FLAG, '1');
  return migration;
}
