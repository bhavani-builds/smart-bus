import express from 'express';
import cors from 'cors';
import http from 'http';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import { Server } from 'socket.io';
import { User, Bus, Notice } from './models.js';

const { PORT = 5000, MONGO_URI, JWT_SECRET, CLIENT_URL } = process.env;
if (!JWT_SECRET || JWT_SECRET.length < 16) throw new Error('JWT_SECRET must be 16+ characters');
const app = express();
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: CLIENT_URL } });
app.use(cors({ origin: CLIENT_URL }), express.json({ limit: '10kb' }));

const fail = (res, code, error) => res.status(code).json({ error });
const text = (v, min = 1, max = 300) => typeof v === 'string' && v.trim().length >= min && v.length <= max;
const userFrom = token => User.findById(jwt.verify(token, JWT_SECRET).id);
const auth = (...roles) => async (req, res, next) => {
  try { req.user = await userFrom(req.headers.authorization?.split(' ')[1]); }
  catch { return fail(res, 401, 'Please log in again'); }
  if (!req.user) return fail(res, 401, 'Please log in again');
  if (roles.length && !roles.includes(req.user.role)) return fail(res, 403, 'Not allowed');
  next();
};
const session = u => ({
  token: jwt.sign({ id: u.id }, JWT_SECRET, { expiresIn: '8h' }),
  user: { id: u.id, name: u.name, username: u.username, email: u.email, role: u.role, bus: u.bus }
});
// Students see live location only for their own bus
const view = (bus, user) => {
  const b = bus.toObject();
  if (user.role !== 'admin' && String(user.bus) !== String(b._id)) delete b.location;
  return b;
};
const publish = bus => io.to(`bus:${bus.id}`).to('admin').emit('bus:update', bus.toObject());
const notify = async (bus, kind, message) => {
  const n = await Notice.create({ bus, kind, message });
  const target = kind === 'issue' ? io.to('admin') : bus ? io.to(`bus:${bus}`).to('admin') : io;
  target.emit('alert', n);
};

app.post('/api/register', async (req, res) => {
  const { name, username, email, password } = req.body ?? {};
  if (!text(name, 2, 60) || !/^\w{3,30}$/.test(username) || !/^\S+@\S+\.\S+$/.test(email) || !text(password, 8, 72))
    return fail(res, 400, 'Enter a name, username (3+ letters or numbers), valid email and password (8+ characters)');
  if (await User.exists({ $or: [{ username: username.toLowerCase() }, { email: email.toLowerCase() }] }))
    return fail(res, 409, 'Username or email already registered');
  const user = await User.create({ name, username, email, password: await bcrypt.hash(password, 12) });
  res.status(201).json(session(user));
});
app.post('/api/login', async (req, res) => {
  const { login, password } = req.body ?? {};
  if (!text(login) || !text(password)) return fail(res, 400, 'Enter your login and password');
  const id = login.toLowerCase();
  const user = await User.findOne({ $or: [{ username: id }, { email: id }] }).select('+password');
  if (!user || !(await bcrypt.compare(password, user.password))) return fail(res, 401, 'Wrong login or password');
  res.json(session(user));
});
app.get('/api/buses', auth(), async (req, res) =>
  res.json((await Bus.find().sort('number')).map(b => view(b, req.user))));
app.put('/api/my-bus', auth('student'), async (req, res) => {
  const id = req.body?.bus;
  if (!mongoose.isValidObjectId(id) || !(await Bus.exists({ _id: id }))) return fail(res, 400, 'Unknown bus');
  const mine = `user:${req.user.id}`;
  if (req.user.bus) io.in(mine).socketsLeave(`bus:${req.user.bus}`);
  io.in(mine).socketsJoin(`bus:${id}`);
  req.user.bus = id;
  await req.user.save();
  res.json(session(req.user).user);
});
app.get('/api/notices', auth(), async (req, res) => {
  const filter = req.user.role === 'admin' ? {} : { kind: { $ne: 'issue' }, bus: { $in: [null, req.user.bus] } };
  res.json(await Notice.find(filter).sort('-createdAt').limit(20));
});
app.post('/api/notices', auth('admin', 'student'), async (req, res) => {
  const { message } = req.body ?? {};
  if (!text(message, 3)) return fail(res, 400, 'Write a message of 3 to 300 characters');
  const student = req.user.role === 'student';
  await notify(student ? req.user.bus : null, student ? 'issue' : 'info', student ? `${req.user.name}: ${message}` : message);
  res.status(201).json({ ok: true });
});
app.patch('/api/bus', auth('driver'), async (req, res) => {
  const { active, status, reason = '', delayMin = 0, alternative = '' } = req.body ?? {};
  const bus = await Bus.findById(req.user.bus);
  if (!bus) return fail(res, 404, 'No bus assigned');
  if (typeof active === 'boolean') bus.active = active;
  if (status) {
    if (status === 'breakdown' && !text(reason, 3)) return fail(res, 400, 'Describe the breakdown');
    if (!(delayMin >= 0 && delayMin <= 600)) return fail(res, 400, 'Delay must be 0 to 600 minutes');
    Object.assign(bus, { status, reason, delayMin, alternative });
  }
  await bus.save();
  publish(bus);
  if (status) await notify(bus._id, status === 'breakdown' ? 'alert' : 'info',
    `${bus.number} is ${status}. ${reason} ${delayMin ? `Delay about ${delayMin} min.` : ''} ${alternative ? `Alternative: ${alternative}` : ''}`);
  res.json(bus);
});

io.use(async (socket, next) => {
  try { socket.user = await userFrom(socket.handshake.auth.token); next(socket.user ? undefined : new Error('unauthorized')); }
  catch { next(new Error('unauthorized')); }
});
io.on('connection', socket => {
  const { id, role, bus } = socket.user;
  socket.join(`user:${id}`);
  if (role === 'admin') socket.join('admin');
  if (bus) socket.join(`bus:${bus}`);
  socket.on('location', async data => {
    const { lat, lng, speed = 0, simulated } = data ?? {};
    if (role !== 'driver' || !(Math.abs(lat) <= 90 && Math.abs(lng) <= 180 && speed >= 0 && speed < 200)) return;
    try {
      const updated = await Bus.findOneAndUpdate({ _id: bus, active: true },
        { location: { lat, lng, speed, simulated: !!simulated, at: new Date() } }, { new: true });
      if (updated) publish(updated);
    } catch (e) { console.error(e.message); }
  });
});
app.use((err, req, res, next) => { console.error(err); fail(res, err.status || 500, 'Request failed'); });
await mongoose.connect(MONGO_URI);
server.listen(PORT, () => console.log(`API on port ${PORT}`));
