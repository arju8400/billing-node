const PDF = require('pdfkit');
module.exports = (res, bill, s, thermal) => {
  const items = JSON.parse(bill.items), c = JSON.parse(bill.customer);
  const doc = new PDF(thermal ? { size: [227, 330 + items.length * 45], margin: 10 } : { size: 'A4', margin: 40 });
  res.type('pdf').attachment(`invoice-${bill.id}${thermal ? '-thermal' : ''}.pdf`);
  doc.pipe(res);
  const w = doc.page.width - doc.page.margins.left * 2, x = doc.page.margins.left, f = thermal ? 8 : 10;
  const line = (t, o = {}) => doc.text(t, x, doc.y, { width: w, ...o });
  const rule = () => { doc.moveTo(x, doc.y + 3).lineTo(x + w, doc.y + 3).stroke(); doc.y += 8; };
  doc.fillColor(s.color || '#000').fontSize(f * 1.8); line(s.shop || 'My Shop', { align: 'center' });
  doc.fillColor('#000').fontSize(f);
  for (const t of [s.address, s.gstin && 'GSTIN: ' + s.gstin]) if (t) line(t, { align: 'center' });
  rule(); line(`Invoice #${bill.id}    ${bill.created_at}`);
  line(['Customer: ' + (c.name || 'Walk-in'), c.phone, c.address, c.gstin && 'GSTIN: ' + c.gstin].filter(Boolean).join(', '));
  rule();
  for (const i of items) {
    if (!thermal && doc.y > 740) doc.addPage();
    line(i.name);
    line(`${i.qty} x ${i.price.toFixed(2)}  disc ${i.discount}%  tax ${i.tax}%  = ${i.taxable.toFixed(2)}`, { align: 'right' });
  }
  rule();
  for (const k of ['subtotal', 'discount', 'tax', 'total']) {
    doc.fontSize(k === 'total' ? f * 1.4 : f);
    line(`${k[0].toUpperCase() + k.slice(1)}: Rs. ${bill[k].toFixed(2)}`, { align: 'right' });
  }
  doc.fontSize(f); rule(); line(s.footer || 'Thank you!', { align: 'center' });
  doc.end();
};
