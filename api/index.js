const express = require('express'), mongoose = require('mongoose'), bcrypt = require('bcryptjs'),
  jwt = require('jsonwebtoken'), crypto = require('crypto'), rateLimit = require('express-rate-limit');
const { Schema, model } = mongoose;
const ID = Schema.Types.ObjectId;

const Org = model('Org', new Schema({ name: { type: String, required: true, trim: true }, code: { type: String, unique: true }, admin: ID, drawn: { type: Boolean, default: false } }));
const User = model('User', new Schema({ name: { type: String, required: true, trim: true }, email: { type: String, unique: true, lowercase: true, required: true }, password: String, org: ID, role: { type: String, default: 'member' }, resetHash: String, resetExp: Date }));
const Wish = model('Wish', new Schema({ user: ID, org: ID, name: { type: String, required: true, trim: true, maxlength: 120 }, description: { type: String, maxlength: 1000 }, url: String, image: String, price: { type: Number, min: 0 }, important: { type: Boolean, default: false }, chosen: { type: Boolean, default: false } }, { timestamps: true }));
// unique indexes guarantee one Santa per giver and one Santa per receiver
const Assignment = model('Assignment', new Schema({ org: ID, giver: { type: ID, unique: true }, receiver: { type: ID, unique: true } }));

const app = express();
app.set('trust proxy', 1);
app.use(express.json({ limit: '100kb' }));
// Serverless: reuse one MongoDB connection across requests
let conn;
app.use(async (q, s, n) => {
  try {
    if (!process.env.MONGO_URI || !process.env.JWT_SECRET) throw new Error('MONGO_URI and JWT_SECRET must be set');
    await (conn = conn || mongoose.connect(process.env.MONGO_URI, { serverSelectionTimeoutMS: 8000 }));
    n();
  } catch (e) { conn = null; console.error(e); s.status(500).json({ error: 'Database is unavailable.' }); }
});
const baseUrl = q => process.env.APP_URL || `${q.headers['x-forwarded-proto'] || 'https'}://${q.headers.host}`;
const wrap = f => (q, s, n) => f(q, s, n).catch(n);
const sign = u => jwt.sign({ id: u._id }, process.env.JWT_SECRET, { expiresIn: '7d' });
const httpUrl = v => (/^https?:\/\/\S+$/i.test(v || '') ? v : '');
const userOut = u => ({ id: u._id, name: u.name, email: u.email, role: u.role });

const auth = wrap(async (q, s, n) => {
  try {
    const { id } = jwt.verify((q.headers.authorization || '').replace('Bearer ', ''), process.env.JWT_SECRET);
    q.user = await User.findById(id); if (!q.user) throw 0;
  } catch { return s.status(401).json({ error: 'Please log in again.' }); }
  n();
});
const admin = (q, s, n) => (q.user.role === 'admin' ? n() : s.status(403).json({ error: 'Admins only.' }));
app.use('/api/auth', rateLimit({ windowMs: 15 * 60e3, max: 50 }));

app.post('/api/auth/register', wrap(async (q, s) => {
  const { name, email, password, orgName, orgCode } = q.body;
  if (!name || !email || !password || password.length < 8) return s.status(400).json({ error: 'Name, email and a password of 8+ characters are required.' });
  let org, role = 'member';
  if (orgName) { org = await Org.create({ name: orgName, code: crypto.randomBytes(3).toString('hex').toUpperCase() }); role = 'admin'; }
  else {
    org = await Org.findOne({ code: String(orgCode || '').toUpperCase() });
    if (!org) return s.status(400).json({ error: 'Organization code not found.' });
    if (org.drawn) return s.status(400).json({ error: 'The draw has already happened for this organization.' });
  }
  const user = await User.create({ name, email, password: await bcrypt.hash(password, 12), org: org._id, role });
  if (role === 'admin') await Org.updateOne({ _id: org._id }, { admin: user._id });
  s.json({ token: sign(user), user: userOut(user) });
}));
app.post('/api/auth/login', wrap(async (q, s) => {
  const u = await User.findOne({ email: String(q.body.email || '').toLowerCase() });
  if (!u || !(await bcrypt.compare(q.body.password || '', u.password))) return s.status(401).json({ error: 'Email or password is incorrect.' });
  s.json({ token: sign(u), user: userOut(u) });
}));
const sendReset = (u, link) => console.log(`Password reset for ${u.email}: ${link}`);
app.post('/api/auth/forgot', wrap(async (q, s) => {
  const u = await User.findOne({ email: String(q.body.email || '').toLowerCase() });
  if (u) {
    const t = crypto.randomBytes(32).toString('hex');
    u.resetHash = crypto.createHash('sha256').update(t).digest('hex'); u.resetExp = Date.now() + 3600e3; await u.save();
    sendReset(u, `${baseUrl(q)}/?reset=${t}`);
  }
  s.json({ ok: true });
}));
app.post('/api/auth/reset', wrap(async (q, s) => {
  const { token, password } = q.body;
  if (!password || password.length < 8) return s.status(400).json({ error: 'Password must be 8+ characters.' });
  const u = await User.findOne({ resetHash: crypto.createHash('sha256').update(String(token)).digest('hex'), resetExp: { $gt: Date.now() } });
  if (!u) return s.status(400).json({ error: 'Reset link is invalid or expired.' });
  u.password = await bcrypt.hash(password, 12); u.resetHash = u.resetExp = undefined; await u.save();
  s.json({ ok: true });
}));

