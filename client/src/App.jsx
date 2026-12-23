import { useEffect, useRef, useState } from 'react';
import { io } from 'socket.io-client';
import { api, URL } from './api.js';
import Map from './Map.jsx';

const badge = { running: 'bg-green-100 text-green-800', delayed: 'bg-amber-100 text-amber-800', breakdown: 'bg-red-100 text-red-800', maintenance: 'bg-slate-200' };
const Badge = ({ s }) => <span className={`rounded px-2 py-1 text-sm ${badge[s]}`}>{s}</span>;

const km = (a, b) => {
  const r = Math.PI / 180;
  const h = Math.sin((b.lat - a.lat) * r / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin((b.lng - a.lng) * r / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
};
// Estimate: find the route segment the bus is on, then add distances up to the chosen stop
function eta(bus, i) {
  const p = bus.location, s = bus.route.stops;
  if (!bus.active || p?.lat == null) return 'Trip not live';
  if (bus.status === 'breakdown' || bus.status === 'maintenance') return 'Unavailable';
  const detour = s.slice(1).map((b, k) => km(s[k], p) + km(p, b) - km(s[k], b));
  const next = detour.indexOf(Math.min(...detour)) + 1;
  if (i < next) return 'Passed';
  let d = km(p, s[next]);
  for (let k = next; k < i; k++) d += km(s[k], s[k + 1]);
  const speed = p.speed > 5 ? p.speed : 25;
  return `about ${Math.ceil(d / speed * 60 + (bus.delayMin || 0))} min (estimate)`;
}

function Auth({ onLogin }) {
  const [register, setRegister] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit(e) {
    e.preventDefault(); setBusy(true); setError('');
    try { onLogin(await api(register ? 'register' : 'login', 'POST', Object.fromEntries(new FormData(e.target)))); }
    catch (err) { setError(err.message); }
    setBusy(false);
  }
  return (
    <form key={String(register)} onSubmit={submit} className="panel mx-auto mt-12 max-w-sm">
      <h1 className="text-2xl font-bold">Smart Student Bus</h1>
      {register ? <>
        <input name="name" placeholder="Full name" required />
        <input name="username" placeholder="Username" required />
        <input name="email" type="email" placeholder="Email" required />
      </> : <input name="login" placeholder="Username or email" required />}
      <input name="password" type="password" placeholder="Password" minLength={8} required />
      {error && <p role="alert" className="text-red-700">{error}</p>}
      <button disabled={busy}>{busy ? 'Please wait…' : register ? 'Create account' : 'Log in'}</button>
      <button type="button" className="ml-2 !bg-slate-500" onClick={() => setRegister(!register)}>{register ? 'Back to login' : 'Register'}</button>
    </form>
  );
}

function Driver({ bus, socket, run }) {
  const [mode, setMode] = useState(null);
  const step = useRef(0);
  useEffect(() => {
    if (!mode || !bus.active) return;
    if (mode === 'real') {
      const id = navigator.geolocation.watchPosition(
        p => socket.emit('location', { lat: p.coords.latitude, lng: p.coords.longitude, speed: (p.coords.speed || 0) * 3.6 }),
        e => { alert(`Location error: ${e.message}`); setMode(null); },
        { enableHighAccuracy: true });
      return () => navigator.geolocation.clearWatch(id);
    }
    const s = bus.route.stops;
    const timer = setInterval(() => {
      const t = (step.current++ % ((s.length - 1) * 15 + 1)) / 15;
      const k = Math.min(Math.floor(t), s.length - 2), f = t - k;
      socket.emit('location', { lat: s[k].lat + (s[k + 1].lat - s[k].lat) * f, lng: s[k].lng + (s[k + 1].lng - s[k].lng) * f, speed: 25, simulated: true });
    }, 2000);
    return () => clearInterval(timer);
  }, [mode, bus.active, bus._id, socket]);

  const update = e => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.target));
    run(() => api('bus', 'PATCH', { ...f, delayMin: Number(f.delayMin) }));
  };
  return <div className="grid gap-4 md:grid-cols-2">
    <div className="panel">
      <h2 className="font-bold">{bus.number}: trip</h2>
      <button onClick={() => { step.current = 0; setMode(null); run(() => api('bus', 'PATCH', { active: !bus.active })); }}>{bus.active ? 'End trip' : 'Start trip'}</button>
      {bus.active && <div className="flex flex-wrap gap-2">
        <button onClick={() => setMode('real')}>Share live GPS</button>
        <button onClick={() => setMode('sim')}>Run simulated GPS</button>
        <p className="w-full">{mode === 'sim' ? 'SIMULATED GPS (demo)' : mode === 'real' ? 'Sharing real location' : 'Location not shared'}</p>
      </div>}
    </div>
    <form onSubmit={update} className="panel">
      <select name="status" defaultValue={bus.status}>{Object.keys(badge).map(s => <option key={s}>{s}</option>)}</select>
      <input name="reason" placeholder="Reason (required for breakdown)" />
      <input name="delayMin" type="number" min="0" max="600" placeholder="Estimated delay (minutes)" />
      <input name="alternative" placeholder="Alternative bus information" />
      <button>Update status</button>
    </form>
  </div>;
}

