const $ = s => document.querySelector(s), el = (t, x) => Object.assign(document.createElement(t), { textContent: x ?? '' });
let D, dia = '';
const api = async (u, body) => { const r = await fetch('/api/' + u, body && { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const d = await r.json(); if (!r.ok) throw Error(d.error); return d; };
const error = e => $('#msg').textContent = e.message;
const nombres = { negocio:'Nombre del negocio', lema:'Frase principal', acerca:'Sobre el negocio', whatsapp:'WhatsApp (con 52)', instagram:'URL de Instagram', facebook:'URL de Facebook', zona:'Zona de servicio',
  paquetes:'Paquetes: nombre | descripción | precio', vehiculos:'Vehículos: tipo | cargo extra', horarios:'Horarios, separados por coma', diasCerrados:'Días cerrados (0 domingo a 6 sábado)', fechasCerradas:'Fechas cerradas (AAAA-MM-DD)', opiniones:'Opiniones reales y autorizadas: nombre | texto', faqs:'Preguntas: pregunta | respuesta' };
async function cargar(conf) { D = await api('admin/datos'); $('#login').hidden = true; $('#panel').hidden = false; pintar();
  if (conf) { $('#conf').replaceChildren(...Object.entries(nombres).map(([k, n]) => { const l = el('label', n), t = el('textarea'); t.name = k; t.value = D.config[k]; t.rows = t.value.split('\n').length; l.append(t); return l; }), el('button', 'Guardar cambios')); } }
function pintar() {
  const mes = $('#mes').value, hechas = D.reservas.filter(r => r.estado === 'completada' && r.fecha.startsWith(mes));
  $('#ingresos').textContent = `Ingresos del mes: $${hechas.reduce((a, r) => a + r.precio, 0)} MXN en ${hechas.length} servicios realizados`;
  const [a, m] = mes.split('-').map(Number), ini = new Date(a, m - 1, 1).getDay();
  const celdas = ['Do','Lu','Ma','Mi','Ju','Vi','Sá'].map(x => el('b', x)).concat(Array.from({ length: ini }, () => el('i')));
  for (let d = 1; d <= new Date(a, m, 0).getDate(); d++) { const f = `${mes}-${String(d).padStart(2, '0')}`, n = D.reservas.filter(r => r.fecha === f && !['cancelada','rechazada'].includes(r.estado)).length;
    const b = el('button', n ? `${d} (${n})` : d); b.style.cssText = `width:100%;padding:8px 0;background:${n ? '#34c759' : '#f5f5f7'};color:${dia === f ? '#06c' : '#1d1d1f'}`; b.onclick = () => { dia = dia === f ? '' : f; pintar(); }; celdas.push(b); }
  $('#cal').replaceChildren(...celdas);
  const q = $('#buscar').value.toLowerCase();
  const l = D.reservas.filter(r => (!dia || r.fecha === dia) && `${r.nombre} ${r.tel} ${r.fecha}`.toLowerCase().includes(q));
  $('#lista').replaceChildren(...(l.length ? l.map(tarjeta) : [el('p', 'No hay reservaciones que mostrar.')])); }
function tarjeta(r) { const d = el('div'); d.className = 'item';
  const dir = `${r.calle} ${r.numero}, ${r.colonia}, ${r.municipio}`, destino = encodeURIComponent(r.lat != null ? `${r.lat},${r.lng}` : dir);
  d.append(el('h3', `${r.fecha} ${r.hora}, ${r.estado}`), el('p', `#${r.id} ${r.nombre}. ${r.paquete}, ${r.vehiculo}, $${r.precio}`), el('p', `${dir}. ${r.referencias}`));
  for (const [t, u] of [['Cómo llegar', 'https://www.google.com/maps/dir/?api=1&destination=' + destino], ['Llamar ' + r.tel, 'tel:' + r.tel], ['WhatsApp', 'https://wa.me/' + (r.tel.length === 10 ? '52' : '') + r.tel]]) {
    const x = el('a', t); x.href = u; x.target = '_blank'; x.style.marginRight = '16px'; d.append(x); }
  d.append(el('br'));
  const op = { pendiente: ['confirmada', 'rechazada', 'cancelada'], confirmada: ['completada', 'cancelada'] }[r.estado] || [];
  for (const e of op) { const b = el('button', { confirmada: 'Confirmar', rechazada: 'Rechazar', cancelada: 'Cancelar', completada: 'Marcar realizada' }[e]); b.style.margin = '6px 6px 0 0';
    b.onclick = () => confirm(b.textContent + ' la cita #' + r.id + '?') && api('admin/estado', { id: r.id, estado: e }).then(() => cargar()).catch(error); d.append(b); }
  return d; }
$('#mes').value = new Date().toLocaleDateString('sv-SE').slice(0, 7);
$('#mes').onchange = () => { dia = ''; pintar(); }; $('#buscar').oninput = pintar;
$('#login').onsubmit = e => { e.preventDefault(); api('login', Object.fromEntries(new FormData(e.target))).then(() => cargar(true)).catch(error); };
$('#conf').onsubmit = e => { e.preventDefault(); api('admin/config', Object.fromEntries(new FormData(e.target))).then(() => $('#msg').textContent = 'Cambios guardados', error).then(() => scrollTo(0, 0)); };
$('#salir').onclick = () => api('admin/salir', {}).then(() => location.reload());
$('#push').onclick = async () => { try {
  if (!D.vapid) throw Error('Faltan las claves VAPID en el servidor (ver README).');
  if (!('PushManager' in window)) throw Error('En iPhone, primero agrega el panel a la pantalla de inicio.');
  if (await Notification.requestPermission() !== 'granted') throw Error('Permiso no concedido.');
  await navigator.serviceWorker.register('sw.js'); const reg = await navigator.serviceWorker.ready;
  const key = Uint8Array.from(atob(D.vapid.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
  await api('admin/push', await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key })); $('#msg').textContent = 'Avisos activados en este dispositivo';
} catch (e) { error(e); } };
cargar(true).catch(() => {});
setInterval(() => D && cargar().catch(error), 60000);
