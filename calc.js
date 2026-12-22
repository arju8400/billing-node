const r = n => Math.round((n + Number.EPSILON) * 100) / 100;
const num = (v, max = 1e9) => Number.isFinite(v) && v >= 0 && v <= max;
module.exports = ({ items, discountType, discountValue = 0 }) => {
  if (!Array.isArray(items) || !items.length || !items.every(i => i && String(i.name || '').trim() &&
      num(i.qty) && i.qty > 0 && num(i.price) && num(i.discount, 100) && num(i.tax, 100)) || !num(discountValue))
    throw new Error('Check item name, quantity, price, discount and tax.');
  const lines = items.map(i => ({ name: String(i.name).trim(), qty: i.qty, price: i.price, discount: i.discount, tax: i.tax,
    taxable: i.qty * i.price * (1 - i.discount / 100) }));
  const subtotal = lines.reduce((s, l) => s + l.taxable, 0);
  const off = Math.min(subtotal, discountType === 'percent' ? subtotal * discountValue / 100 : discountValue);
  const keep = subtotal ? 1 - off / subtotal : 0; // bill discount tax se pehle lagta hai
  const tax = lines.reduce((s, l) => s + l.taxable * keep * l.tax / 100, 0);
  lines.forEach(l => l.taxable = r(l.taxable));
  return { lines, subtotal: r(subtotal), discount: r(off), tax: r(tax), total: r(r(subtotal) - r(off) + r(tax)) };
};