app.get('/api/me', auth, wrap(async (q, s) => {
  const org = await Org.findById(q.user.org);
  s.json({ user: userOut(q.user), org: { name: org.name, drawn: org.drawn, code: q.user.role === 'admin' ? org.code : undefined } });
}));
app.patch('/api/me', auth, wrap(async (q, s) => {
  const name = String(q.body.name || '').trim();
  const email = String(q.body.email || '').trim().toLowerCase();
  if (!name || !email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return s.status(400).json({ error: 'A name and valid email address are required.' });
  }
  q.user.name = name;
  q.user.email = email;
  await q.user.save();
  s.json({ user: userOut(q.user) });
}));
app.post('/api/me/password', auth, wrap(async (q, s) => {
  const { currentPassword, newPassword } = q.body;
  if (!currentPassword || !newPassword || newPassword.length < 8) {
    return s.status(400).json({ error: 'Enter your current password and a new password of 8+ characters.' });
  }
  if (!(await bcrypt.compare(currentPassword, q.user.password))) {
    return s.status(400).json({ error: 'Current password is incorrect.' });
  }
  q.user.password = await bcrypt.hash(newPassword, 12);
  await q.user.save();
  s.json({ ok: true });
}));

// Admin sees who has joined, never who is assigned to whom.
app.get('/api/org/members', auth, admin, wrap(async (q, s) => s.json(await User.find({ org: q.user.org }).select('name email role'))));
app.post('/api/org/draw', auth, admin, wrap(async (q, s) => {
  const members = await User.find({ org: q.user.org }).select('_id');
  if (members.length < 3) return s.status(400).json({ error: 'You need at least 3 participants to draw.' });
  const org = await Org.findOneAndUpdate({ _id: q.user.org, drawn: false }, { drawn: true });
  if (!org) return s.status(409).json({ error: 'The draw is already done and cannot be repeated.' });
  const ids = members.map(m => m._id);
  for (let i = ids.length - 1; i > 0; i--) { const j = crypto.randomInt(i + 1); [ids[i], ids[j]] = [ids[j], ids[i]]; }
  // shuffled ring: each person gives to the next -> no self-assignment, exactly one in and one out
  try { await Assignment.insertMany(ids.map((g, i) => ({ org: q.user.org, giver: g, receiver: ids[(i + 1) % ids.length] }))); }
  catch (e) { await Org.updateOne({ _id: q.user.org }, { drawn: false }); await Assignment.deleteMany({ org: q.user.org }); throw e; }
  s.json({ ok: true });
}));

const pick = b => ({ name: b.name, description: b.description, url: httpUrl(b.url), image: httpUrl(b.image), price: b.price === '' || b.price == null ? undefined : Number(b.price), important: !!b.important });
app.get('/api/wishlist', auth, wrap(async (q, s) => s.json(await Wish.find({ user: q.user._id }).select('-chosen').sort('-important -createdAt'))));
app.post('/api/wishlist', auth, wrap(async (q, s) => { const w = await Wish.create({ ...pick(q.body), user: q.user._id, org: q.user.org }); s.json(await Wish.findById(w._id).select('-chosen')); }));
app.put('/api/wishlist/:id', auth, wrap(async (q, s) => {
  const w = await Wish.findOneAndUpdate({ _id: q.params.id, user: q.user._id }, pick(q.body), { new: true, runValidators: true }).select('-chosen');
  w ? s.json(w) : s.status(404).json({ error: 'Item not found.' });
}));
app.delete('/api/wishlist/:id', auth, wrap(async (q, s) => { await Wish.deleteOne({ _id: q.params.id, user: q.user._id }); s.json({ ok: true }); }));

app.get('/api/assignment', auth, wrap(async (q, s) => {
  const a = await Assignment.findOne({ giver: q.user._id });
  if (!a) return s.json({ drawn: false });
  const person = await User.findById(a.receiver).select('name email');
  s.json({ drawn: true, person, wishes: await Wish.find({ user: a.receiver }).sort('-important -createdAt') });
}));
app.patch('/api/assignment/wishes/:id/choose', auth, wrap(async (q, s) => {
  const a = await Assignment.findOne({ giver: q.user._id });
  const w = a && await Wish.findOne({ _id: q.params.id, user: a.receiver });
  if (!w) return s.status(404).json({ error: 'Item not found.' });
  w.chosen = !w.chosen; await w.save(); s.json(w);
}));

app.use((e, q, s, n) => {
  if (e.code === 11000) return s.status(400).json({ error: 'That email is already registered.' });
  if (e.name === 'ValidationError') return s.status(400).json({ error: Object.values(e.errors)[0].message });
  console.error(e); s.status(500).json({ error: 'Something went wrong.' });
});
module.exports = app;
