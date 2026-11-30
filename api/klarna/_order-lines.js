/**
 * Build the amount fields and order lines for a Klarna session/order.
 *
 * Klarna rejects a session when `order_amount` does not exactly equal the sum
 * of the line `total_amount`s (and likewise for tax). The old code invented
 * per-line prices (£60 first line, £30 after) that bore no relation to the
 * real price list, so any real basket mismatched and Klarna errored on the
 * booking step. Here we take the real line amounts the calculator already
 * worked out (in pence) and, as a safety net, add a single reconciliation line
 * so the lines always sum to the amount actually being charged — covering the
 * £90 minimum-visit uplift, a percentage discount code and any rounding.
 *
 * Tax is sent as zero. The prices are a flat VAT-inclusive rate; declaring
 * per-line VAT only reintroduces the rounding mismatches that broke checkout.
 *
 * @param {number} orderAmountPence  what the customer pays, in pence
 * @param {Array<{id?:string,name?:string,amountPence?:number}>} items
 * @returns {{order_amount:number, order_tax_amount:number, order_lines:Array}}
 */
export function buildKlarnaOrderLines(orderAmountPence, items) {
  const amount = Math.max(0, Math.round(Number(orderAmountPence) || 0));
  const list = Array.isArray(items) ? items : [];

  // One Klarna line per basket line. Quantity is always 1 — the name already
  // carries the count ("2x Carpeted room") — so unit_price always equals
  // total_amount and can never fail Klarna's unit×qty check.
  const order_lines = list
    .map((it, i) => {
      const lineTotal = Math.round(Number(it.amountPence) || 0);
      if (!lineTotal) return null;
      return {
        type: lineTotal < 0 ? 'discount' : 'physical',
        reference: String(it.id || `line-${i}`).slice(0, 64),
        name: String(it.name || 'Cleaning').slice(0, 255),
        quantity: 1,
        unit_price: lineTotal,
        tax_rate: 0,
        total_amount: lineTotal,
        total_tax_amount: 0,
      };
    })
    .filter(Boolean);

  const lineSum = order_lines.reduce((sum, l) => sum + l.total_amount, 0);
  const diff = amount - lineSum;
  if (diff !== 0) {
    order_lines.push({
      type: diff < 0 ? 'discount' : 'physical',
      reference: diff < 0 ? 'discount' : 'min-charge',
      name: diff < 0 ? 'Discount' : 'Minimum visit charge',
      quantity: 1,
      unit_price: diff,
      tax_rate: 0,
      total_amount: diff,
      total_tax_amount: 0,
    });
  }

  // Never send an empty basket to Klarna.
  if (order_lines.length === 0 && amount > 0) {
    order_lines.push({
      type: 'physical',
      reference: 'cleaning',
      name: 'Carpet & upholstery cleaning',
      quantity: 1,
      unit_price: amount,
      tax_rate: 0,
      total_amount: amount,
      total_tax_amount: 0,
    });
  }

  return { order_amount: amount, order_tax_amount: 0, order_lines };
}