function Dashboard({ user, setUser, logout }) {
  const [buses, setBuses] = useState(null);
  const [notices, setNotices] = useState([]);
  const [socket, setSocket] = useState(null);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');

  const load = () => Promise.all([api('buses'), api('notices')])
    .then(([b, n]) => { setBuses(b); setNotices(n); setError(''); })
    .catch(e => setError(e.message));
  useEffect(() => { load(); }, [user.bus]);
  useEffect(() => {
    const s = io(URL, { auth: { token: sessionStorage.getItem('token') } });
    s.on('connect', load);
    s.on('bus:update', bus => setBuses(list => list?.map(b => b._id === bus._id ? bus : b)));
    s.on('alert', n => setNotices(list => [n, ...list]));
    s.on('connect_error', e => setError(`Live updates: ${e.message}`));
    setSocket(s);
    return () => s.disconnect();
  }, []);

  const run = async fn => { try { await fn(); setError(''); } catch (e) { setError(e.message); } };
  const send = e => {
    e.preventDefault();
    const form = e.target;
    run(async () => { await api('notices', 'POST', { message: form.message.value }); form.reset(); });
  };
  if (!buses) return <p className="p-6">{error || 'Loading buses…'}</p>;
  const mine = buses.find(b => b._id === user.bus);
  const found = buses.filter(b => `${b.number} ${b.route.name}`.toLowerCase().includes(query.toLowerCase()));
  const shown = user.role === 'admin' ? buses : mine ? [mine] : [];

  return <main className="mx-auto max-w-5xl space-y-4 p-4">
    <header className="flex items-center justify-between gap-2">
      <h1 className="text-xl font-bold">{user.name} ({user.role})</h1>
      <button onClick={logout}>Log out</button>
    </header>
    {error && <p role="alert" className="text-red-700">{error}</p>}
    {shown.filter(b => b.status === 'breakdown').map(b => <p key={b._id} role="alert" className="rounded bg-red-700 p-3 text-white">
      {b.number} has broken down: {b.reason}. {b.alternative && `Alternative: ${b.alternative}`}</p>)}
    {user.role === 'driver' && mine && socket && <Driver bus={mine} socket={socket} run={run} />}
    {user.role === 'student' && <div className="panel">
      <input placeholder="Search by bus number or route" value={query} onChange={e => setQuery(e.target.value)} />
      {found.map(b => <div key={b._id} className="flex items-center justify-between gap-2">
        <span>{b.number}, {b.route.name} <Badge s={b.status} /></span>
        <button disabled={b._id === user.bus} onClick={() => run(async () => setUser(await api('my-bus', 'PUT', { bus: b._id })))}>{b._id === user.bus ? 'Selected' : 'Select'}</button>
      </div>)}
      {!found.length && <p>No bus matches your search.</p>}
    </div>}
    <Map buses={shown} />
    {shown.map(b => <section key={b._id} className="panel">
      <h2 className="font-bold">{b.number}, {b.route.name} <Badge s={b.status} /></h2>
      <ul>{b.route.stops.map((s, i) => <li key={s.name} className="flex justify-between gap-2"><span>{s.name}</span><span>{eta(b, i)}</span></li>)}</ul>
    </section>)}
    <section className="panel">
      <h2 className="font-bold">Notifications</h2>
      {user.role !== 'driver' && <form onSubmit={send} className="flex gap-2">
        <input name="message" minLength={3} required placeholder={user.role === 'admin' ? 'Message to everyone' : 'Report an issue to admin'} />
        <button>Send</button>
      </form>}
      {notices.map(n => <p key={n._id} className={n.kind === 'alert' ? 'text-red-700' : ''}>{n.message}</p>)}
      {!notices.length && <p>No notifications yet.</p>}
    </section>
  </main>;
}

export default function App() {
  const [user, setUser] = useState(() => JSON.parse(sessionStorage.getItem('user')));
  const save = u => { sessionStorage.setItem('user', JSON.stringify(u)); setUser(u); };
  if (!user) return <div className="p-4"><Auth onLogin={({ token, user }) => { sessionStorage.setItem('token', token); save(user); }} /></div>;
  return <Dashboard key={user.id} user={user} setUser={save} logout={() => { sessionStorage.clear(); setUser(null); }} />;
}
