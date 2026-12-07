// Honest copy on the screens (v0.5.1): the app must not promise what it doesn't do.
// No reminders, nudges, notifications or online photo checks exist, so their promises were taken out of the
// frozen screens with Thet's approval; this test keeps them from coming back with a prototype re-port.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const screen = (name: string) => readFileSync(join(__dirname, '..', 'screens', name + '.tsx'), 'utf8');
const viewSource = () => readFileSync(join(__dirname, 'view.ts'), 'utf8');

describe('screen copy promises only what the app does', () => {
  it('Add photos asks for your own photos without claiming an online check', () => {
    expect(screen('PostPhotos')).toContain('Loopy reads them to write your listing. Use your own photos of the item.');
    expect(screen('PostPhotos')).not.toContain('checks them online');
  });

  it('the ticket and the deal screen promise no reminder or nudge', () => {
    expect(screen('MeetupTicket')).toContain('Bring {tk.price}. Check the item before you pay.</div>');
    expect(screen('MeetupTicket')).not.toContain('reminds you');
    expect(screen('Deal')).toContain('Waiting for {dl.seller}.</div>');
    expect(screen('Deal')).not.toContain('nudges');
  });

  it('the accepted card claims no staffed spot', () => {
    expect(screen('Deal')).toContain('{dl.slotWhere} · you’re both free</div>');
    expect(screen('Deal')).not.toContain('staffed');
  });

  it('Discover’s header reads “Meet on campus.”', () => {
    expect(screen('Discover')).toContain('Made and passed on by CUNY students. Meet on campus.');
  });

  it('Confirm meetup and Posted (live or held) promise no notification', () => {
    expect(viewSource()).toContain("a.say('Meetup confirmed.');");
    expect(viewSource()).not.toContain('They got it too.');
    expect(viewSource()).not.toContain('Loopy tells you when someone wants it.');
    expect(viewSource()).not.toContain('Loopy tells you when Safety approves it.');
  });
});
