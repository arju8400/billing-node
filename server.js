const express = require('express'), crypto = require('crypto'), path = require('path');
const ExcelJS = require('exceljs');
const db = require('./db'), calc = require('./calc'), pdf = require('./pdf');
const app = express(), sessions = new Map();
app.use(express.json(), express.static(path.join(__dirname, 'public')));
const q = (sql, ...a) => db.prepare(sql).all(...a);
const run = (sql, ...a) => db.prepare(sql).run(...a);
const hash = (p, salt = crypto.randomBytes(16).toString('hex')) => salt + ':' + crypto.scryptSync(p, salt, 32).toString('hex');
const bad = (res, error, code = 400) => res.status(code).json({ error });
const sid = req => /sid=([a-f0-9]+)/.exec(req.headers.cookie || '')?.[1];
const addUser = (b, role) => {
  if (!b.username?.trim() || String(b.password || '').length < 6) throw new Error('Username and a 6+ character password needed.');
  run('INSERT INTO users(username,hash,role) VALUES(?,?,?)', b.username.trim(), hash(String(b.password)), role);
};
const settings = () => Object.fromEntries(q('SELECT * FROM settings').map(x => [x.key, x.value]));

app.get('/api/me', (req, res) => res.json({ user: sessions.get(sid(req)) || null, setup: !q('SELECT 1 FROM users').length }));
app.post('/api/login', (req, res) => {
  if (!q('SELECT 1 FROM users').length) addUser(req.body, 'admin'); // pehla account admin
  const u = q('SELECT * FROM users WHERE username=?', String(req.body.username || '').trim())[0];
  if (!u || hash(String(req.body.password), u.hash.split(':')[0]) !== u.hash) return bad(res, 'Wrong username or password.', 401);
  const id = crypto.randomBytes(24).toString('hex');
  sessions.set(id, { username: u.username, role: u.role });
  res.cookie('sid', id, { httpOnly: true, sameSite: 'strict' }).json({});
});
app.use('/api', (req, res, next) => (req.user = sessions.get(sid(req))) ? next() : bad(res, 'Please log in.', 401));
const admin = (req, res, next) => req.user.role === 'admin' ? next() : bad(res, 'Only admin can do this.', 403);
app.post('/api/logout', (req, res) => { sessions.delete(sid(req)); res.json({}); });
app.post('/api/users', admin, (req, res) => { addUser(req.body, 'staff'); res.json({}); });
app.get('/api/settings', (req, res) => res.json(settings()));
app.put('/api/settings', admin, (req, res) => {
  for (const k of ['shop', 'address', 'gstin', 'footer', 'color'])
    run('INSERT OR REPLACE INTO settings VALUES(?,?)', k, String(req.body[k] || ''));
  res.json({});
});
app.get('/api/customers', (req, res) => res.json(q('SELECT * FROM customers ORDER BY name')));
app.post('/api/bills', (req, res) => {
  const t = calc(req.body), c = req.body.customer || {};
  const cust = Object.fromEntries(['name', 'phone', 'address', 'gstin'].map(k => [k, String(c[k] || '').trim()]));
  if (cust.name && !q('SELECT 1 FROM customers WHERE name=? AND phone=?', cust.name, cust.phone).length)
    run('INSERT INTO customers(name,phone,address,gstin) VALUES(?,?,?,?)', ...Object.values(cust));
  const id = run('INSERT INTO bills(customer,items,subtotal,discount,tax,total) VALUES(?,?,?,?,?,?)',
    JSON.stringify(cust), JSON.stringify(t.lines), t.subtotal, t.discount, t.tax, t.total).lastInsertRowid;
  res.json({ id: Number(id), total: t.total });
});
const find = ({ search = '', from = '', to = '' }) => q('SELECT * FROM bills ORDER BY id DESC').filter(b => {
  const c = JSON.parse(b.customer), day = b.created_at.slice(0, 10);
  return `#${b.id} ${c.name} ${c.phone}`.toLowerCase().includes(String(search).toLowerCase()) && (!from || day >= from) && (!to || day <= to);
});
app.get('/api/bills', (req, res) => res.json(find(req.query)));
app.get('/api/bills/:id/pdf', (req, res) => {
  const b = q('SELECT * FROM bills WHERE id=?', Number(req.params.id))[0];
  b ? pdf(res, b, settings(), req.query.thermal === '1') : bad(res, 'Bill not found.', 404);
});
app.get('/api/export.:type', async (req, res) => {
  if (!['csv', 'xlsx'].includes(req.params.type)) return bad(res, 'Unknown format.', 404);
  const wb = new ExcelJS.Workbook(), ws = wb.addWorksheet('Bills');
  ws.addRow(['Invoice', 'Date', 'Customer', 'Phone', 'Subtotal', 'Discount', 'Tax', 'Total']);
  const safe = s => /^[=+\-@]/.test(s) ? "'" + s : s; // CSV formula injection se bachav
  for (const b of find(req.query)) {
    const c = JSON.parse(b.customer);
    ws.addRow([b.id, b.created_at, safe(c.name), safe(c.phone), b.subtotal, b.discount, b.tax, b.total]);
  }
  res.attachment('bills.' + req.params.type);
  await wb[req.params.type].write(res);
  res.end();
});
app.use((err, req, res, next) => bad(res, /UNIQUE/.test(err.message) ? 'Username already exists.' : err.message));
if (require.main === module) app.listen(3000, () => console.log('Open http://localhost:3000'));
module.exports = app;
