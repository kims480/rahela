import { priceQuote } from '../src/common/pricing';

describe('priceQuote', () => {
  it('matches the strategy report example: OMR 220 at 12% -> OMR 250', () => {
    const q = priceQuote(220, 0.12);
    expect(q.price).toBe(250);
    expect(q.vat).toBe(12.5);
    expect(q.total).toBe(262.5);
    expect(q.platformRevenue).toBe(30);
    expect(q.contribution).toBe(25);
    expect(q.belowFloor).toBe(false);
  });
  it('flags jobs under the OMR 20 contribution floor', () => {
    expect(priceQuote(95, 0.12).belowFloor).toBe(true);
  });
  it('rejects bad input', () => {
    expect(() => priceQuote(0, 0.1)).toThrow();
    expect(() => priceQuote(100, 0.6)).toThrow();
  });
});
