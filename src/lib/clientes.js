// Buscar un cliente conocido por nombre/apellido o teléfono, para no volver a anotarlo cuando llega
// con otro vehículo. Junta la caja propia, el historial de Aquapp, la agenda patente-teléfono y los socios.
import { supabase } from './supabase'
import { normalizePatente } from './caja'

const plano = (s) => (s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim()
const digitos = (s) => (s || '').replace(/\D/g, '')
// En la base el nombre puede estar con o sin tilde: las vocales y la ñ se buscan con comodín
const comodin = (palabra) => `%${palabra.replace(/[aeioun]/g, '_')}%`

export const esTelefono = (texto) => digitos(texto).length >= 6 && !/[a-záéíóúñ]/i.test(texto)

export async function buscarClientes(texto) {
  const porTelefono = esTelefono(texto)
  const palabras = plano(texto).split(' ').filter(Boolean)
  if (!porTelefono && plano(texto).length < 3) return []
  // 9 dígitos desde el final: sirve con o sin +56
  const tel = digitos(texto).slice(-9)
  const larga = [...palabras].sort((a, b) => b.length - a.length)[0] || ''
  const patron = porTelefono ? `%${tel.split('').join('%')}%` : comodin(larga)

  const consultas = [
    supabase.from('caja_trabajos').select('patente, cliente, telefono, marca, modelo, fecha').eq('anulado', false)
      .ilike(porTelefono ? 'telefono' : 'cliente', patron).order('fecha', { ascending: false }).limit(200),
    supabase.from('patente_telefono').select('patente, telefono, nombre_contacto, nombre_venta')
      .ilike(porTelefono ? 'telefono' : 'nombre_venta', patron).limit(200),
  ]
  if (!porTelefono) {
    consultas.push(
      supabase.from('patente_telefono').select('patente, telefono, nombre_contacto, nombre_venta').ilike('nombre_contacto', patron).limit(100),
      supabase.from('trabajos_aquapp').select('patente, cliente, marca, modelo, fecha').ilike('cliente', patron).order('fecha', { ascending: false }).limit(200),
      supabase.from('socios_zafepay').select('patente, nombre').ilike('nombre', patron).limit(30),
    )
  }
  const respuestas = await Promise.all(consultas)
  const filas = respuestas.flatMap(r => r.data ?? []).map(r => ({
    nombre: (r.cliente || r.nombre_venta || r.nombre_contacto || r.nombre || '').trim(),
    otroNombre: (r.nombre_contacto || '').trim(),
    telefono: (r.telefono || '').trim(),
    patente: normalizePatente(r.patente),
    marca: (r.marca || '').trim(),
    modelo: (r.modelo || '').trim(),
    fecha: r.fecha || '',
  })).filter(f => {
    if (porTelefono) return digitos(f.telefono).includes(tel)
    const donde = `${plano(f.nombre)} ${plano(f.otroNombre)}`
    return f.nombre && palabras.every(p => donde.includes(p))
  })

  // Una persona = un nombre; las filas sin nombre (solo teléfono) se juntan por teléfono
  const grupos = new Map()
  for (const f of filas) {
    const clave = plano(f.nombre) || digitos(f.telefono).slice(-9)
    if (!clave) continue
    if (!grupos.has(clave)) grupos.set(clave, { nombre: f.nombre, telefono: '', ultima: '', vehiculos: new Map() })
    const g = grupos.get(clave)
    if (!g.telefono && f.telefono) g.telefono = f.telefono
    if (f.fecha > g.ultima) g.ultima = f.fecha
    if (f.patente.length >= 5) {
      const v = g.vehiculos.get(f.patente) || { patente: f.patente, marca: '', modelo: '' }
      v.marca ||= f.marca
      v.modelo ||= f.modelo
      g.vehiculos.set(f.patente, v)
    }
  }
  const lista = [...grupos.values()].sort((a, b) => b.ultima.localeCompare(a.ultima) || b.vehiculos.size - a.vehiculos.size).slice(0, 6)

  // Al que no tiene teléfono, buscarlo por las patentes de sus vehículos
  const sinTel = lista.filter(g => !g.telefono).flatMap(g => [...g.vehiculos.keys()]).slice(0, 60)
  if (sinTel.length) {
    const { data } = await supabase.from('patente_telefono').select('patente, telefono').in('patente', sinTel)
    for (const g of lista) {
      if (!g.telefono) g.telefono = (data ?? []).find(r => g.vehiculos.has(normalizePatente(r.patente)) && r.telefono)?.telefono || ''
    }
  }
  return lista.map(g => ({ nombre: g.nombre, telefono: g.telefono, vehiculos: [...g.vehiculos.values()].slice(0, 8) }))
}
