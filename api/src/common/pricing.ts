/**
 * Quote maths from the strategy report:
 *   customer price = carrier cost / (1 - take rate)
 * All money is in OMR with 3 decimals (baisa). We compute in integer baisa
 * to avoid floating point drift.
 */
export const VAT_RATE = 0.05;
export const TRANSACTION_COST_OMR = 5; // payment, support, routine cost per job
export const MIN_CONTRIBUTION_OMR = 20; // Day-90 scorecard floor

const toBaisa = (omr: number) => Math.round(omr * 1000);
const toOmr = (baisa: number) => baisa / 1000;

export interface QuoteBreakdown {
  carrierCost: number;
  takeRate: number;
  /** Price before any promotion. */
  listPrice: number;
  /** Promotion discount, before VAT. */
  discount: number;
  /** Taxable price after the discount (what the invoice subtotal shows). */
  price: number;
  vat: number;
  total: number;
  platformRevenue: number;
  contribution: number;
  belowFloor: boolean;
}

/**
 * A promotion discount comes off the price before VAT (VAT is charged on the discounted price)
 * and is paid by the platform: the carrier cost never changes.
 */
export function priceQuote(carrierCost: number, takeRate: number, discount = 0): QuoteBreakdown {
  if (!(carrierCost > 0)) throw new Error('carrierCost must be positive');
  if (!(takeRate >= 0 && takeRate < 0.5)) throw new Error('takeRate must be between 0 and 0.5');
  if (!(discount >= 0)) throw new Error('discount must not be negative');
  const costB = toBaisa(carrierCost);
  const listB = Math.round(costB / (1 - takeRate));
  const discB = Math.min(toBaisa(discount), listB);
  const priceB = listB - discB;
  const vatB = Math.round(priceB * VAT_RATE);
  const revB = priceB - costB;
  const contribB = revB - toBaisa(TRANSACTION_COST_OMR);
  return {
    carrierCost: toOmr(costB),
    takeRate,
    listPrice: toOmr(listB),
    discount: toOmr(discB),
    price: toOmr(priceB),
    vat: toOmr(vatB),
    total: toOmr(priceB + vatB),
    platformRevenue: toOmr(revB),
    contribution: toOmr(contribB),
    belowFloor: toOmr(contribB) < MIN_CONTRIBUTION_OMR,
  };
}
