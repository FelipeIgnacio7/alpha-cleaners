// Fidelidad: sellos (4 lavados pagados y el siguiente exterior es gratis), 50% en Lavado full en la semana
// del cumpleaños y "trae un amigo" (50% para quien recomienda). Los sellos no se guardan: se cuentan desde
// los trabajos de la caja. Ver supabase/sql/2026-12-29_fidelidad.sql.
import { supabase } from './supabase'
import { esLavado, normalizePatente, hoyLocal } from './caja'

export const SELLOS_DESDE = '2026-12-29'   // se cuenta desde cero a partir del lanzamiento
export const SELLOS_META = 4
export const DIAS_CUMPLE = 3               // 3 días antes, el día y 3 días después

const nombreItem = (it) => (it?.nombre_base || it?.nombre || '').trim()
const lavadoPagado = (it) => esLavado(it) && !it.es_membresia
const esExterior = (it) => /^lavado (plus|por fuera|exterior)/i.test(nombreItem(it))
const esFull = (it) => /^lavado full/i.test(nombreItem(it))

// Descuentos que la caja ofrece sola cuando corresponde (no están en caja_descuentos; `aplica` elige el ítem)
export const PREMIOS = {
  sellos: { id: null, clave: 'sellos', nombre: 'Sellos: lavado exterior gratis', porcentaje: 100, aplica: esExterior, sirve: 'un lavado exterior' },
  cumple: { id: null, clave: 'cumple', nombre: 'Cumpleaños: 50% en Lavado full', porcentaje: 50, aplica: esFull, sirve: 'un Lavado full' },
  amigo: { id: null, clave: 'amigo', nombre: 'Trae un amigo: 50% en el lavado', porcentaje: 50, aplica: lavadoPagado, sirve: 'un lavado' },
}
export const premioPorNombre = (nombre) => Object.values(PREMIOS).find(p => p.nombre === nombre) || null

// "+56 9 1234 5678", "912345678" o "12345678" -> "56912345678"; si no es un celular chileno válido -> null
export function celular(t) {
  let d = (t || '').replace(/\D/g, '')
  if (d.length === 8) d = '569' + d
  else if (d.length === 9 && d.startsWith('9')) d = '56' + d
  return /^569\d{8}$/.test(d) ? d : null
}

export function contarSellos(trabajos) {
  let lavados = 0
  let canjes = 0
  for (const t of trabajos) {
    if (t.anulado || t.fecha < SELLOS_DESDE || !(t.items || []).some(lavadoPagado)) continue
    if (t.descuento_nombre === PREMIOS.sellos.nombre) canjes++
    else if (Number(t.total) > 0) lavados++
  }
  const saldo = Math.max(0, lavados - canjes * SELLOS_META)
  return { saldo, gratis: saldo >= SELLOS_META }
}

export async function sellosDe(patente) {
  const norm = normalizePatente(patente)
  if (norm.length < 5) return null
  const { data, error } = await supabase.from('caja_trabajos').select('fecha, items, total, descuento_nombre, anulado')
    .eq('patente', norm).eq('anulado', false).gte('fecha', SELLOS_DESDE).limit(500)
  return error ? null : contarSellos(data ?? [])
}

// Último día (AAAA-MM-DD) para usar el 50% si `fecha` cae en la semana del cumpleaños; si no, null
export function cumpleHasta(dia, mes, fecha = hoyLocal()) {
  const [a, m, d] = fecha.split('-').map(Number)
  const ref = Date.UTC(a, m - 1, d)
  const este = [a - 1, a, a + 1].map(anio => Date.UTC(anio, mes - 1, dia)).find(x => Math.abs(x - ref) <= DIAS_CUMPLE * 86400000)
  return este === undefined ? null : new Date(este + DIAS_CUMPLE * 86400000).toISOString().slice(0, 10)
}
export const enSemanaDeCumple = (dia, mes, fecha) => cumpleHasta(dia, mes, fecha) !== null

// Clientes en su semana de cumpleaños que todavía no usan el 50%
export async function cumpleanosSemana() {
  const { data } = await supabase.from('caja_cumpleanos').select('telefono, nombre, dia, mes, avisado_en').limit(5000)
  const hace300 = hoyLocal(new Date(Date.now() - 300 * 86400000))
  const lista = (data ?? []).map(c => ({ ...c, hasta: cumpleHasta(c.dia, c.mes), avisado: Boolean(c.avisado_en && c.avisado_en >= hace300) })).filter(c => c.hasta)
  if (!lista.length) return []
  const { data: usados } = await supabase.from('caja_trabajos').select('telefono')
    .eq('descuento_nombre', PREMIOS.cumple.nombre).eq('anulado', false).gte('fecha', hace300).limit(1000)
  const ya = new Set((usados ?? []).map(t => celular(t.telefono)))
  return lista.filter(c => !ya.has(c.telefono)).sort((a, b) => a.hasta.localeCompare(b.hasta))
}
export const marcarAvisado = (telefono) => supabase.from('caja_cumpleanos').update({ avisado_en: hoyLocal() }).eq('telefono', telefono)

// Link de la tarjeta de sellos del cliente (se crea la primera vez que se pide)
export async function linkTarjeta(patente) {
  const { data, error } = await supabase.rpc('tarjeta_token', { p_patente: patente || '' })
  return error || !data ? null : `${window.location.origin}/tarjeta/${data}`
}

export async function cumpleDe(telefono) {
  const tel = celular(telefono)
  if (!tel) return null
  const { data } = await supabase.from('caja_cumpleanos').select('dia, mes').eq('telefono', tel).limit(1)
  return data?.[0] || null
}

export async function guardarCumple(telefono, nombre, dia, mes) {
  const tel = celular(telefono)
  if (!tel || !dia || !mes) return
  await supabase.from('caja_cumpleanos').upsert({ telefono: tel, nombre: nombre || null, dia: Number(dia), mes: Number(mes) })
}

// El 50% de cumpleaños se usa una vez al año (por teléfono o patente)
export async function cumpleUsado(telefono, patente, fecha = hoyLocal()) {
  const tel = celular(telefono)
  const norm = normalizePatente(patente)
  const desde = hoyLocal(new Date(new Date(`${fecha}T12:00:00`).getTime() - 300 * 86400000))
  const { data } = await supabase.from('caja_trabajos').select('patente, telefono')
    .eq('descuento_nombre', PREMIOS.cumple.nombre).eq('anulado', false).gte('fecha', desde).limit(1000)
  return (data ?? []).some(t => (tel && celular(t.telefono) === tel) || (norm && t.patente === norm))
}

// Premios por amigos traídos que todavía no se usan
export async function premiosAmigo(telefono, patente) {
  const tel = celular(telefono)
  const norm = normalizePatente(patente)
  const filtros = [tel && `referidor_telefono.eq.${tel}`, norm.length >= 5 && `referidor_patente.eq.${norm}`].filter(Boolean)
  if (!filtros.length) return []
  const { data } = await supabase.from('caja_referidos')
    .select('id, amigo_patente, origen:caja_trabajos!trabajo_id(anulado), canje:caja_trabajos!canjeado_trabajo_id(anulado)')
    .or(filtros.join(',')).order('created_at')
  return (data ?? []).filter(r => !r.origen?.anulado && (!r.canje || r.canje.anulado))
}
