import express from 'express'; import webpush from 'web-push';
import { DatabaseSync } from 'node:sqlite';
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { readdirSync, mkdirSync } from 'node:fs';
const E = process.env, TZ = E.TZ_NEGOCIO || 'America/Mexico_City';
if (!E.ADMIN_PASSWORD || E.ADMIN_PASSWORD.length < 10 || !E.SESSION_SECRET || E.SESSION_SECRET.length < 32)
  throw Error('Configura ADMIN_PASSWORD (10+) y SESSION_SECRET (32+) en .env');
const DIR = E.DATA_DIR || 'data'; mkdirSync(DIR, { recursive: true });
const db = new DatabaseSync(DIR + '/app.db');
db.exec(`PRAGMA journal_mode=WAL;
CREATE TABLE IF NOT EXISTS clientes(tel TEXT PRIMARY KEY, nombre TEXT);
CREATE TABLE IF NOT EXISTS reservas(id INTEGER PRIMARY KEY, token TEXT UNIQUE, tel TEXT REFERENCES clientes, nombre TEXT,
 paquete TEXT, vehiculo TEXT, precio REAL, fecha TEXT, hora TEXT, calle TEXT, numero TEXT, colonia TEXT, municipio TEXT,
 referencias TEXT, lat REAL, lng REAL, estado TEXT DEFAULT 'pendiente', creada TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE UNIQUE INDEX IF NOT EXISTS sin_duplicados ON reservas(fecha,hora) WHERE estado IN ('pendiente','confirmada','completada');
CREATE TABLE IF NOT EXISTS config(id INTEGER PRIMARY KEY CHECK(id=1), json TEXT);
CREATE TABLE IF NOT EXISTS push(endpoint TEXT PRIMARY KEY, json TEXT);`);

// Valores iniciales de ejemplo: el propietario los edita en el panel. Formato: un elemento por línea, campos con |
const inicial = { negocio:'Brillo a Domicilio', lema:'Tu auto impecable sin salir de casa', acerca:'Lavado y detallado a domicilio. Llevamos el equipo hasta tu puerta.',
  whatsapp:'', instagram:'', facebook:'', zona:'',
  paquetes:'Exterior | Carrocería, rines, llantas y cristales | 180\nCompleto | Exterior más aspirado y limpieza de tablero | 280\nPremium | Completo más cera y acondicionado de plásticos | 450',
  vehiculos:'Sedán o hatchback | 0\nSUV o crossover | 60\nPickup o van | 100',
  horarios:'09:00, 11:00, 13:00, 15:00, 17:00', diasCerrados:'0', fechasCerradas:'', opiniones:'',
  faqs:'¿Qué necesitan en mi domicilio? | Un espacio seguro para trabajar. Avísanos en referencias si no hay toma de agua o luz.\n¿Cómo cambio o cancelo mi cita? | Con el enlace privado que recibes al reservar.\n¿El precio es final? | Es estimado; lo confirmamos si el vehículo requiere trabajo adicional.' };
db.prepare('INSERT OR IGNORE INTO config VALUES(1,?)').run(JSON.stringify(inicial));
const cfg = () => ({ ...inicial, ...JSON.parse(db.prepare('SELECT json FROM config').get().json) });
const filas = s => String(s).split('\n').map(l => l.split('|').map(x => x.trim())).filter(f => f[0]);
const ahora = () => new Date().toLocaleString('sv-SE', { timeZone: TZ }).slice(0, 16);
function libres(fecha) {
  const c = cfg(), t = Date.parse(fecha + 'T12:00Z');
  if (!/^\d{4}-\d\d-\d\d$/.test(fecha) || !t || new Date(t).toISOString().slice(0, 10) !== fecha || t > Date.now() + 60 * 864e5) return [];
  if (c.diasCerrados.split(',').map(x => x.trim()).includes(String(new Date(t).getUTCDay())) || c.fechasCerradas.includes(fecha)) return [];
  const usados = db.prepare("SELECT hora FROM reservas WHERE fecha=? AND estado IN ('pendiente','confirmada','completada')").all(fecha).map(r => r.hora);
  return c.horarios.split(',').map(x => x.trim()).filter(h => /^\d\d:\d\d$/.test(h) && !usados.includes(h) && `${fecha} ${h}` > ahora());
}

