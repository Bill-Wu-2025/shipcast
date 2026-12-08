// Last 10 kits in localStorage. Uploaded images are never stored.

export const HISTORY_KEY = "shipcast.kits.v1";

export function readKits(storage) {
  try {
    const raw = storage.getItem(HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item) => item && typeof item === "object").slice(0, 10);
  } catch {
    return [];
  }
}

export function writeKits(storage, kits) {
  storage.setItem(HISTORY_KEY, JSON.stringify(kits.slice(0, 10)));
}

// Same source URL or same id updates in place. Newest first. Cap 10.
export function upsertKit(kits, kit) {
  const next = kits.slice();
  const index = next.findIndex(
    (item) => item.id === kit.id || (kit.sourceUrl && item.sourceUrl === kit.sourceUrl),
  );
  if (index >= 0) {
    kit = { ...kit, id: next[index].id };
    next[index] = kit;
  } else {
    next.unshift(kit);
  }
  next.sort((a, b) => (b.savedAt || 0) - (a.savedAt || 0));
  return next.slice(0, 10);
}
