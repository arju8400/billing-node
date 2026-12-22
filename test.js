process.env.DB = ':memory:';
const app = require('./server');
const s = app.listen(0, async () => {
  const u = 'http://localhost:' + s.address().port + '/api/';
  let cookie = '';
  const call = (p, body) => fetch(u + p, { method: body ? 'POST' : 'GET', headers: { 'Content-Type': 'application/json', cookie }, body: body && JSON.stringify(body) });
  console.log('no login', (await call('bills')).status);
  cookie = (await call('login', { username: 'admin', password: 'secret1' })).headers.get('set-cookie').split(';')[0];
  console.log('bill', await (await call('bills', { customer: { name: 'A' }, items: [{ name: 'Pen', qty: 2, price: 100, discount: 0, tax: 18 }], discountType: 'percent', discountValue: 10 })).json());
  for (const p of ['bills/1/pdf', 'bills/1/pdf?thermal=1', 'export.csv', 'export.xlsx']) {
    const r = await call(p); console.log(p, r.status, (await r.arrayBuffer()).byteLength);
  }
  process.exit(0);
});
