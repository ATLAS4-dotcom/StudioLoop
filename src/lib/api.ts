// Backend seam. Every read or write of app data goes through here.
// This phase: mock data from mock.ts; simulated replies live in sim.ts.
// Later: Supabase and the Claude API replace the insides; screens do not change.
// Kept synchronous for now so view() stays pure, like the prototype's renderVals().

import { ITEMS, type Item } from './mock';
import type { Deal, Posted } from './state';

export function getListings(): Item[] {
  return ITEMS;
}

export function getListing(id: string): Item | undefined {
  return ITEMS.filter((x) => x.id === id)[0];
}

export function getDeals(): Record<string, Deal> {
  return {};
}

// Called by sendBuy (slice 2). Returns the deal as the server would store it.
export function sendOffer(deal: Deal): Deal {
  return deal;
}

// Called by publish (slice 4, post flow). Returns the listing as the server would store it.
export function publishListing(listing: Posted): Posted {
  return listing;
}
