# Lavado de autos a domicilio

Requiere Node 22.13 o superior.

1. `npm install`
2. `cp .env.example .env` y define ADMIN_PASSWORD (10+ caracteres) y SESSION_SECRET (`openssl rand -hex 32`).
3. `npm start`. Sitio: http://localhost:3000, panel: /admin.html.
   Para probar en local sin HTTPS usa NODE_ENV=development y TRUST_PROXY=0.

## Antes de abrir al público
- En el panel: nombre, WhatsApp, zona, precios (los iniciales son ejemplos) y horarios.
- Deja entre horarios tiempo suficiente para lavar y trasladarte: se atiende una cita por horario.
- Fotos reales en `public/galeria/` (con permiso del cliente y sin placas visibles).
- Publica un aviso de privacidad y enlázalo en el formulario.

## Publicación
Usa un hosting de Node con **HTTPS y disco persistente** (VPS, Render o Railway con volumen en `data/`).
Ejecuta una sola instancia y respalda `data/` con frecuencia (con el servidor detenido, o usando `sqlite3 data/app.db ".backup copia.db"`).
TRUST_PROXY=1 supone un solo proxy delante.

## Avisos push
`npx web-push generate-vapid-keys`, copia las claves al .env, define VAPID_SUBJECT y reinicia.
En el panel pulsa "Activar avisos". En iPhone (iOS 16.4+): Safari, Compartir, Agregar a pantalla de inicio, y actívalos desde ese icono.

## WhatsApp automático (Meta Cloud API)
1. Crea una app en developers.facebook.com, agrega WhatsApp y registra un número emisor.
2. Crea y espera la aprobación de una plantilla de utilidad, por ejemplo: `Aviso de tu agenda: {{1}}. Revisa el panel.`
3. Completa WA_TOKEN (permanente, de usuario del sistema), WA_PHONE_ID, WA_OWNER (tu número con lada de país, solo dígitos), WA_TEMPLATE, WA_LANG (igual al de la plantilla) y WA_API_VERSION (la vigente en el panel de Meta, formato vNN.0).
Meta puede cobrar por mensaje. Sin estas claves no se envía WhatsApp; los errores aparecen en el log.

## Google Maps
El botón "Cómo llegar" usa enlaces de Google Maps y no necesita clave.