const vapid = E.VAPID_PUBLIC_KEY && E.VAPID_PRIVATE_KEY;
if (vapid) webpush.setVapidDetails(E.VAPID_SUBJECT, E.VAPID_PUBLIC_KEY, E.VAPID_PRIVATE_KEY);
async function avisar(titulo, r) {
  const texto = `${titulo} #${r.id}: ${r.nombre}, ${r.paquete}, ${r.fecha} ${r.hora}`;
  if (vapid) for (const s of db.prepare('SELECT * FROM push').all())
    webpush.sendNotification(JSON.parse(s.json), JSON.stringify({ titulo, texto })).catch(e => {
      if ([404, 410].includes(e.statusCode)) db.prepare('DELETE FROM push WHERE endpoint=?').run(s.endpoint); else console.error('Push:', e.message); });
  if (E.WA_TOKEN && E.WA_PHONE_ID && E.WA_OWNER && E.WA_TEMPLATE) try {
    const res = await fetch(`https://graph.facebook.com/${E.WA_API_VERSION}/${E.WA_PHONE_ID}/messages`, { method: 'POST',
      headers: { Authorization: 'Bearer ' + E.WA_TOKEN, 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(10000),
      body: JSON.stringify({ messaging_product: 'whatsapp', to: E.WA_OWNER, type: 'template', template: { name: E.WA_TEMPLATE,
        language: { code: E.WA_LANG || 'es_MX' }, components: [{ type: 'body', parameters: [{ type: 'text', text: texto.replace(/\s+/g, ' ') }] }] } }) });
    if (!res.ok) console.error('WhatsApp:', await res.text());
  } catch (e) { console.error('WhatsApp:', e.message); }
}

const app = express(); app.set('trust proxy', Number(E.TRUST_PROXY || 0));
app.use(express.json({ limit: '50kb' }), (q, s, n) => { s.set({ 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'no-referrer' });
  if (q.path.startsWith('/api')) s.set('Cache-Control', 'no-store'); n(); });
app.use(express.static('public'));
const hits = new Map();
const limite = (max) => (q, s, n) => { const k = q.ip + q.route.path, t = Date.now(), a = (hits.get(k) || []).filter(x => t - x < 9e5);
  if (a.length >= max) return s.status(429).json({ error: 'Demasiados intentos. Espera 15 minutos.' }); hits.set(k, [...a, t]); n(); };
const mal = (s, m, c = 400) => s.status(c).json({ error: m });

app.get('/api/publico', (q, s) => { let fotos = []; try { fotos = readdirSync('public/galeria').filter(f => /\.(jpe?g|png|webp)$/i.test(f)).sort(); } catch {}
  s.json({ ...cfg(), fotos }); });
app.get('/api/libres', (q, s) => s.json(libres(String(q.query.fecha))));
app.post('/api/reservas', limite(8), (q, s) => {
  const b = q.body || {}, c = cfg(), v = k => String(b[k] ?? '').trim().slice(0, 200);
  const p = filas(c.paquetes).find(x => x[0] === v('paquete')), a = filas(c.vehiculos).find(x => x[0] === v('vehiculo'));
  const tel = v('telefono').replace(/\D/g, '');
  if (!p || !a || tel.length < 10 || tel.length > 13 || ['nombre', 'calle', 'numero', 'colonia', 'municipio'].some(k => !v(k)) || !b.acepto) return mal(s, 'Revisa los datos obligatorios.');
  if (!libres(v('fecha')).includes(v('hora'))) return mal(s, 'Ese horario ya no está disponible.', 409);
  const num = (x, m) => typeof x === 'number' && Math.abs(x) <= m ? x : null, token = randomBytes(24).toString('hex');
  try {
    db.prepare('INSERT INTO clientes VALUES(?,?) ON CONFLICT(tel) DO NOTHING').run(tel, v('nombre'));
    const { lastInsertRowid: id } = db.prepare(`INSERT INTO reservas(token,tel,nombre,paquete,vehiculo,precio,fecha,hora,calle,numero,colonia,municipio,referencias,lat,lng) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`)
      .run(token, tel, v('nombre'), p[0], a[0], (+p[2] || 0) + (+a[1] || 0), v('fecha'), v('hora'), v('calle'), v('numero'), v('colonia'), v('municipio'), v('referencias'), num(b.lat, 90), num(b.lng, 180));
    avisar('Nueva reservación', db.prepare('SELECT * FROM reservas WHERE id=?').get(id));
    s.json({ id: Number(id), token });
  } catch (e) { if (/UNIQUE/.test(e.message)) return mal(s, 'Ese horario acaba de ocuparse.', 409); throw e; }
});
// Gestión del cliente con enlace privado
const mia = t => db.prepare('SELECT id,nombre,paquete,fecha,hora,precio,estado FROM reservas WHERE token=?').get(t);
app.get('/api/cita/:t', (q, s) => { const r = mia(q.params.t); r ? s.json(r) : mal(s, 'Cita no encontrada', 404); });
app.post('/api/cita/:t', limite(10), (q, s) => {
  const r = mia(q.params.t), { accion, fecha, hora } = q.body || {};
  if (!r || !['pendiente', 'confirmada'].includes(r.estado)) return mal(s, 'La cita ya no se puede cambiar.');
  if (accion === 'cancelar') db.prepare("UPDATE reservas SET estado='cancelada' WHERE id=?").run(r.id);
  else { if (!libres(String(fecha)).includes(hora)) return mal(s, 'Horario no disponible.', 409);
    db.prepare("UPDATE reservas SET fecha=?,hora=?,estado='pendiente' WHERE id=?").run(fecha, hora, r.id); }
  const n = mia(q.params.t); avisar(accion === 'cancelar' ? 'Cita cancelada' : 'Cita modificada', n); s.json(n);
});

const firma = x => createHmac('sha256', E.SESSION_SECRET + E.ADMIN_PASSWORD).update(x).digest('hex');
const igual = (a, b) => timingSafeEqual(Buffer.from(firma(a)), Buffer.from(firma(b)));
app.post('/api/login', limite(5), (q, s) => {
  if (!igual(String(q.body?.password), E.ADMIN_PASSWORD)) return mal(s, 'Contraseña incorrecta', 401);
  const exp = String(Date.now() + 7 * 864e5);
  s.cookie('s', `${exp}.${firma(exp)}`, { httpOnly: true, sameSite: 'strict', secure: E.NODE_ENV === 'production', maxAge: 7 * 864e5 }).json({});
});
const admin = express.Router();
admin.use((q, s, n) => { const [exp, f] = (/(?:^|; )s=([^;]+)/.exec(q.headers.cookie || '')?.[1] || '').split('.');
  +exp > Date.now() && f && igual(f, firma(exp)) ? n() : mal(s, 'Inicia sesión', 401); });
admin.get('/datos', (q, s) => s.json({ reservas: db.prepare('SELECT * FROM reservas ORDER BY fecha DESC,hora DESC').all(), config: cfg(), vapid: vapid ? E.VAPID_PUBLIC_KEY : null }));
admin.post('/estado', (q, s) => { const { id, estado } = q.body;
  if (!['confirmada', 'rechazada', 'cancelada', 'completada'].includes(estado)) return mal(s, 'Estado inválido');
  const r = db.prepare('SELECT * FROM reservas WHERE id=?').get(Number(id));
  if (!r || !['pendiente', 'confirmada'].includes(r.estado)) return mal(s, 'La cita ya está cerrada');
  db.prepare('UPDATE reservas SET estado=? WHERE id=?').run(estado, r.id);
  if (estado === 'cancelada') avisar('Cita cancelada', r); s.json({}); });
admin.post('/config', (q, s) => { const c = Object.fromEntries(Object.keys(inicial).map(k => [k, String(q.body[k] ?? '')]));
  db.prepare('UPDATE config SET json=?').run(JSON.stringify(c)); s.json({}); });
admin.post('/push', (q, s) => { if (!String(q.body?.endpoint).startsWith('https://')) return mal(s, 'Suscripción inválida');
  db.prepare('INSERT OR REPLACE INTO push VALUES(?,?)').run(q.body.endpoint, JSON.stringify(q.body)); s.json({}); });
admin.post('/salir', (q, s) => s.clearCookie('s').json({}));
app.use('/api/admin', admin);
app.listen(E.PORT || 3000, () => console.log('Listo en puerto', E.PORT || 3000));
