// When you last opened each deal's chat (v0.5.1), so Loopy can mark a deal "New message" when the other
// student wrote since. Kept in this browser's localStorage per account, like "About this demo"
// (demoNote.ts): no database column, at the cost that another device may show the pill again.

const KEY = 'studioloop.chatSeen.';

type SeenMap = Record<string, string>;

function readMap(accountId: string, storage: Pick<Storage, 'getItem'> | null): SeenMap {
  try {
    const raw = storage?.getItem(KEY + accountId);
    const parsed = raw ? JSON.parse(raw) : null;
    return parsed && typeof parsed === 'object' ? (parsed as SeenMap) : {};
  } catch {
    // A damaged entry (or storage that throws in private mode) counts as never seen.
    return {};
  }
}

/**
 * When you last opened a deal's chat.
 * @param accountId Your profile id (each account on a shared browser keeps its own times).
 * @param dealId The deal.
 * @param storage localStorage, or null where there is none (server render, tests).
 * @returns The ISO time of the newest message you had seen, or null if never.
 */
export function chatSeenAt(accountId: string, dealId: string, storage: Pick<Storage, 'getItem'> | null): string | null {
  return readMap(accountId, storage)[dealId] ?? null;
}

/**
 * Remembers that you have seen a deal's chat up to a message's time. A later time always wins, so
 * opening an older view never brings the pill back.
 * @param accountId Your profile id.
 * @param dealId The deal.
 * @param iso The ISO time of the newest message on screen.
 * @param storage localStorage, or null where there is none; failures are ignored (the pill may show again).
 */
export function rememberChatSeen(accountId: string, dealId: string, iso: string, storage: Pick<Storage, 'getItem' | 'setItem'> | null): void {
  if (!storage) return;
  const map = readMap(accountId, storage);
  if (map[dealId] && map[dealId] >= iso) return;
  map[dealId] = iso;
  try {
    storage.setItem(KEY + accountId, JSON.stringify(map));
  } catch {
    // Storage full or blocked: nothing else depends on it.
  }
}
