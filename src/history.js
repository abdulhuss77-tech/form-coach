// Saved sets, kept on this phone only. Storage failures (private mode, full, corrupt) never
// break the app: it falls back to keeping this session's sets in memory.

export const STORAGE_KEY = 'formcoach.sets.v1';
const MAX_SETS = 500;

export function createHistory(storage) {
  let sets = [];
  try {
    const raw = storage?.getItem(STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    if (Array.isArray(parsed)) sets = parsed.filter((s) => s && typeof s === 'object');
  } catch {
    sets = [];
  }
  let seq = 0;

  const save = () => {
    try {
      storage?.setItem(STORAGE_KEY, JSON.stringify(sets));
    } catch {
      // keep going in memory
    }
  };

  function add(set) {
    const saved = { ...set, id: `${Date.now().toString(36)}-${(seq++).toString(36)}` };
    sets.unshift(saved);
    if (sets.length > MAX_SETS) sets.length = MAX_SETS;
    save();
    return saved;
  }

  const list = () => sets.slice();
  const last = (exerciseId, excludeId) => sets.find((s) => s.exerciseId === exerciseId && s.id !== excludeId) || null;
  function best(exerciseId) {
    let top = null;
    for (const s of sets) if (s.exerciseId === exerciseId && (!top || s.score > top.score)) top = s;
    return top;
  }

  return { add, list, last, best };
}
