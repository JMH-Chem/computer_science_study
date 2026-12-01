/**
 * Learning progress and "my level" (WP-204).
 *
 * Pure logic plus a thin storage layer. Everything lives in the browser:
 *   cca:progress  JSON { [conceptId]: { done: true, at: ISO date string } }
 *   cca:level     "1".."5" or absent
 *
 * Every storage access is wrapped in try/catch. If storage is blocked or throws, the store keeps
 * working from an in-memory copy for the lifetime of the page.
 * The storage object is injectable (tests); the default store lazily uses window.localStorage.
 */

export const PROGRESS_KEY = 'cca:progress';
export const LEVEL_KEY = 'cca:level';
export const PROGRESS_EVENT = 'cca:progress';
export const LEVEL_EVENT = 'cca:level';
export const EXPORT_APP = 'compchem-atlas';
export const EXPORT_VERSION = 1;

/** Upper bounds that keep a malicious or broken import file harmless. */
const MAX_ENTRIES = 5000;
const ID_PATTERN = /^[a-z0-9][a-z0-9-]{0,79}$/;

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface ProgressEntry {
  done: true;
  /** ISO date-time of completion. Empty string when unknown (old or imported data). */
  at: string;
}
export type ProgressMap = Record<string, ProgressEntry>;
export type LevelValue = 1 | 2 | 3 | 4 | 5;

export type ImportResult = { ok: true; added: number; total: number; levelSet: boolean } | { ok: false; reason: string };

/* ------------------------------------------------------------------ pure helpers */

export function isLevel(v: unknown): v is LevelValue {
  return typeof v === 'number' && Number.isInteger(v) && v >= 1 && v <= 5;
}

/** Validate unknown data into a ProgressMap; drops anything malformed. */
export function normalizeProgress(raw: unknown): ProgressMap {
  const out: ProgressMap = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  let n = 0;
  for (const [id, v] of Object.entries(raw as Record<string, unknown>)) {
    if (n >= MAX_ENTRIES) break;
    if (!ID_PATTERN.test(id)) continue;
    if (!v || typeof v !== 'object' || (v as { done?: unknown }).done !== true) continue;
    const at = (v as { at?: unknown }).at;
    const okAt = typeof at === 'string' && at.length <= 40 && !Number.isNaN(Date.parse(at));
    out[id] = { done: true, at: okAt ? (at as string) : '' };
    n++;
  }
  return out;
}

function parseLevel(raw: string | null | undefined): LevelValue | null {
  if (raw == null) return null;
  const n = Number(raw);
  return isLevel(n) ? n : null;
}

export interface NodeLike {
  id: string;
  level: number;
  tracks: string[];
  status: 'published' | 'draft' | 'planned';
}
export interface PrereqEdge {
  source: string;
  target: string;
}

export interface Tally {
  total: number;
  done: number;
}
export interface Summary {
  /** Concepts that can be studied (status is not "planned"). */
  total: number;
  done: number;
  /** All concepts in the curriculum, including planned ones. */
  all: number;
  byLevel: Record<number, Tally>;
  /** Keyed by primary track id. */
  byTrack: Record<string, Tally>;
}

/**
 * Completion counts. Planned concepts have no body, so they cannot be completed and are left out of
 * the totals; progress entries for unknown or planned ids are ignored.
 */
export function summarize(progress: ProgressMap, nodes: NodeLike[]): Summary {
  const byLevel: Record<number, Tally> = { 1: { total: 0, done: 0 }, 2: { total: 0, done: 0 }, 3: { total: 0, done: 0 }, 4: { total: 0, done: 0 }, 5: { total: 0, done: 0 } };
  const byTrack: Record<string, Tally> = {};
  let total = 0;
  let done = 0;
  for (const n of nodes) {
    if (n.status === 'planned') continue;
    const isDone = !!progress[n.id]?.done;
    total++;
    if (isDone) done++;
    const lv = (byLevel[n.level] ??= { total: 0, done: 0 });
    lv.total++;
    if (isDone) lv.done++;
    const tid = n.tracks[0] ?? '';
    const tr = (byTrack[tid] ??= { total: 0, done: 0 });
    tr.total++;
    if (isDone) tr.done++;
  }
  return { total, done, all: nodes.length, byLevel, byTrack };
}

/** Prerequisite ids of every node (planned prerequisites included). */
export function prereqMap(edges: PrereqEdge[]): Map<string, string[]> {
  const m = new Map<string, string[]>();
  for (const e of edges) {
    const list = m.get(e.target);
    if (list) list.push(e.source);
    else m.set(e.target, [e.source]);
  }
  return m;
}

