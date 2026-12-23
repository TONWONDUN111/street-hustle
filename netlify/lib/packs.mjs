// Cash packs — the ONLY source of truth for price -> in-game cash. Keep CPACKS in site/index.html the same.
// prevCents = price before Dec 23 2026, so a checkout opened just before the change still pays out.
// Holiday special: one per player, through Jan 2, 2027 (Denver time).
export const HOLIDAY_END = Date.parse('2027-01-03T07:00:00Z');
export const PACKS = {
  h1:  { cents: 129,  cash: 500000,  name: '500,000 Cash (Holiday Special)', until: HOLIDAY_END, once: true },
  p1:  { cents: 129,  prevCents: 99,  cash: 150000,  name: '150,000 Cash' },
  p5:  { cents: 599,  prevCents: 499, cash: 666000,  name: '666,000 Cash' },
  p10: { cents: 1199, prevCents: 999, cash: 1300000, name: '1,300,000 Cash' },
  p20: { cents: 1999, cash: 2500000, name: '2,500,000 Cash' },
  p30: { cents: 2999, cash: 4000000, name: '4,000,000 Cash' },
  p50: { cents: 4999, cash: 9000000, name: '9,000,000 Cash' },
};
