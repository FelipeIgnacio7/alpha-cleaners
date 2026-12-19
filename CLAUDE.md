# Alpha Cleaners — notas para Claude

Registro de cambios hechos desde Claude Duet (app de Felipe). Cada entrada dice qué cambió y por qué.

## 2026-12-19 · Membresía Gold: 30% de descuento en los mensajes de WhatsApp
- Qué: en el texto de beneficios de la Membresía Gold, "10% de descuento en todos nuestros servicios" pasa a "30%".
  - `src/lib/reactivacion.js` (`BENEFICIOS_GOLD`, usado por las plantillas `membresia` y `membresiaFinde` de Reactivación).
  - `src/lib/weatherInsights.js` (`MEMBRESIA`, usado en los WhatsApp sugeridos por clima).
- Por qué: la caja ya aplica 30% a "Clientes Membresía Gold" (`caja_descuentos` id 2), y el hermano de Felipe pidió que los mensajes digan lo mismo.
- Supabase: sin cambios. Ninguna tabla ni función guarda este texto; `reactivacion_envios` y `followups` solo registran mensajes ya enviados.
- Ojo: las plantillas editadas a mano en la pantalla Reactivación se guardan en el navegador (localStorage, `reactivacion:template:<segmento>`) y le ganan a la sugerida. Si alguien editó la de membresía, debe apretar "Restaurar sugerida" para ver el 30%.
- La plantilla de recontacto (enRiesgo, muyFrio, perdido) no cambió: ofrece 40% en Lavado Full (`discountPct` 40, `caja_descuentos` id 1, vigente hasta 2026-11-30).