/**
 * Concepts the learner can start now: has a body, is not done, and every prerequisite that has a body
 * is done. Prerequisites that are still "planned" cannot be completed, so they do not block.
 * Sorted by level, then id.
 */
export function learnableNow(progress: ProgressMap, nodes: NodeLike[], edges: PrereqEdge[]): NodeLike[] {
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const prereqs = prereqMap(edges);
  const out: NodeLike[] = [];
  for (const n of nodes) {
    if (n.status === 'planned' || progress[n.id]?.done) continue;
    const blocked = (prereqs.get(n.id) ?? []).some((p) => {
      const pn = byId.get(p);
      return !!pn && pn.status !== 'planned' && !progress[p]?.done;
    });
    if (!blocked) out.push(n);
  }
  return out.sort((a, b) => a.level - b.level || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}

/** "n of m prerequisites done" counting only prerequisites that have a body. */
export function countDone(ids: string[], progress: ProgressMap): Tally {
  let done = 0;
  for (const id of ids) if (progress[id]?.done) done++;
  return { total: ids.length, done };
}

/* ------------------------------------------------------------------ store */

export interface StoreOptions {
  /** Called with 'cca:progress' or 'cca:level' after a change. Defaults to a window CustomEvent. */
  emit?: (name: string) => void;
  now?: () => Date;
}

export interface ProgressStore {
  loadProgress(): ProgressMap;
  isDone(id: string): boolean;
  setDone(id: string, done: boolean): void;
  loadLevel(): LevelValue | null;
  setLevel(n: number | null): void;
  exportData(): string;
  importData(json: string): ImportResult;
  /** Remove all progress and the level. */
  clearAll(): void;
  /** True if the storage accepted a write/remove probe. */
  storageAvailable(): boolean;
}

function defaultEmit(name: string) {
  try {
    if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
      window.dispatchEvent(new CustomEvent(name));
    }
  } catch {
    /* no window */
  }
}

