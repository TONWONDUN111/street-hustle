// Cash packs — the ONLY source of truth for price -> in-game cash.
// $1 buys about 47K game cash in the smallest pack, up to 67K in the biggest. prevCents = price before Dec 23 2026.
export const PACKS = {
  p1:  { cents: 129, prevCents: 99,   cash: 60000,   name: '60,000 Cash' },
  p5:  { cents: 599, prevCents: 499,  cash: 325000,  name: '325,000 Cash' },
  p10: { cents: 1199, prevCents: 999,  cash: 700000,  name: '700,000 Cash' },
  p20: { cents: 2499, prevCents: 1999, cash: 1500000, name: '1,500,000 Cash' },
  p50: { cents: 5999, prevCents: 4999, cash: 4000000, name: '4,000,000 Cash' },
};
