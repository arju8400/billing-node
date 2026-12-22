const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
let customers = [];
async function api(url, body, method = body ? 'POST' : 'GET') {
  const res = await fetch('/api/' + url, { method, headers: { 'Content-Type': 'application/json' }, body: body && JSON.stringify(body) });
  const data = await res.json();
  if (!res.ok) { alert(data.error); throw new Error(data.error); }
  return data;
}
const form = f => Object.fromEntries(new FormData(f));
function addRow() {
  const tr = document.createElement('tr');
  tr.innerHTML = '<td><input required aria-label="Item">' + [['Quantity',1],['Price',''],['Discount',0],['Tax',0]]
    .map(([l,v]) => `<td><input type="number" min="0" step="any" value="${v}" required aria-label="${l}">`).join('') + '<td><button type="button" aria-label="Remove">×</button>';
  tr.querySelector('button').onclick = () => { if ($('rows').children.length > 1) { tr.remove(); preview(); } };
  $('rows').append(tr);
}
const items = () => [...$('rows').children].map(tr => {
  const [name, qty, price, discount, tax] = [...tr.querySelectorAll('input')].map(i => i.value);
  return { name, qty: +qty, price: +price, discount: +discount, tax: +tax };
});
function preview() {
  const list = items(), line = i => i.qty * i.price * (1 - i.discount / 100);
  const sub = list.reduce((s, i) => s + line(i), 0), v = +$('dval').value;
  const off = Math.min(sub, $('dtype').value === 'percent' ? sub * v / 100 : v);
  const tax = list.reduce((s, i) => s + line(i) * (sub ? 1 - off / sub : 0) * i.tax / 100, 0);
  $('total').textContent = `Tax ₹${tax.toFixed(2)}, total ₹${(sub - off + tax).toFixed(2)}`;
}
const pdfLinks = id => `<a href="/api/bills/${id}/pdf">A4 PDF</a> <a href="/api/bills/${id}/pdf?thermal=1">Thermal PDF</a>`;
async function loadHistory() {
  const p = new URLSearchParams({ search: $('search').value, from: $('from').value, to: $('to').value });
  $('csv').href = '/api/export.csv?' + p; $('xlsx').href = '/api/export.xlsx?' + p;
  const bills = await api('bills?' + p);
  $('list').innerHTML = bills.length ? '<table><tr><th>No.<th>Date<th>Customer<th>Total<th>Invoice' + bills.map(b =>
    `<tr><td>${b.id}<td>${b.created_at}<td>${esc(JSON.parse(b.customer).name || 'Walk-in')}<td>₹${b.total.toFixed(2)}<td>${pdfLinks(b.id)}`).join('') + '</table>' : 'No bills found.';
}
async function show() {
  const page = location.hash.slice(1) || 'bill';
  document.querySelectorAll('section').forEach(s => s.hidden = s.id !== page);
  customers = await api('customers');
  $('cl').innerHTML = customers.map(c => `<option value="${esc(c.name)}">`).join('');
  $('clist').innerHTML = '<table><tr><th>Name<th>Phone<th>Address<th>GSTIN' + customers.map(c =>
    `<tr><td>${esc(c.name)}<td>${esc(c.phone)}<td>${esc(c.address)}<td>${esc(c.gstin)}`).join('') + '</table>';
  if (page === 'history') loadHistory();
  if (page === 'settings') for (const [k, v] of Object.entries(await api('settings'))) if (v) $('sf').elements[k].value = v;
}
async function start() {
  const { user, setup } = await api('me');
  $('login').hidden = !!user; $('app').hidden = !user;
  if (setup) $('lt').textContent = 'Create admin account';
  if (!user) return;
  document.querySelectorAll('.adm').forEach(e => e.hidden = user.role !== 'admin');
  show();
}
$('login').onsubmit = async e => { e.preventDefault(); await api('login', form(e.target)); location.reload(); };
$('out').onclick = async () => { await api('logout', {}); location.reload(); };
$('add').onclick = addRow;
$('bf').oninput = preview;
$('cname').onchange = () => {
  const c = customers.find(c => c.name === $('cname').value);
  if (c) for (const k of ['phone', 'address', 'gstin']) $('c' + k).value = c[k];
};
$('bf').onsubmit = async e => {
  e.preventDefault();
  const customer = Object.fromEntries(['name','phone','address','gstin'].map(k => [k, $('c' + k).value]));
  const b = await api('bills', { customer, items: items(), discountType: $('dtype').value, discountValue: +$('dval').value });
  $('done').innerHTML = `Bill #${b.id} saved, ₹${b.total.toFixed(2)}. ${pdfLinks(b.id)}`;
  e.target.reset(); $('rows').innerHTML = ''; addRow(); preview(); show();
};
['search','from','to'].forEach(i => $(i).oninput = loadHistory);
$('sf').onsubmit = async e => { e.preventDefault(); await api('settings', form(e.target), 'PUT'); $('msg').textContent = 'Template saved.'; };
$('uf').onsubmit = async e => { e.preventDefault(); await api('users', form(e.target)); e.target.reset(); $('msg').textContent = 'Staff added.'; };
window.onhashchange = () => { $('msg').textContent = ''; show(); };
addRow(); preview(); start();
