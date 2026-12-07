// Tests for chatSeen.ts: when you last opened each deal's chat, kept per account in localStorage.
import { describe, expect, it } from 'vitest';
import { chatSeenAt, rememberChatSeen } from './chatSeen';

function memoryStorage(): Storage {
  const m = new Map<string, string>();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => { m.set(k, v); }, removeItem: (k) => { m.delete(k); }, clear: () => m.clear(), key: () => null, length: 0 } as Storage;
}

describe('chatSeen', () => {
  it('remembers the time per account and deal', () => {
    const s = memoryStorage();
    expect(chatSeenAt('me', 'd1', s)).toBeNull();
    rememberChatSeen('me', 'd1', '2026-12-07T10:00:00Z', s);
    expect(chatSeenAt('me', 'd1', s)).toBe('2026-12-07T10:00:00Z');
    expect(chatSeenAt('me', 'd2', s)).toBeNull();
    expect(chatSeenAt('other', 'd1', s)).toBeNull();
  });

  it('keeps the later time, and works without storage', () => {
    const s = memoryStorage();
    rememberChatSeen('me', 'd1', '2026-12-07T10:00:00Z', s);
    rememberChatSeen('me', 'd1', '2026-12-07T09:00:00Z', s);
    expect(chatSeenAt('me', 'd1', s)).toBe('2026-12-07T10:00:00Z');
    expect(chatSeenAt('me', 'd1', null)).toBeNull();
    expect(() => rememberChatSeen('me', 'd1', '2026-12-07T10:00:00Z', null)).not.toThrow();
  });

  it('ignores a damaged entry', () => {
    const s = memoryStorage();
    s.setItem('studioloop.chatSeen.me', '{not json');
    expect(chatSeenAt('me', 'd1', s)).toBeNull();
  });
});
