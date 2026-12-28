const $ = s => document.querySelector(s), f = $('#f'), cambio = $('#cambio');
const el = (t, x, c) => Object.assign(document.createElement(t), { textContent: x || '', className: c || '' });
const filas = s => s.split('\n').map(l => l.split('|').map(x => x.trim())).filter(a => a[0]);
const api = async (u, body) => { const r = await fetch(u, body && { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const d = await r.json(); if (!r.ok) throw Error(d.error); return d; };
let c, gps = {}, token = new URLSearchParams(location.hash.slice(1)).get('cita');
function chips(s) { let d = s.nextElementSibling;
  if (!d?.classList.contains('chips')) { d = el('div', '', 'chips'); s.after(d); }
  d.replaceChildren(...[...s.options].map(o => { if (!o.value) return el('p', o.text);
    const b = el('button', o.text); b.type = 'button'; b.setAttribute('aria-pressed', o.value === s.value);
    b.onclick = () => { s.value = o.value; chips(s); total(); }; return b; })); }
const pintarChips = () => document.querySelectorAll('select').forEach(chips);
async function horas(form) { const s = form.hora, l = await api('/api/libres?fecha=' + form.fecha.value);
  s.replaceChildren(...(l.length ? l : ['']).map(h => new Option(h || 'Sin horarios ese día', h))); chips(s); }
function total() { const p = filas(c.paquetes).find(x => x[0] === f.paquete.value), v = filas(c.vehiculos).find(x => x[0] === f.vehiculo.value);
  $('#total').textContent = p && v ? `Precio estimado: $${+p[2] + +v[1]} MXN` : ''; }
(async () => {
  c = await api('/api/publico');
  for (const k of ['negocio', 'lema', 'zona', 'acerca']) $('#' + k).textContent = c[k];
  document.title = c.negocio;
  for (const [n, d, p] of filas(c.paquetes)) { const a = el('article', '', 'item'), b = el('a', 'Elegir ' + n, 'btn'); b.href = '#reservar';
    b.onclick = () => { f.paquete.value = n; chips(f.paquete); total(); }; a.append(el('h3', n), el('p', d), el('p', `$${p}`, 'precio'), b); $('#paq').append(a); f.paquete.add(new Option(n, n)); }
  for (const [n] of filas(c.vehiculos)) f.vehiculo.add(new Option(n, n));
  for (const x of c.fotos) { const g = el('figure'), i = el('img'); i.src = 'galeria/' + encodeURIComponent(x); i.alt = x.replace(/\.\w+$/, '').replaceAll('-', ' '); i.loading = 'lazy';
    g.append(i, el('figcaption', i.alt)); $('#gal').append(g); $('#secGal').hidden = false; }
  for (const [n, t] of filas(c.opiniones)) { const a = el('blockquote', '', 'item'); a.append(el('p', t), el('b', n)); $('#op').append(a); $('#secOp').hidden = false; }
  for (const [p, r] of filas(c.faqs)) { const d = el('details'); d.append(el('summary', p), el('p', r)); $('#faq').append(d); }
  const wa = c.whatsapp.replace(/\D/g, ''), link = wa && 'https://wa.me/' + wa;
  if (link) { $('#wa').href = link; $('#wa').hidden = false; }
  for (const [n, u] of [['WhatsApp', link], ['Instagram', c.instagram], ['Facebook', c.facebook]]) if (/^https:\/\//.test(u)) {
    const a = el('a', n); a.href = u; a.rel = 'noopener'; const p = el('p'); p.append(a); $('#redes').append(p); }
  pintarChips(); total(); if (token) ver();
})().catch(e => $('#msg').textContent = e.message);
const hoy = new Date().toLocaleDateString('sv-SE');
for (const x of [f, cambio]) { x.fecha.min = hoy; x.fecha.onchange = () => horas(x); }
f.paquete.onchange = f.vehiculo.onchange = total;
$('#gps').onclick = e => navigator.geolocation.getCurrentPosition(p => { gps = { lat: p.coords.latitude, lng: p.coords.longitude }; e.target.textContent = 'Ubicación agregada'; },
  () => $('#msg').textContent = 'No se pudo obtener la ubicación. Tu dirección escrita es suficiente.');
f.onsubmit = async e => { e.preventDefault(); const b = e.submitter; b.disabled = true;
  try { const r = await api('/api/reservas', { ...Object.fromEntries(new FormData(f)), ...gps }); token = r.token; history.replaceState(0, '', '#cita=' + token); f.reset(); gps = {}; pintarChips(); await ver(); }
  catch (x) { $('#msg').textContent = x.message; if (f.fecha.value) horas(f); } b.disabled = false; };
async function ver(r) { r ||= await api('/api/cita/' + token); f.hidden = true; $('#cita').hidden = false;
  $('#info').textContent = `Cita #${r.id} (${r.estado}): ${r.paquete}, ${r.fecha} a las ${r.hora}, $${r.precio} MXN. Guarda este enlace privado para cambiarla o cancelarla: ${location.href}`;
  cambio.hidden = !['pendiente', 'confirmada'].includes(r.estado); $('#cita').scrollIntoView(); }
async function mover(body) { try { await ver(await api('/api/cita/' + token, body)); } catch (x) { alert(x.message); } }
cambio.onsubmit = e => { e.preventDefault(); mover(Object.fromEntries(new FormData(cambio))); };
$('#cancelar').onclick = () => confirm('¿Cancelar tu cita?') && mover({ accion: 'cancelar' });
