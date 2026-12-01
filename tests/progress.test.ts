import { describe, expect, it } from 'vitest';
import {
  EXPORT_APP,
  LEVEL_KEY,
  PROGRESS_KEY,
  countDone,
  createProgressStore,
  learnableNow,
  normalizeProgress,
  summarize,
  type NodeLike,
  type StorageLike,
} from '../src/lib/progress';

function memoryStorage(): StorageLike & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (k) => (data.has(k) ? data.get(k)! : null),
    setItem: (k, v) => void data.set(k, v),
    removeItem: (k) => void data.delete(k),
  };
}
const throwing: StorageLike = {
  getItem() {
    throw new Error('blocked');
  },
  setItem() {
    throw new Error('blocked');
  },
  removeItem() {
    throw new Error('blocked');
  },
};

function mk(storage: StorageLike | null | (() => StorageLike | null)) {
  const events: string[] = [];
  let t = 0;
  const store = createProgressStore(storage, {
    emit: (n) => events.push(n),
    now: () => new Date(Date.UTC(2026, 11, 1, 0, 0, t++)),
  });
  return { store, events };
}

describe('setDone / isDone', () => {
  it('marks and unmarks, emits events, persists in the storage', () => {
    const st = memoryStorage();
    const { store, events } = mk(st);
    expect(store.isDone('a')).toBe(false);
    store.setDone('a', true);
    expect(store.isDone('a')).toBe(true);
    expect(events).toEqual(['cca:progress']);
    expect(JSON.parse(st.data.get(PROGRESS_KEY)!)).toEqual({ a: { done: true, at: '2026-12-01T00:00:00.000Z' } });
    store.setDone('a', true); // no change, no event
    expect(events).toHaveLength(1);
    store.setDone('a', false);
    expect(store.isDone('a')).toBe(false);
    expect(events).toHaveLength(2);
    store.setDone('a', false); // already off
    expect(events).toHaveLength(2);
  });

  it('rejects ids that are not kebab-case slugs', () => {
    const { store } = mk(memoryStorage());
    store.setDone('__proto__', true);
    store.setDone('A b', true);
    expect(store.loadProgress()).toEqual({});
  });

  it('survives corrupted stored JSON', () => {
    const st = memoryStorage();
    st.setItem(PROGRESS_KEY, '{oops');
    const { store } = mk(st);
    expect(store.loadProgress()).toEqual({});
    store.setDone('a', true);
    expect(store.isDone('a')).toBe(true);
  });
});

describe('level', () => {
  it('sets, clears, ignores invalid values', () => {
    const st = memoryStorage();
    const { store, events } = mk(st);
    expect(store.loadLevel()).toBeNull();
    store.setLevel(3);
    expect(store.loadLevel()).toBe(3);
    expect(st.data.get(LEVEL_KEY)).toBe('3');
    expect(events).toEqual(['cca:level']);
    store.setLevel(3);
    expect(events).toHaveLength(1);
    store.setLevel(9);
    expect(store.loadLevel()).toBeNull();
    expect(st.data.has(LEVEL_KEY)).toBe(false);
    st.setItem(LEVEL_KEY, 'abc');
    expect(store.loadLevel()).toBeNull();
  });
});

describe('export / import', () => {
  it('round-trips progress and level', () => {
    const a = mk(memoryStorage());
    a.store.setDone('x', true);
    a.store.setDone('y-z', true);
    a.store.setLevel(4);
    const json = a.store.exportData();
    const parsed = JSON.parse(json);
    expect(parsed.app).toBe(EXPORT_APP);
    expect(parsed.version).toBe(1);

    const b = mk(memoryStorage());
    const r = b.store.importData(json);
    expect(r).toEqual({ ok: true, added: 2, total: 2, levelSet: true });
    expect(b.store.loadProgress()).toEqual(a.store.loadProgress());
    expect(b.store.loadLevel()).toBe(4);
  });

  it('merges without overwriting existing entries or the existing level', () => {
    const a = mk(memoryStorage());
    a.store.setDone('x', true);
    a.store.setLevel(5);
    const json = a.store.exportData();

    const b = mk(memoryStorage());
    b.store.setDone('x', true);
    b.store.setDone('only-b', true);
    b.store.setLevel(2);
    const before = b.store.loadProgress().x;
    const r = b.store.importData(json);
    expect(r).toMatchObject({ ok: true, added: 0, levelSet: false });
    expect(b.store.loadProgress().x).toEqual(before);
    expect(b.store.isDone('only-b')).toBe(true);
    expect(b.store.loadLevel()).toBe(2);
  });

  it('rejects bad input without throwing and without changing state', () => {
    const { store } = mk(memoryStorage());
    store.setDone('keep', true);
    const bad = [
      'not json',
      '',
      'null',
      '[]',
      '123',
      '{}',
      JSON.stringify({ app: 'other', version: 1, progress: {} }),
      JSON.stringify({ app: EXPORT_APP, version: 99, progress: {} }),
      JSON.stringify({ app: EXPORT_APP, version: 1 }),
      JSON.stringify({ app: EXPORT_APP, version: 1, progress: [] }),
    ];
    for (const b of bad) {
      const r = store.importData(b);
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.reason.length).toBeGreaterThan(0);
    }
    expect(Object.keys(store.loadProgress())).toEqual(['keep']);
  });

  it('drops malformed entries inside an otherwise valid file', () => {
    const { store } = mk(memoryStorage());
    const r = store.importData(
      JSON.stringify({
        app: EXPORT_APP,
        version: 1,
        level: 9,
        progress: { ok: { done: true, at: '2026-01-02T03:04:05.000Z' }, 'Bad Id': { done: true }, no: { done: false }, weird: 5, '__proto__': { done: true } },
      }),
    );
    expect(r).toMatchObject({ ok: true, added: 1, levelSet: false });
    expect(Object.keys(store.loadProgress())).toEqual(['ok']);
    expect(store.loadLevel()).toBeNull();
  });
});