/** `storage` may be an object, null (no storage), or a getter that is allowed to throw. */
export function createProgressStore(storage: StorageLike | null | (() => StorageLike | null), opts: StoreOptions = {}): ProgressStore {
  const emit = opts.emit ?? defaultEmit;
  const now = opts.now ?? (() => new Date());
  let mem: ProgressMap = {};
  let memLevel: LevelValue | null = null;
  // True when the last write failed: the in-memory copy is then newer than whatever storage returns.
  let memWins = false;
  let memLevelWins = false;

  const get = (): StorageLike | null => {
    try {
      return typeof storage === 'function' ? storage() : storage;
    } catch {
      return null;
    }
  };

  const read = (key: string): string | null | undefined => {
    // undefined = storage unusable (fall back to memory); null = key absent
    try {
      const s = get();
      if (!s) return undefined;
      return s.getItem(key);
    } catch {
      return undefined;
    }
  };
  const write = (key: string, value: string | null): boolean => {
    try {
      const s = get();
      if (!s) return false;
      if (value === null) s.removeItem(key);
      else s.setItem(key, value);
      return true;
    } catch {
      return false;
    }
  };

  function loadProgress(): ProgressMap {
    const raw = memWins ? undefined : read(PROGRESS_KEY);
    if (raw === undefined) return { ...mem };
    if (raw === null) return {};
    try {
      const parsed = normalizeProgress(JSON.parse(raw));
      mem = parsed;
      return { ...parsed };
    } catch {
      return {};
    }
  }
  function saveProgress(p: ProgressMap) {
    mem = p;
    memWins = !write(PROGRESS_KEY, JSON.stringify(p));
  }
  function loadLevel(): LevelValue | null {
    const raw = memLevelWins ? undefined : read(LEVEL_KEY);
    if (raw === undefined) return memLevel;
    memLevel = parseLevel(raw);
    return memLevel;
  }
  function saveLevel(n: LevelValue | null) {
    memLevel = n;
    memLevelWins = !write(LEVEL_KEY, n === null ? null : String(n));
  }

  return {
    loadProgress,
    isDone: (id) => !!loadProgress()[id]?.done,
    setDone(id, done) {
      if (!ID_PATTERN.test(id)) return;
      const p = loadProgress();
      if (done) {
        if (p[id]?.done) return;
        p[id] = { done: true, at: now().toISOString() };
      } else {
        if (!p[id]) return;
        delete p[id];
      }
      saveProgress(p);
      emit(PROGRESS_EVENT);
    },
    loadLevel,
    setLevel(n) {
      const next = n !== null && isLevel(n) ? n : null;
      if (loadLevel() === next) return;
      saveLevel(next);
      emit(LEVEL_EVENT);
    },
    exportData() {
      return JSON.stringify(
        { app: EXPORT_APP, version: EXPORT_VERSION, exportedAt: now().toISOString(), level: loadLevel(), progress: loadProgress() },
        null,
        2,
      );
    },
    importData(json) {
      let data: unknown;
      try {
        data = JSON.parse(json);
      } catch {
        return { ok: false, reason: 'JSON 형식이 올바르지 않습니다.' };
      }
      if (!data || typeof data !== 'object' || Array.isArray(data)) return { ok: false, reason: '진도 파일 형식이 아닙니다.' };
      const d = data as { app?: unknown; version?: unknown; progress?: unknown; level?: unknown };
      if (d.app !== EXPORT_APP) return { ok: false, reason: 'CompChem Atlas에서 내보낸 파일이 아닙니다.' };
      if (typeof d.version !== 'number' || d.version > EXPORT_VERSION || d.version < 1) {
        return { ok: false, reason: `지원하지 않는 파일 버전입니다 (${String(d.version)}).` };
      }
      if (!d.progress || typeof d.progress !== 'object' || Array.isArray(d.progress)) return { ok: false, reason: '진도 데이터가 없습니다.' };

      const incoming = normalizeProgress(d.progress);
      const current = loadProgress();
      let added = 0;
      for (const [id, entry] of Object.entries(incoming)) {
        const have = current[id];
        if (!have) {
          current[id] = entry;
          added++;
        } else if (!have.at && entry.at) {
          current[id] = entry; // keep the dated record
        }
      }
      if (added > 0 || Object.keys(incoming).length > 0) {
        saveProgress(current);
        if (added > 0) emit(PROGRESS_EVENT);
      }
      // Level: only fill in when the learner has not chosen one yet.
      let levelSet = false;
      if (isLevel(d.level) && loadLevel() === null) {
        saveLevel(d.level);
        levelSet = true;
        emit(LEVEL_EVENT);
      }
      return { ok: true, added, total: Object.keys(current).length, levelSet };
    },
    clearAll() {
      mem = {};
      memLevel = null;
      memWins = !write(PROGRESS_KEY, null);
      memLevelWins = !write(LEVEL_KEY, null);
      emit(PROGRESS_EVENT);
      emit(LEVEL_EVENT);
    },
    storageAvailable() {
      try {
        const s = get();
        if (!s) return false;
        const k = 'cca:probe';
        s.setItem(k, '1');
        s.removeItem(k);
        return true;
      } catch {
        return false;
      }
    },
  };
}

/* ------------------------------------------------------------------ default (browser) store */

let defaultStore: ProgressStore | undefined;

/** Store backed by window.localStorage; the property access itself may throw, so it is deferred. */
export function getStore(): ProgressStore {
  defaultStore ??= createProgressStore(() => (typeof window === 'undefined' ? null : window.localStorage));
  return defaultStore;
}

export const loadProgress = () => getStore().loadProgress();
export const isDone = (id: string) => getStore().isDone(id);
export const setDone = (id: string, done: boolean) => getStore().setDone(id, done);
export const loadLevel = () => getStore().loadLevel();
export const setLevel = (n: number | null) => getStore().setLevel(n);
export const exportData = () => getStore().exportData();
export const importData = (json: string) => getStore().importData(json);
export const clearAll = () => getStore().clearAll();
export const storageAvailable = () => getStore().storageAvailable();

/**
 * Subscribe to progress changes from this tab (CustomEvent) and other tabs (storage event).
 * Returns an unsubscribe function.
 */
export function onProgressChange(cb: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const onStorage = (e: StorageEvent) => {
    if (e.key === null || e.key === PROGRESS_KEY) cb();
  };
  window.addEventListener(PROGRESS_EVENT, cb);
  window.addEventListener('storage', onStorage);
  return () => {
    window.removeEventListener(PROGRESS_EVENT, cb);
    window.removeEventListener('storage', onStorage);
  };
}

export function onLevelChange(cb: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const onStorage = (e: StorageEvent) => {
    if (e.key === null || e.key === LEVEL_KEY) cb();
  };
  window.addEventListener(LEVEL_EVENT, cb);
  window.addEventListener('storage', onStorage);
  return () => {
    window.removeEventListener(LEVEL_EVENT, cb);
    window.removeEventListener('storage', onStorage);
  };
}