describe('storage failures', () => {
  it('keeps working in memory when every storage call throws', () => {
    const { store, events } = mk(throwing);
    expect(() => store.loadProgress()).not.toThrow();
    store.setDone('a', true);
    expect(store.isDone('a')).toBe(true);
    store.setLevel(2);
    expect(store.loadLevel()).toBe(2);
    expect(events).toEqual(['cca:progress', 'cca:level']);
    expect(JSON.parse(store.exportData()).progress).toHaveProperty('a');
    expect(store.storageAvailable()).toBe(false);
    store.clearAll();
    expect(store.isDone('a')).toBe(false);
    expect(store.loadLevel()).toBeNull();
  });

  it('works when the storage getter itself throws, or there is no storage', () => {
    for (const s of [
      () => {
        throw new Error('SecurityError');
      },
      null,
    ] as const) {
      const { store } = mk(s);
      store.setDone('a', true);
      store.setLevel(1);
      expect(store.isDone('a')).toBe(true);
      expect(store.loadLevel()).toBe(1);
      expect(store.storageAvailable()).toBe(false);
    }
  });

  it('prefers memory after a failed write even if reads still work', () => {
    const base = memoryStorage();
    const readOnly: StorageLike = { getItem: base.getItem, setItem: () => { throw new Error('quota'); }, removeItem: base.removeItem };
    const { store } = mk(readOnly);
    store.setDone('a', true);
    expect(store.isDone('a')).toBe(true);
  });

  it('reports available storage', () => {
    expect(mk(memoryStorage()).store.storageAvailable()).toBe(true);
  });
});

const N = (id: string, level: number, track: string, status: NodeLike['status'] = 'published'): NodeLike => ({ id, level, tracks: [track], status });
const nodes: NodeLike[] = [N('a', 1, 'math'), N('b', 1, 'math'), N('c', 2, 'quantum-basics'), N('d', 3, 'quantum-basics', 'draft'), N('e', 2, 'math', 'planned'), N('f', 3, 'math')];
// a -> c, b -> c, c -> d, e(planned) -> f, c -> f
const edges = [
  { source: 'a', target: 'c' },
  { source: 'b', target: 'c' },
  { source: 'c', target: 'd' },
  { source: 'e', target: 'f' },
  { source: 'c', target: 'f' },
];
const done = (...ids: string[]) => normalizeProgress(Object.fromEntries(ids.map((i) => [i, { done: true, at: '2026-12-01T00:00:00.000Z' }])));

describe('summarize', () => {
  it('counts overall, by level and by primary track, ignoring planned and unknown ids', () => {
    const s = summarize(done('a', 'c', 'e', 'ghost'), nodes);
    expect(s.total).toBe(5);
    expect(s.all).toBe(6);
    expect(s.done).toBe(2);
    expect(s.byLevel[1]).toEqual({ total: 2, done: 1 });
    expect(s.byLevel[2]).toEqual({ total: 1, done: 1 });
    expect(s.byLevel[3]).toEqual({ total: 2, done: 0 });
    expect(s.byLevel[4]).toEqual({ total: 0, done: 0 });
    expect(s.byTrack['math']).toEqual({ total: 3, done: 1 });
    expect(s.byTrack['quantum-basics']).toEqual({ total: 2, done: 1 });
  });
  it('is all zero with no progress', () => {
    const s = summarize({}, nodes);
    expect(s.done).toBe(0);
    expect(s.total).toBe(5);
  });
});

describe('learnableNow', () => {
  it('lists unfinished concepts whose body-having prerequisites are all done', () => {
    expect(learnableNow({}, nodes, edges).map((n) => n.id)).toEqual(['a', 'b']);
    expect(learnableNow(done('a'), nodes, edges).map((n) => n.id)).toEqual(['b']);
    expect(learnableNow(done('a', 'b'), nodes, edges).map((n) => n.id)).toEqual(['c']);
    // d and f unlock after c; f's planned prerequisite e does not block it.
    expect(learnableNow(done('a', 'b', 'c'), nodes, edges).map((n) => n.id)).toEqual(['d', 'f']);
    expect(learnableNow(done('a', 'b', 'c', 'd', 'f'), nodes, edges)).toEqual([]);
  });
  it('never lists planned concepts', () => {
    expect(learnableNow({}, nodes, edges).some((n) => n.id === 'e')).toBe(false);
  });
});

describe('countDone', () => {
  it('counts done ids in a list', () => {
    expect(countDone(['a', 'b', 'c'], done('a', 'c'))).toEqual({ total: 3, done: 2 });
  });
});
