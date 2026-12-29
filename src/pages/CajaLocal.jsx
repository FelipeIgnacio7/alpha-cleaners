import { createPortal } from 'react-dom'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  Droplets, Lock, Plus, Search, X, CheckCircle2, AlertTriangle, ClipboardCheck, ArrowUpDown, Crown,
  RefreshCw, Car, Eye, CalendarDays, LogIn, ConciergeBell, DollarSign, Flag, CarFront, Trash2, Contact2 as IdCard,
  CreditCard, Banknote, Landmark, Package, ChevronLeft, MapPin, Calculator, ArrowDownLeft, ArrowUpRight, Pencil, Gift, MessageCircle, TrendingUp, ChevronDown, ChevronUp,
} from 'lucide-react'
import { supabase } from '../lib/supabase'
import { nombreParaSaludo } from '../lib/reactivacion'
import {
  LOCAL_FONTOVA, TAMANOS, MEDIOS, fmt, hoyLocal, horaLocal, normalizePatente, nombreServicio,
  precioServicio, patronPatente, descuentoVigente, calcularTrabajo, cobradoDe, resumenDia, buscarPatente, tipoUsoMembresia,
  RECARGO_CREDITO, esLavado, agregarItem,
} from '../lib/caja'
import VistaInventario from './Inventario'
import { buscarClientes } from '../lib/clientes'
import { useFidelidad, PanelFidelidad, CampoReferido, CumpleanosSemana } from './Fidelidad'
import { PREMIOS, SELLOS_META, premioPorNombre, celular as telefonoWhatsApp, sellosDe, guardarCumple, premiosAmigo, linkTarjeta } from '../lib/fidelidad'

// Caja del local (reemplazo de Aquapp en Fontova). Se entra con /local/<CAJA_TOKEN> y el PIN del local.
// Imita la estructura de Aquapp (Trabajos / Caja, "Nuevo trabajo", "Registrar cobro", Finalizar, Entregar
// vehículo) para que los cajeros no se confundan, con estética "liquid glass".
// El trabajador solo ve el día de HOY de su local. OJO: la barrera es solo de pantalla; la seguridad real
// (inicio de sesión + permisos en la base) está pendiente.
export const CAJA_TOKEN = 'edg28xx8nyy'
const PIN_HASH = '869a038e14379e1f41f546899a09cd4a5d9d3e82eedc72e01ddd186e7c6a5e06'
const PIN_KEY = 'alpha:caja-fontova'
// Clave aparte para la pestaña de ventas (la barrera es solo de pantalla; la seguridad real está pendiente)
const VENTAS_HASH = '345dba34fd1b71be9f260a370501d909e6e6791a5cb41a2acc73f57a7b4bea3e'
const VENTAS_KEY = 'alpha:caja-ventas'
// Desde esta fecha las ventas salen de la caja propia; antes, de lo cargado desde Aquapp
const CAJA_DESDE = '2026-11-11'
const DIAS_ATRAS = 7   // hasta cuántos días hacia atrás se puede fechar un trabajo o un pago
const LOCAL_NOMBRE = 'Fontova'
const LOCAL_DIRECCION = 'Av. Pedro Fontova 7420'

async function sha256(texto) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(texto))
  return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('')
}

// ---------- Estilo liquid glass ----------
const glass = 'bg-white/55 backdrop-blur-lg border border-white/70 shadow-[0_8px_32px_rgba(15,23,42,0.08)]'
const glassFuerte = 'bg-white/80 backdrop-blur-lg border border-white/80 shadow-[0_20px_60px_rgba(15,23,42,0.18)]'
const btnPrimario = 'inline-flex items-center justify-center gap-2 rounded-full bg-gradient-to-b from-[#3d9bff] to-[#0a6cff] text-white font-semibold shadow-lg shadow-blue-500/30 hover:brightness-105 active:scale-[0.98] transition disabled:opacity-50'
const btnSecundario = 'inline-flex items-center justify-center gap-2 rounded-full bg-white/70 border border-slate-200/80 text-slate-700 font-medium hover:bg-white active:scale-[0.98] transition'
const inputCls = 'w-full bg-white/70 border border-slate-200/80 text-slate-900 placeholder:text-slate-400 rounded-xl px-3 py-2.5 text-base focus:outline-none focus:ring-2 focus:ring-sky-400/60'
const labelCls = 'block text-xs font-medium text-slate-500 mb-1'
const chip = (activo) => `px-3 py-2 rounded-xl text-sm font-medium border transition ${
  activo ? 'bg-sky-600 border-sky-600 text-white font-semibold shadow-md shadow-sky-600/30' : 'bg-white/70 border-slate-200/80 text-slate-700 hover:bg-white'}`

function Fondo() {
  return (
    <div className="fixed inset-0 -z-10 overflow-hidden bg-gradient-to-br from-sky-50 via-white to-indigo-50">
      <div className="absolute -top-32 -left-24 w-[28rem] h-[28rem] rounded-full bg-sky-300/40 blur-3xl" />
      <div className="absolute top-1/3 -right-24 w-[26rem] h-[26rem] rounded-full bg-violet-300/35 blur-3xl" />
      <div className="absolute -bottom-32 left-1/4 w-[30rem] h-[30rem] rounded-full bg-cyan-200/40 blur-3xl" />
    </div>
  )
}

const fechaLarga = (d = new Date()) => d.toLocaleDateString('es-CL', { weekday: 'long', day: 'numeric', month: 'long' })
const ICONO_MEDIO = { credito: CreditCard, debito: CreditCard, efectivo: Banknote, transferencia: Landmark }
const nombreMedio = (k) => MEDIOS.find(m => m.key === k)?.label ?? k

function Modal({ titulo, subtitulo, onCerrar, children, footer, ancho = 'max-w-lg' }) {
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/25 backdrop-blur-sm p-0 sm:p-4" onClick={onCerrar}>
      <div className={`${glassFuerte} w-full ${ancho} rounded-t-3xl sm:rounded-3xl max-h-[92vh] flex flex-col`} onClick={e => e.stopPropagation()}>
        <div className="flex items-start justify-between gap-3 px-5 pt-5 pb-3">
          <div className="min-w-0">
            <h2 className="text-xl font-bold text-slate-900">{titulo}</h2>
            {subtitulo}
          </div>
          <button onClick={onCerrar} className="p-1.5 rounded-full text-slate-500 hover:bg-slate-100" aria-label="Cerrar"><X size={18} /></button>
        </div>
        <div className="px-5 pb-4 overflow-y-auto space-y-4">{children}</div>
        {footer && <div className="px-5 py-4 border-t border-slate-200/70 flex justify-end gap-2">{footer}</div>}
      </div>
    </div>,
    document.body
  )
}

function Aviso({ msg }) {
  if (!msg) return null
  return (
    <div className={`flex items-center gap-2 rounded-xl px-3 py-2.5 text-sm ${msg.ok ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-rose-50 text-rose-700 border border-rose-200'}`}>
      {msg.ok ? <CheckCircle2 size={15} className="shrink-0" /> : <AlertTriangle size={15} className="shrink-0" />}
      {msg.text}
    </div>
  )
}

const ChipTrabajo = ({ t }) => (
  <span className="inline-flex items-center gap-1 mt-1 text-[11px] px-2 py-0.5 rounded-full bg-orange-100 text-orange-700">
    {t.cliente || 'Sin nombre'} · <Car size={11} /> {t.marca || ''} {t.patente}
  </span>
)

// ---------- PIN del local ----------
function PinGate({ children }) {
  const [ok, setOk] = useState(() => { try { return localStorage.getItem(PIN_KEY) === PIN_HASH } catch { return false } })
  const [pin, setPin] = useState('')
  const [error, setError] = useState(false)
  const [checking, setChecking] = useState(false)
  if (ok) return children

  async function entrar(e) {
    e.preventDefault()
    if (!pin) return
    setChecking(true)
    const h = await sha256('alpha-cleaners-caja:' + pin.trim())
    if (h === PIN_HASH) {
      try { localStorage.setItem(PIN_KEY, h) } catch { /* pedirá el PIN de nuevo */ }
      setOk(true)
      return
    }
    await new Promise(r => setTimeout(r, 1200))
    setError(true); setPin(''); setChecking(false)
  }

  return (
    <div className="min-h-screen relative flex items-center justify-center p-6 text-slate-900">
      <Fondo />
      <form onSubmit={entrar} className={`${glass} w-full max-w-xs rounded-3xl p-7 space-y-5 text-center`}>
        <div className="w-14 h-14 rounded-2xl bg-gradient-to-b from-[#3d9bff] to-[#0a6cff] flex items-center justify-center mx-auto shadow-lg shadow-blue-500/30">
          <Droplets size={26} className="text-white" />
        </div>
        <div>
          <h1 className="text-lg font-bold">Alpha Cleaners</h1>
          <p className="text-sm text-slate-500 mt-0.5">Caja {LOCAL_NOMBRE} · ingresa el PIN</p>
        </div>
        <div className="relative">
          <Lock size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input type="password" inputMode="numeric" autoFocus value={pin} placeholder="PIN"
            onChange={e => { setPin(e.target.value); setError(false) }}
            className={`${inputCls} pl-9 text-center tracking-[0.4em]`} />
        </div>
        {error && <p className="text-sm text-rose-600">PIN incorrecto</p>}
        <button type="submit" disabled={checking || !pin} className={`${btnPrimario} w-full py-3`}>
          {checking ? 'Verificando...' : 'Entrar'}
        </button>
      </form>
    </div>
  )
}

// ---------- Registrar cobro (como Aquapp: primero "¿Dónde ingresó el dinero?") ----------
function ModalCobro({ trabajo, pendiente, fechaInicial, onListo, onCerrar }) {
  const [medio, setMedio] = useState(null)
  const [monto, setMonto] = useState(String(pendiente))
  const [conRecargo, setConRecargo] = useState(true)
  const [propinaManual, setPropinaManual] = useState(null)   // null = automática (lo que sobra del monto recibido)
  const [medioPropina, setMedioPropina] = useState(null)   // null = el mismo medio del cobro
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState(null)
  // Fecha del pago: normalmente hoy; si el cliente pagó otro día y no alcanzaron a registrarlo, se puede dejar en el día que corresponde
  const hoy = hoyLocal()
  const ayer = hoyLocal(new Date(Date.now() - 86400000))
  const minFecha = [trabajo.fecha, hoyLocal(new Date(Date.now() - DIAS_ATRAS * 86400000))].sort().pop()
  // fechaInicial: al ingresar un trabajo de un día anterior, el cobro parte con esa misma fecha
  const [diaPago, setDiaPago] = useState(!fechaInicial || fechaInicial === hoy ? 'hoy' : fechaInicial === ayer ? 'ayer' : 'otro')   // hoy | ayer | otro
  const [otraFecha, setOtraFecha] = useState(fechaInicial || ayer)
  const fechaPago = diaPago === 'hoy' ? hoy : diaPago === 'ayer' ? ayer : otraFecha
  const puedeOtroDia = (trabajo.fecha || hoy) < hoy
  const recibido = Number(monto) || 0
  const abono = Math.min(recibido, pendiente)
  // Si el cliente paga más que lo pendiente, la diferencia es propina para el equipo
  const propinaAuto = Math.max(0, recibido - pendiente)
  const propina = propinaManual ?? String(propinaAuto || '')
  const recargo = medio === 'credito' && conRecargo ? Math.round(abono * RECARGO_CREDITO) : 0

  const enviando = useRef(false)   // candado contra doble toque (el estado tarda en actualizarse)
  async function registrar() {
    if (enviando.current) return
    const m = abono
    if (!m || m <= 0) return setError('Ingresa el monto.')
    if (fechaPago > hoy || fechaPago < minFecha) return setError(`La fecha del pago debe estar entre el ${ddmm(minFecha)} y hoy.`)
    enviando.current = true
    setSaving(true)
    // Revalida contra la base: si otro toque o dispositivo ya cobró, no se cobra dos veces
    const { data: yaPagos } = await supabase.from('caja_pagos').select('monto').eq('trabajo_id', trabajo.id)
    const yaCobrado = (yaPagos ?? []).reduce((a, x) => a + Number(x.monto), 0)
    if (Number(trabajo.total) - yaCobrado < m - 0.5) {
      enviando.current = false; setSaving(false)
      return setError(Number(trabajo.total) - yaCobrado <= 0.5 ? 'Este trabajo ya está pagado. Cierra esta ventana y actualiza.' : `Solo quedan ${fmt(Number(trabajo.total) - yaCobrado)} por cobrar. Actualiza y reintenta.`)
    }
    const { error: e } = await supabase.from('caja_pagos').insert({
      trabajo_id: trabajo.id, local_id: trabajo.local_id, fecha: fechaPago, monto: m, medio, recargo,
    })
    if (e) { enviando.current = false; setSaving(false); return setError('No se pudo registrar el cobro. Revisa la conexión.') }
    if (Number(propina) > 0) {
      const { error: ep } = await supabase.from('caja_propinas').insert({
        local_id: trabajo.local_id, trabajo_id: trabajo.id, fecha: fechaPago, monto: Number(propina), medio: medioPropina || medio,
      })
      if (ep) { enviando.current = false; setSaving(false); return setError('El cobro quedó registrado, pero la propina no se pudo guardar. Avisa a la administración.') }
    }
    setSaving(false)
    onListo()
  }

  return (
    <Modal titulo="Registrar cobro" subtitulo={<ChipTrabajo t={trabajo} />} onCerrar={onCerrar}
      footer={medio && <>
        <button onClick={() => setMedio(null)} className={`${btnSecundario} px-4 py-2.5`}><ChevronLeft size={16} /> Volver</button>
        <button onClick={registrar} disabled={saving} className={`${btnPrimario} px-5 py-2.5`}>{saving ? 'Registrando...' : `Registrar ${fmt(abono + recargo + (Number(propina) || 0))}`}</button>
      </>}>
      {!medio ? (
        <>
          <p className="font-semibold text-slate-800">¿Dónde ingresó el dinero?</p>
          <div className="space-y-2">
            {MEDIOS.map(m => {
              const Icon = ICONO_MEDIO[m.key]
              return (
                <button key={m.key} onClick={() => setMedio(m.key)}
                  className="w-full flex items-center gap-3 px-4 py-3.5 rounded-2xl bg-white/80 border border-slate-200/80 hover:border-sky-300 hover:bg-white text-left transition">
                  <span className="w-8 h-8 rounded-lg bg-slate-900 text-white flex items-center justify-center"><Icon size={16} /></span>
                  <span className="flex-1 font-medium text-slate-800">{m.label}</span>
                  <span className="text-xs text-slate-400">Pendiente {fmt(pendiente)}</span>
                </button>
              )
            })}
          </div>
        </>
      ) : (
        <>
          <p className="text-sm text-slate-500">Billetera: <span className="font-semibold text-slate-800">{nombreMedio(medio)}</span></p>
          <div>
            <label className={labelCls}>Monto que paga el cliente</label>
            <input type="number" inputMode="numeric" value={monto} onChange={e => { setMonto(e.target.value); setPropinaManual(null); setError(null) }} className={inputCls} />
            <p className="text-xs text-slate-400 mt-1">Pendiente {fmt(pendiente)}. Si paga menos, el resto queda pendiente; si paga más, la diferencia se registra como propina del equipo.</p>
          </div>
          {puedeOtroDia && (
            <div className="rounded-2xl bg-white/60 border border-slate-200/70 p-3 space-y-2">
              <label className={labelCls}>¿Qué día pagó el cliente?</label>
              <div className="grid grid-cols-3 gap-1.5">
                <button type="button" onClick={() => setDiaPago('hoy')} className={chip(diaPago === 'hoy')}>Hoy</button>
                <button type="button" disabled={ayer < minFecha} onClick={() => setDiaPago('ayer')} className={chip(diaPago === 'ayer')}>Ayer</button>
                <button type="button" onClick={() => setDiaPago('otro')} className={chip(diaPago === 'otro')}>Otro día</button>
              </div>
              {diaPago === 'otro' && <input type="date" min={minFecha} max={hoy} value={otraFecha} onChange={e => e.target.value && setOtraFecha(e.target.value)} className={inputCls} />}
              {diaPago !== 'hoy' && <p className="text-xs text-amber-700">El pago se cuenta en la caja del {ddmm(fechaPago)} (no en la de hoy). Úsalo solo si el cliente ya había pagado ese día.</p>}
            </div>
          )}
          {medio === 'credito' && (
            <label className="flex items-center gap-2 text-sm text-slate-700 select-none">
              <input type="checkbox" checked={conRecargo} onChange={e => setConRecargo(e.target.checked)} className="w-4 h-4" />
              Recargo {Math.round(RECARGO_CREDITO * 100)}% tarjeta de crédito (+{fmt(Math.round(abono * RECARGO_CREDITO))})
            </label>
          )}
          <div className="rounded-2xl bg-white/60 border border-slate-200/70 p-3 space-y-2">
            <label className={labelCls}>Propina para el equipo{propinaAuto > 0 && propinaManual === null ? ' (calculada)' : ' (opcional)'}</label>
            <input type="number" inputMode="numeric" value={propina} onChange={e => setPropinaManual(e.target.value)} placeholder="ej: 2000" className={inputCls} />
            {Number(propina) > 0 && (
              <div>
                <p className="text-xs text-slate-500 mb-1.5">¿Cómo pagó la propina?</p>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                  {MEDIOS.map(m => <button key={m.key} type="button" onClick={() => setMedioPropina(m.key)} className={chip((medioPropina || medio) === m.key)}>{m.label}</button>)}
                </div>
              </div>
            )}
          </div>
          {error && <p className="text-sm text-rose-600">{error}</p>}
        </>
      )}
    </Modal>
  )
}

// ---------- Aviso al cliente: "tu auto está listo" (envío manual por WhatsApp, como en Aquapp) ----------
const KEY_AVISADOS = 'alpha:avisados'
const leerAvisados = () => { try { return JSON.parse(localStorage.getItem(KEY_AVISADOS) || '[]') } catch { return [] } }

const textoSellos = (s) => !s ? ''
  : s.gratis ? '\n\n🎁 Completaste tus sellos: tu próximo lavado exterior es gratis.'
  : s.saldo ? `\n\n⭐ Llevas ${s.saldo} de ${SELLOS_META} sellos. Con ${SELLOS_META}, el siguiente lavado exterior es gratis.` : ''

const textoTarjeta = (link) => link ? `\n\nMira tus sellos y beneficios aquí: ${link}` : ''
const mensajeTarjeta = (trabajo, link) =>
  `Hola ${nombreParaSaludo(trabajo.cliente) || ''}`.trim() + ' 👋\n\nEsta es tu tarjeta de sellos de Alpha Cleaners: con ' + SELLOS_META + ' lavados, el siguiente lavado exterior es gratis 🚗✨\n\n' + link

const mensajeListo = (trabajo, sellos, link) =>
  `Hola ${nombreParaSaludo(trabajo.cliente) || ''}`.trim() + ' 👋\n\nTu auto ya está listo en Alpha Cleaners 🚗✨ Puedes pasar a retirarlo.' + textoSellos(sellos) + textoTarjeta(link) + '\n\n📍 ' + LOCAL_DIRECCION + ', Huechuraba\n\n¡Gracias por preferirnos!'

// ---------- Acciones de un trabajo (como el menú de Aquapp) ----------
function ModalAcciones({ trabajo, pagos, propinas, servicios, descuentos, onCobrar, onCambio, onLocal, onCerrar }) {
  const cobrado = cobradoDe(trabajo, pagos)
  // Edición de servicios y precios del trabajo ya creado (sin borrarlo y volver a ingresarlo)
  const [editando, setEditando] = useState(false)
  const [items, setItems] = useState([])
  const [descuentoId, setDescuentoId] = useState('')
  const [filtro, setFiltro] = useState('')
  const [errorEd, setErrorEd] = useState(null)
  const [guardando, setGuardando] = useState(false)
  const premioPrevio = premioPorNombre(trabajo.descuento_nombre)
  const vigentes = [...descuentos.filter(d => descuentoVigente(d) || String(d.id) === String(trabajo.descuento_id)), ...(premioPrevio ? [premioPrevio] : [])]
  const descuentoSel = vigentes.find(d => String(d.id ?? d.clave) === String(descuentoId)) || null
  const [sellos, setSellos] = useState(null)
  const [tarjeta, setTarjeta] = useState(null)   // se pide al abrir, para que el botón de WhatsApp sea inmediato
  useEffect(() => { linkTarjeta(trabajo.patente).then(setTarjeta).catch(() => setTarjeta(null)) }, [trabajo.patente])
  useEffect(() => { sellosDe(trabajo.patente).then(setSellos).catch(() => setSellos(null)) }, [trabajo.patente, trabajo.total, trabajo.descuento_nombre])
  const calcEd = calcularTrabajo(items, descuentoSel)
  const filtrados = filtro.trim()
    ? servicios.filter(sv => nombreServicio(sv).toLowerCase().includes(filtro.trim().toLowerCase())).slice(0, 8)
    : []

  function empezarEdicion() {
    setItems((trabajo.items || []).map((i, k) => ({ ...i, key: `e${k}` })))
    setDescuentoId(trabajo.descuento_id ? String(trabajo.descuento_id) : premioPrevio?.clave ?? '')
    setFiltro(''); setErrorEd(null); setEditando(true)
  }
  function agregarServicio(sv) {
    const p = precioServicio(sv, trabajo.tamano)
    setItems(prev => agregarItem(prev, { key: `n${Date.now()}${Math.random()}`, servicio_id: sv.id, nombre: nombreServicio(sv), nombre_base: sv.nombre, precio: p ?? 0, es_membresia: sv.es_membresia }))
    setFiltro('')
  }
  const cambiarPrecio = (key, v) => setItems(prev => prev.map(i => i.key === key ? { ...i, precio: v === '' ? '' : Number(v) } : i))
  async function guardarEdicion() {
    if (items.length === 0) return setErrorEd('El trabajo debe tener al menos un servicio.')
    if (items.filter(esLavado).length > 1) return setErrorEd('Va un solo lavado por vehículo: quita el que sobra.')
    if (items.some(i => i.precio === '' || Number(i.precio) < 0)) return setErrorEd('Hay un servicio sin precio.')
    if (calcEd.total < cobrado) return setErrorEd(`Ya se cobraron ${fmt(cobrado)}, más que el nuevo total (${fmt(calcEd.total)}). Pide a la administración que corrija el cobro.`)
    setGuardando(true)
    const { error } = await supabase.from('caja_trabajos').update({
      items: items.map(({ servicio_id, nombre, nombre_base, precio, es_membresia }) => ({ servicio_id, nombre, nombre_base, precio: Number(precio) || 0, es_membresia })),
      subtotal: calcEd.subtotal,
      descuento_id: descuentoSel?.id ?? null,
      descuento_nombre: descuentoSel?.nombre ?? null,
      descuento_monto: calcEd.descuentoMonto,
      total: calcEd.total,
      campana: descuentoSel?.campana ?? null,
    }).eq('id', trabajo.id)
    setGuardando(false)
    if (error) return setErrorEd('No se pudo guardar. Revisa la conexión.')
    // Si se quitó el premio de "trae un amigo", queda disponible de nuevo
    if (trabajo.descuento_nombre === PREMIOS.amigo.nombre && descuentoSel?.nombre !== PREMIOS.amigo.nombre) {
      await supabase.from('caja_referidos').update({ canjeado_trabajo_id: null }).eq('canjeado_trabajo_id', trabajo.id)
    }
    onCambio(); setEditando(false)
  }
  const pendiente = Math.max(0, Number(trabajo.total) - cobrado)
  const susPagos = pagos.filter(p => p.trabajo_id === trabajo.id)

  const susPropinas = propinas.filter(p => p.trabajo_id === trabajo.id)
  const [avisados, setAvisados] = useState(leerAvisados)
  const telWa = telefonoWhatsApp(trabajo.telefono)
  const yaAvisado = avisados.includes(trabajo.id)

  async function actualizar(campos, { cerrar = true } = {}) {
    onLocal(trabajo.id, campos)          // se ve al instante; la base se actualiza en segundo plano
    if (cerrar) onCerrar()
    const { error } = await supabase.from('caja_trabajos').update(campos).eq('id', trabajo.id)
    if (error) alert('No se pudo guardar. Revisa la conexión.')
    onCambio()
  }
  function avisarListo() {
    window.open(`https://wa.me/${telWa}?text=${encodeURIComponent(mensajeListo(trabajo, sellos, tarjeta))}`, '_blank', 'noopener')
    const nuevos = [...new Set([...avisados, trabajo.id])].slice(-300)
    setAvisados(nuevos)
    try { localStorage.setItem(KEY_AVISADOS, JSON.stringify(nuevos)) } catch { /* sin almacenamiento */ }
  }
  async function anular() {
    if (susPagos.length) return alert('Este trabajo ya tiene un cobro registrado. Pide a la administración que lo corrija.')
    if (!confirm(`¿Eliminar el trabajo de ${trabajo.patente}? No se puede deshacer.`)) return
    actualizar({ anulado: true })
  }

  const Opcion = ({ icon: Icon, label, onClick, peligro, deshabilitado, nota }) => (
    <button onClick={onClick} disabled={deshabilitado}
      className={`w-full flex items-center gap-3 px-3 py-3 rounded-xl text-left transition disabled:opacity-40 ${peligro ? 'text-rose-600 hover:bg-rose-50' : 'text-slate-800 hover:bg-white/80'}`}>
      <Icon size={18} className={peligro ? '' : 'text-slate-500'} />
      <span className="flex-1 font-medium">{label}</span>
      {nota && <span className="text-xs text-slate-400">{nota}</span>}
    </button>
  )

  return (
    <Modal titulo={trabajo.cliente || 'Sin nombre'} subtitulo={<ChipTrabajo t={trabajo} />} onCerrar={onCerrar}
      footer={editando && <>
        <button onClick={() => setEditando(false)} className={`${btnSecundario} px-5 py-2.5`}>Cancelar</button>
        <button onClick={guardarEdicion} disabled={guardando} className={`${btnPrimario} px-5 py-2.5`}>{guardando ? 'Guardando...' : `Guardar cambios · ${fmt(calcEd.total)}`}</button>
      </>}>
      {editando ? (
        <>
          <p className="text-xs text-slate-500">Cambia los precios, quita servicios o agrega otros. Lo ya cobrado ({fmt(cobrado)}) se mantiene. Va un solo lavado por vehículo: si eliges otro, reemplaza al que está.</p>
          <div className="rounded-xl bg-white/60 border border-slate-200/70 p-2 space-y-1.5">
            {items.map(it => (
              <div key={it.key} className="flex items-center gap-2">
                <ConciergeBell size={14} className="text-slate-400 shrink-0" />
                <span className="flex-1 text-sm text-slate-800 min-w-0 truncate">{it.nombre}</span>
                <input type="number" inputMode="numeric" value={it.precio} onChange={e => cambiarPrecio(it.key, e.target.value)}
                  className="w-28 bg-white border border-slate-200 text-slate-900 rounded-lg px-2 py-1.5 text-right" />
                <button type="button" onClick={() => setItems(prev => prev.filter(x => x.key !== it.key))} className="text-slate-400 hover:text-rose-600 p-1"><X size={16} /></button>
              </div>
            ))}
          </div>
          <div className="relative">
            <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input value={filtro} onChange={e => setFiltro(e.target.value)} placeholder="Agregar otro servicio (tapiz, motor, cera...)" className={`${inputCls} pl-9`} />
          </div>
          {filtrados.length > 0 && (
            <div className="rounded-xl border border-slate-200/80 bg-white/80 divide-y divide-slate-100">
              {filtrados.map(sv => {
                const p = precioServicio(sv, trabajo.tamano)
                return (
                  <button key={sv.id} type="button" onClick={() => agregarServicio(sv)} className="w-full flex justify-between items-center px-3 py-2.5 text-left hover:bg-sky-50">
                    <span className="text-sm text-slate-800">{nombreServicio(sv)}</span>
                    <span className="text-xs text-slate-400">{p !== null ? fmt(p) : 'precio a ingresar'}</span>
                  </button>
                )
              })}
            </div>
          )}
          <div>
            <label className={labelCls}>Descuento</label>
            <select value={descuentoId} onChange={e => setDescuentoId(e.target.value)} className={inputCls}>
              <option value="">Sin descuento</option>
              {vigentes.map(d => <option key={d.id ?? d.clave} value={d.id ?? d.clave}>{d.nombre} ({Number(d.porcentaje)}%)</option>)}
            </select>
          </div>
          <div className="rounded-xl bg-white/70 border border-slate-200/70 px-3 py-2 text-sm">
            <div className="flex justify-between text-slate-500"><span>Subtotal</span><span>{fmt(calcEd.subtotal)}</span></div>
            {calcEd.descuentoMonto > 0 && <div className="flex justify-between text-violet-600"><span>Descuento</span><span>− {fmt(calcEd.descuentoMonto)}</span></div>}
            <div className="flex justify-between text-slate-900 font-bold text-base"><span>Total</span><span>{fmt(calcEd.total)}</span></div>
          </div>
          {errorEd && <p className="text-sm text-rose-600">{errorEd}</p>}
        </>
      ) : (<>
      <div className="rounded-2xl bg-white/70 border border-slate-200/70 p-3 text-sm space-y-1">
        {(trabajo.items || []).map((i, k) => (
          <div key={k} className="flex justify-between text-slate-700"><span>{i.nombre}</span><span>{fmt(i.precio)}</span></div>
        ))}
        {Number(trabajo.descuento_monto) > 0 && <div className="flex justify-between text-violet-600"><span>{trabajo.descuento_nombre}</span><span>− {fmt(trabajo.descuento_monto)}</span></div>}
        <div className="flex justify-between font-bold text-slate-900 pt-1 border-t border-slate-200/70"><span>Total</span><span>{fmt(trabajo.total)}</span></div>
        <div className="flex justify-between text-slate-500"><span>Cobrado</span><span>{fmt(cobrado)}{susPagos.length ? ` · ${[...new Set(susPagos.map(p => nombreMedio(p.medio)))].join(', ')}` : ''}</span></div>
        {pendiente > 0 && <div className="flex justify-between text-amber-600 font-medium"><span>Pendiente</span><span>{fmt(pendiente)}</span></div>}
        {sellos && <div className="flex justify-between text-sky-700"><span>Sellos del vehículo</span><span>{sellos.gratis ? 'Próximo exterior gratis' : `${sellos.saldo} de ${SELLOS_META}`}</span></div>}
        {susPropinas.length > 0 && <div className="flex justify-between text-slate-500"><span>Propina (equipo)</span><span>{fmt(susPropinas.reduce((a, p) => a + Number(p.monto), 0))} · {[...new Set(susPropinas.map(p => nombreMedio(p.medio)))].join(', ')}</span></div>}
      </div>
      <div className="space-y-0.5">
        <Opcion icon={Pencil} label="Editar servicios y precios" onClick={empezarEdicion} />
        <Opcion icon={DollarSign} label="Registrar cobro" onClick={onCobrar} deshabilitado={pendiente <= 0} nota={pendiente <= 0 ? 'Pagado' : fmt(pendiente)} />
        <Opcion icon={Flag} label="Finalizar" deshabilitado={trabajo.estado !== 'ingresado'} nota={trabajo.estado !== 'ingresado' ? 'Listo' : ''}
          onClick={() => actualizar({ estado: 'finalizado', finalizado_at: new Date().toISOString() }, { cerrar: false })} />
        <Opcion icon={MessageCircle} label="Avisar al cliente que está listo" deshabilitado={!telWa}
          nota={!telWa ? 'Falta cargar teléfono' : yaAvisado ? 'Aviso enviado ✓' : 'WhatsApp'} onClick={avisarListo} />
        <Opcion icon={Gift} label="Enviar tarjeta de sellos" deshabilitado={!telWa || !tarjeta} nota={!telWa ? 'Falta cargar teléfono' : 'WhatsApp'}
          onClick={() => window.open(`https://wa.me/${telWa}?text=${encodeURIComponent(mensajeTarjeta(trabajo, tarjeta))}`, '_blank', 'noopener')} />
        <Opcion icon={CarFront} label="Entregar vehículo" deshabilitado={trabajo.estado === 'entregado'} nota={trabajo.estado === 'entregado' ? 'Entregado' : ''}
          onClick={() => actualizar({ estado: 'entregado', entregado_at: new Date().toISOString(), finalizado_at: trabajo.finalizado_at || new Date().toISOString() })} />
        <div className="border-t border-slate-200/70 my-1" />
        <Opcion icon={Trash2} label="Eliminar" peligro onClick={anular} />
      </div>
      </>)}
    </Modal>
  )
}

// ---------- Lista de trabajos (como Aquapp) ----------
const ESTADO = {
  ingresado: { label: 'En proceso', cls: 'bg-sky-100 text-sky-700' },
  finalizado: { label: 'Listo', cls: 'bg-emerald-100 text-emerald-700' },
  entregado: { label: 'Entregado', cls: 'bg-slate-200 text-slate-600' },
}

function FilaTrabajo({ t, pagos, onClick }) {
  const cobrado = cobradoDe(t, pagos)
  const pct = Number(t.total) > 0 ? Math.min(100, (cobrado / Number(t.total)) * 100) : 100
  const est = ESTADO[t.estado] || ESTADO.ingresado
  return (
    <button onClick={onClick}
      className="w-full text-left rounded-2xl bg-white/70 border border-white/80 hover:bg-white hover:shadow-md transition px-4 py-3 grid grid-cols-[1fr_auto] md:grid-cols-[1.3fr_1.1fr_0.8fr_1.4fr_auto] gap-x-4 gap-y-1.5 items-center">
      <div className="min-w-0">
        <p className="font-semibold text-slate-900 truncate">{t.cliente || 'Sin nombre'}</p>
        <p className="text-xs text-slate-400 flex items-center gap-1"><LogIn size={12} /> {(t.hora || '').slice(0, 5)}</p>
      </div>
      <div className="min-w-0 order-2 md:order-none">
        <p className="text-sm font-medium text-slate-700 truncate">{t.marca || '—'} {t.modelo || ''}</p>
        <p className="text-sm text-sky-600 flex items-center gap-1 font-mono"><IdCard size={13} /> {t.patente}</p>
      </div>
      <div className="text-right md:text-left order-1 md:order-none">
        <p className="font-bold text-slate-900">{fmt(t.total)}</p>
        <div className="h-1.5 w-14 rounded-full bg-slate-200 mt-1 ml-auto md:ml-0 overflow-hidden"><div className="h-full bg-emerald-500 rounded-full" style={{ width: `${pct}%` }} /></div>
      </div>
      <div className="min-w-0 order-3 md:order-none space-y-0.5">
        {(t.items || []).map((i, k) => (
          <p key={k} className="text-sm text-slate-700 flex items-center gap-1.5 truncate"><ConciergeBell size={13} className="text-slate-400 shrink-0" /> {i.nombre}</p>
        ))}
        {t.campana && <p className="text-[11px] text-violet-600">{t.descuento_nombre}</p>}
      </div>
      <span className={`order-4 md:order-none justify-self-end text-[11px] font-semibold px-2 py-1 rounded-full ${est.cls}`}>{est.label}</span>
    </button>
  )
}

function Resumen({ r }) {
  return (
    <div className={`${glass} rounded-3xl p-5 space-y-4`}>
      <div>
        <p className="text-xs font-semibold tracking-wide text-slate-400">TRABAJOS ({r.trabajos})</p>
        <p className="text-3xl font-bold text-slate-900">{fmt(r.vendido)}</p>
      </div>
      <div className="grid grid-cols-2 lg:grid-cols-1 gap-3">
        <div className="rounded-2xl bg-white/70 p-3">
          <p className="text-xs text-slate-500">Cobrado</p>
          <p className="text-xl font-bold text-emerald-600">{fmt(r.cobrado)}</p>
          <p className="text-xs text-slate-400">{r.cobros} cobros registrados</p>
        </div>
        <div className="rounded-2xl bg-white/70 p-3">
          <p className="text-xs text-slate-500">Pendiente</p>
          <p className="text-xl font-bold text-amber-600">{fmt(r.pendiente)}</p>
          <p className="text-xs text-slate-400">{r.conDeuda} trabajos con deuda</p>
        </div>
      </div>
      {r.recargos > 0 && <p className="text-xs text-slate-500">Pagos extra (recargo crédito): {fmt(r.recargos)}</p>}
    </div>
  )
}

// Qué le falta a un trabajo de otro día: cobrar, terminar o ambas
function detallePendiente(t, pagos) {
  const saldo = Number(t.total) - cobradoDe(t, pagos)
  return [saldo > 0.5 ? `debe ${fmt(saldo)}` : null, t.estado === 'ingresado' ? 'sin finalizar' : null].filter(Boolean).join(' · ')
}

function VistaTrabajos({ trabajos, pagos, anteriores, pagosAnteriores, busqueda, onNuevo, onAbrir, onHistorial }) {
  const q = busqueda.trim().toLowerCase()
  const visibles = trabajos.filter(t => !t.anulado)
    .filter(t => !q || [t.cliente, t.patente, t.marca, t.modelo].some(v => (v || '').toLowerCase().includes(q)))
    .sort((a, b) => (b.hora || '').localeCompare(a.hora || ''))
  const [verPend, setVerPend] = useState(false)
  const r = resumenDia(trabajos, pagos)
  const pendAnt = anteriores.filter(t => !t.anulado)
    .filter(t => !q || [t.cliente, t.patente, t.marca, t.modelo].some(v => (v || '').toLowerCase().includes(q)))
    .sort((a, b) => (a.fecha + (a.hora || '')).localeCompare(b.fecha + (b.hora || '')))

  return (
    <div className="grid lg:grid-cols-[1fr_300px] gap-4 items-start">
      <section className={`${glass} rounded-3xl p-4 md:p-6`}>
        <div className="flex items-start justify-between gap-3 mb-5">
          <div>
            <h1 className="text-2xl md:text-3xl font-bold tracking-tight text-slate-900">Trabajos</h1>
            <p className="text-xs text-slate-400 flex items-center gap-1 mt-0.5"><Eye size={12} /> Fecha de ingreso ({visibles.length})</p>
          </div>
          <button onClick={onNuevo} className={`${btnPrimario} hidden md:inline-flex px-5 py-2.5`}><Plus size={18} /> Nuevo trabajo</button>
        </div>
        <div className="inline-flex items-center gap-2 rounded-xl bg-white/70 border border-slate-200/80 px-3 py-2 mb-4 text-sky-600 font-medium">
          <CalendarDays size={16} /> {fechaLarga()}
        </div>
        {q.length >= 3 && (
          <button onClick={onHistorial}
            className="w-full mb-4 flex items-center gap-2 rounded-2xl border border-sky-300/70 bg-sky-50/80 hover:bg-sky-50 px-4 py-3 text-left transition">
            <Search size={16} className="text-sky-700 shrink-0" />
            <span className="flex-1 text-sm font-semibold text-sky-800">Ver historial y servicios de «{busqueda.trim()}» (semanas, meses, totales)</span>
            <Lock size={14} className="text-sky-700" />
          </button>
        )}
        <CumpleanosSemana saludo={nombreParaSaludo} direccion={LOCAL_DIRECCION} />
        {pendAnt.length > 0 && (
          <button onClick={() => setVerPend(true)}
            className="w-full mb-5 flex items-center gap-2 rounded-2xl border border-amber-300/70 bg-amber-50/70 hover:bg-amber-50 px-4 py-3 text-left transition">
            <Flag size={16} className="text-amber-700 shrink-0" />
            <span className="flex-1 text-sm font-semibold text-amber-800">Pendientes de días anteriores (por cobrar o terminar)</span>
            <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-amber-200 text-amber-800">{pendAnt.length}</span>
            <ChevronDown size={16} className="text-amber-700" />
          </button>
        )}
        {verPend && (
          <Modal titulo="Pendientes de días anteriores" onCerrar={() => setVerPend(false)}
            subtitulo={<p className="text-xs text-slate-500 mt-0.5">Toca un trabajo para finalizarlo, cobrarlo o entregarlo.</p>}>
            {pendAnt.map(t => (
              <div key={t.id}>
                <p className="text-[11px] text-amber-700 ml-1 mb-0.5">Ingresó el {ddmm(t.fecha)} · {detallePendiente(t, pagosAnteriores)}</p>
                <FilaTrabajo t={t} pagos={pagosAnteriores} onClick={() => { setVerPend(false); onAbrir(t) }} />
              </div>
            ))}
          </Modal>
        )}
        <div className="space-y-2">
          {visibles.length === 0 && (
            <div className="rounded-2xl bg-white/60 border border-white/80 p-10 text-center text-sm text-slate-500">
              {q ? 'Ningún trabajo coincide con la búsqueda.' : 'Todavía no hay trabajos hoy. Toca "Nuevo trabajo" para registrar el primero.'}
            </div>
          )}
          {visibles.map(t => <FilaTrabajo key={t.id} t={t} pagos={pagos} onClick={() => onAbrir(t)} />)}
        </div>
      </section>
      <Resumen r={r} />
    </div>
  )
}

// ---------- Ventas del mes (con clave) ----------
const nombreMes = (ym) => {
  const [y, m] = ym.split('-').map(Number)
  const n = new Date(y, m - 1, 1).toLocaleDateString('es-CL', { month: 'long', year: 'numeric' })
  return n.charAt(0).toUpperCase() + n.slice(1)
}
const ymHoy = () => hoyLocal().slice(0, 7)
const ymAnterior = () => { const [y, m] = ymHoy().split('-').map(Number); const d = new Date(y, m - 2, 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}` }
const finMes = (ym) => { const [y, m] = ym.split('-').map(Number); return `${ym}-${String(new Date(y, m, 0).getDate()).padStart(2, '0')}` }

async function traerTodo(consulta) {
  const out = []
  for (let from = 0; ; from += 1000) {
    const { data, error } = await consulta().range(from, from + 999)
    if (error) throw error
    out.push(...data)
    if (data.length < 1000) break
  }
  return out
}

// Un mismo día puede quedar repartido (una parte en Aquapp y otra en la caja propia): se suman las dos.
// Si una patente aparece en ambas el mismo día, se cuenta solo la de la caja propia.
function unirFuentes(aq, tr) {
  const clave = (r) => `${r.fecha}|${normalizePatente(r.patente)}`
  const enCaja = new Set(tr.map(clave))
  return { deAquapp: aq.filter(r => !enCaja.has(clave(r))), deCaja: tr }
}

// Unifica Aquapp y la caja propia en filas { fecha, cliente, patente, servicio, vendido, cobrado }.
async function cargarVentas(desde, hasta) {
  const filas = []
  const aq = await traerTodo(() => supabase.from('trabajos_aquapp').select('id, fecha, cliente, patente, servicios, monto, descuento, cobrado')
    .eq('local_id', LOCAL_FONTOVA).gte('fecha', desde).lte('fecha', hasta).order('id'))
  let tr = [], cob = {}
  if (hasta >= CAJA_DESDE) {
    const d2 = desde > CAJA_DESDE ? desde : CAJA_DESDE
    tr = await traerTodo(() => supabase.from('caja_trabajos').select('id, fecha, cliente, patente, items, total, anulado, created_at')
      .eq('local_id', LOCAL_FONTOVA).gte('fecha', d2).lte('fecha', hasta).eq('anulado', false).order('created_at'))
    // Sin tope de fecha: el saldo de un trabajo puede pagarse días después, incluso el mes siguiente
    const pg = await traerTodo(() => supabase.from('caja_pagos').select('id, trabajo_id, monto').eq('local_id', LOCAL_FONTOVA).gte('fecha', d2).order('id'))
    pg.forEach(p => { cob[p.trabajo_id] = (cob[p.trabajo_id] || 0) + Number(p.monto) })
  }
  const { deAquapp, deCaja } = unirFuentes(aq, tr)
  deAquapp.forEach(r => filas.push({ fecha: r.fecha, cliente: r.cliente, patente: r.patente, servicio: r.servicios, vendido: Number(r.monto) - Number(r.descuento || 0), cobrado: Number(r.cobrado) }))
  deCaja.forEach(t => filas.push({ fecha: t.fecha, cliente: t.cliente, patente: t.patente, servicio: (t.items || []).map(i => i.nombre).join(' | '), vendido: Number(t.total), cobrado: cob[t.id] || 0 }))
  return filas
}
const moverDiaStr = (f, n) => { const [y, m, d] = f.split('-').map(Number); const x = new Date(y, m - 1, d + n); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}` }

function PinVentas({ children }) {
  const [ok, setOk] = useState(() => { try { return sessionStorage.getItem(VENTAS_KEY) === VENTAS_HASH } catch { return false } })
  const [pin, setPin] = useState('')
  const [error, setError] = useState(false)
  if (ok) return children
  async function entrar(e) {
    e.preventDefault()
    const h = await sha256('alpha-cleaners-caja:' + pin.trim())
    if (h === VENTAS_HASH) { try { sessionStorage.setItem(VENTAS_KEY, h) } catch { /* pedirá la clave de nuevo */ } setOk(true); return }
    await new Promise(r => setTimeout(r, 1000))
    setError(true); setPin('')
  }
  return (
    <form onSubmit={entrar} className={`${glass} rounded-3xl p-8 max-w-sm mx-auto space-y-4 text-center`}>
      <div className="w-12 h-12 rounded-2xl bg-slate-900 flex items-center justify-center mx-auto"><Lock size={20} className="text-white" /></div>
      <div><h2 className="font-bold text-lg">Ventas</h2><p className="text-sm text-slate-500">Ingresa la clave para ver las ventas</p></div>
      <input type="password" inputMode="numeric" autoFocus value={pin} placeholder="Clave" onChange={e => { setPin(e.target.value); setError(false) }} className={`${inputCls} text-center tracking-[0.4em]`} />
      {error && <p className="text-sm text-rose-600">Clave incorrecta</p>}
      <button type="submit" disabled={!pin} className={`${btnPrimario} w-full py-3`}>Ver ventas</button>
    </form>
  )
}

const claveCliente = (f) => (f.cliente || '').trim().toLowerCase() || normalizePatente(f.patente)

function ResumenMes({ ym, cliente }) {
  const [filas, setFilas] = useState(null)
  const [error, setError] = useState(false)
  const [abierto, setAbierto] = useState(null)
  useEffect(() => {
    let vivo = true
    cargarVentas(`${ym}-01`, finMes(ym)).then(f => vivo && setFilas(f)).catch(() => vivo && setError(true))
    return () => { vivo = false }
  }, [ym])

  if (error) return <div className={`${glass} rounded-3xl p-5 text-sm text-rose-600`}>No se pudieron cargar las ventas de {nombreMes(ym)}.</div>
  if (!filas) return <div className={`${glass} rounded-3xl p-5 text-sm text-slate-500`}>Cargando {nombreMes(ym)}...</div>
  const todas = filas
  const filas_ = cliente ? todas.filter(f => claveCliente(f) === cliente.key) : todas
  const vendido = filas_.reduce((a, f) => a + f.vendido, 0)
  const cobrado = filas_.reduce((a, f) => a + f.cobrado, 0)
  const dias = Object.entries(filas_.reduce((acc, f) => { (acc[f.fecha] ||= []).push(f); return acc }, {})).sort((a, b) => b[0].localeCompare(a[0]))
  const antesDeCaja = ym < CAJA_DESDE.slice(0, 7)

  return (
    <section className={`${glass} rounded-3xl p-4 md:p-6 space-y-4`}>
      <div>
        <p className="text-xs font-semibold tracking-wide text-slate-400">{nombreMes(ym).toUpperCase()}</p>
        <p className="text-3xl font-bold text-slate-900">{fmt(vendido)}</p>
        <p className="text-xs text-slate-500">{cliente ? `Solo ${cliente.nombre}` : 'Ventas totales'} · {filas_.length} trabajos</p>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div className="rounded-2xl bg-white/70 p-3"><p className="text-xs text-slate-500">Cobrado</p><p className="text-lg font-bold text-emerald-600">{fmt(cobrado)}</p></div>
        <div className="rounded-2xl bg-white/70 p-3"><p className="text-xs text-slate-500">Por cobrar</p><p className="text-lg font-bold text-amber-600">{fmt(Math.max(0, vendido - cobrado))}</p></div>
      </div>
      <p className="text-[11px] text-slate-400">Ventas = precio de los servicios menos descuentos. {antesDeCaja ? 'Datos de Aquapp.' : 'Suma lo registrado en este link y en Aquapp; una misma patente el mismo día se cuenta una sola vez.'}</p>
      <div className="space-y-1.5">
        {dias.length === 0 && <p className="text-sm text-slate-500 px-1">{cliente ? 'Sin servicios de este cliente en el mes.' : 'Sin datos en este mes.'}</p>}
        {dias.map(([fecha, fs]) => {
          const v = fs.reduce((a, f) => a + f.vendido, 0)
          const open = abierto === fecha
          return (
            <div key={fecha} className="rounded-2xl bg-white/60 border border-white/80">
              <button onClick={() => setAbierto(open ? null : fecha)} className="w-full flex items-center gap-3 px-3 py-2.5 text-left">
                <span className="text-sm font-medium text-slate-700 w-16">{ddmm(fecha)}</span>
                <span className="text-xs text-slate-400 flex-1">{fs.length} trabajos</span>
                <span className="font-semibold text-slate-900">{fmt(v)}</span>
                {open ? <ChevronUp size={16} className="text-slate-400" /> : <ChevronDown size={16} className="text-slate-400" />}
              </button>
              {open && (
                <div className="px-3 pb-3 space-y-1 border-t border-slate-200/60 pt-2">
                  {fs.map((f, i) => (
                    <div key={i} className="flex gap-2 text-xs text-slate-600">
                      <span className="flex-1 min-w-0 truncate">{f.cliente || 'Sin nombre'} · {f.patente || 's/patente'} · {f.servicio}</span>
                      <span className="font-medium text-slate-800">{fmt(f.vendido)}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )
        })}
      </div>
    </section>
  )
}

// ---------- Historial de un cliente (por nombre o patente): servicios por semana / mes ----------
const lunesDe = (f) => { const [y, m, d] = f.split('-').map(Number); const x = new Date(y, m - 1, d); const dow = (x.getDay() + 6) % 7; return moverDiaStr(f, -dow) }

async function buscarHistorial(texto) {
  const q = texto.trim().replace(/[%,()]/g, ' ')
  const norm = normalizePatente(q)
  const filtros = [`cliente.ilike.%${q}%`]
  if (norm.length >= 4) filtros.push(`patente.ilike.%${patronPatente(norm)}%`)
  const [aq, tr] = await Promise.all([
    traerTodo(() => supabase.from('trabajos_aquapp').select('id, fecha, cliente, patente, marca, modelo, servicios, monto, descuento, es_membresia')
      .eq('local_id', LOCAL_FONTOVA).or(filtros.join(',')).order('id')),
    traerTodo(() => supabase.from('caja_trabajos').select('id, fecha, cliente, patente, marca, modelo, items, total, anulado, created_at')
      .eq('local_id', LOCAL_FONTOVA).eq('anulado', false).or(filtros.join(',')).order('created_at')),
  ])
  const { deAquapp, deCaja } = unirFuentes(aq, tr)
  const filas = [
    ...deAquapp.map(r => ({ fecha: r.fecha, cliente: r.cliente, patente: r.patente, vehiculo: [r.marca, r.modelo].filter(Boolean).join(' '), servicio: r.servicios, monto: Number(r.monto) - Number(r.descuento || 0), membresia: r.es_membresia })),
    ...deCaja.map(t => ({ fecha: t.fecha, cliente: t.cliente, patente: t.patente, vehiculo: [t.marca, t.modelo].filter(Boolean).join(' '), servicio: (t.items || []).map(i => i.nombre).join(' | '), monto: Number(t.total), membresia: (t.items || []).some(i => i.es_membresia) })),
  ]
  // Un "cliente" = patente (si tiene) o nombre
  const grupos = {}
  filas.forEach(f => { const k = (f.cliente || '').trim().toLowerCase() || normalizePatente(f.patente); (grupos[k] ||= []).push(f) })
  return Object.values(grupos).map(fs => fs.sort((a, b) => b.fecha.localeCompare(a.fecha))).sort((a, b) => b[0].fecha.localeCompare(a[0].fecha))
}

const vehiculosDe = (fs) => {
  const v = {}
  fs.forEach(f => { const k = normalizePatente(f.patente) || 's/patente'; if (!v[k]) v[k] = `${f.patente || 's/patente'}${f.vehiculo ? ' ' + f.vehiculo : ''}` })
  const l = Object.values(v)
  return l.length > 2 ? `${l.length} vehículos: ${l.slice(0, 2).join(', ')}…` : l.join(' · ')
}

function BuscadorCliente({ onCliente, externo }) {
  const [texto, setTexto] = useState(externo || '')
  useEffect(() => { if (externo !== undefined) setTexto(externo) }, [externo])
  const [grupos, setGrupos] = useState(null)
  const [cargando, setCargando] = useState(false)
  const [sel, setSel] = useState(null)
  const [por, setPor] = useState('semana')

  useEffect(() => {
    setSel(null)
    if (texto.trim().length < 3) { setGrupos(null); return }
    setCargando(true)
    let vivo = true
    const id = setTimeout(() => {
      buscarHistorial(texto).then(g => vivo && setGrupos(g)).catch(() => vivo && setGrupos([])).finally(() => vivo && setCargando(false))
    }, 400)
    return () => { vivo = false; clearTimeout(id) }
  }, [texto])

  const hist = sel !== null && grupos ? grupos[sel] : null
  useEffect(() => {
    onCliente(hist ? { key: claveCliente(hist[0]), nombre: hist[0].cliente || hist[0].patente || 'cliente' } : null)
  }, [hist]) // eslint-disable-line react-hooks/exhaustive-deps
  // Todos los periodos desde el primer servicio hasta hoy (los vacíos también), del más nuevo al más antiguo
  const periodos = useMemo(() => {
    if (!hist) return []
    const m = {}
    hist.forEach(f => {
      const k = por === 'semana' ? lunesDe(f.fecha) : f.fecha.slice(0, 7)
      ;(m[k] ||= []).push(f)
    })
    const hoy = hoyLocal()
    const primero = hist[hist.length - 1].fecha
    const claves = []
    if (por === 'semana') {
      for (let k = lunesDe(hoy); k >= lunesDe(primero); k = moverDiaStr(k, -7)) claves.push(k)
    } else {
      let [y, mo] = hoy.slice(0, 7).split('-').map(Number)
      const [y0, m0] = primero.slice(0, 7).split('-').map(Number)
      while (y > y0 || (y === y0 && mo >= m0)) { claves.push(`${y}-${String(mo).padStart(2, '0')}`); mo--; if (mo === 0) { mo = 12; y-- } }
    }
    return claves.map(k => [k, m[k] || []])
  }, [hist, por])

  return (
    <section className={`${glass} rounded-3xl p-4 md:p-6 space-y-3`}>
      <p className="font-semibold text-slate-900 flex items-center gap-2"><Search size={16} /> Buscar cliente</p>
      <input value={texto} onChange={e => setTexto(e.target.value)} placeholder="Nombre o patente (mín. 3 letras)" className={inputCls} />
      {cargando && <p className="text-xs text-slate-500">Buscando...</p>}
      {grupos && !cargando && grupos.length === 0 && <p className="text-sm text-slate-500">No hay servicios para esa búsqueda.</p>}
      {grupos && sel === null && grupos.length > 0 && (
        <div className="space-y-1.5">
          {grupos.slice(0, 30).map((g, i) => (
            <button key={i} onClick={() => setSel(i)} className="w-full text-left rounded-2xl bg-white/70 border border-white/80 hover:bg-white px-3 py-2.5 flex items-center gap-3">
              <span className="flex-1 min-w-0">
                <span className="block text-sm font-semibold text-slate-800 truncate">{g[0].cliente || 'Sin nombre'}</span>
                <span className="block text-xs text-slate-500 truncate">{vehiculosDe(g)} · última visita {ddmm(g[0].fecha)}</span>
              </span>
              <span className="text-xs text-slate-500">{g.length} serv.</span>
            </button>
          ))}
        </div>
      )}
      {hist && (
        <div className="space-y-3">
          <button onClick={() => setSel(null)} className="text-xs text-sky-600 flex items-center gap-1"><ChevronLeft size={14} /> Volver a los resultados</button>
          <p className="text-[11px] text-violet-600">Los resúmenes de cada mes (abajo) muestran solo a este cliente.</p>
          <div>
            <p className="font-bold text-slate-900">{hist[0].cliente || 'Sin nombre'}</p>
            <p className="text-xs text-slate-500">{vehiculosDe(hist)}</p>
          </div>
          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="rounded-2xl bg-white/70 p-2"><p className="text-lg font-bold">{hist.length}</p><p className="text-[11px] text-slate-500">servicios</p></div>
            <div className="rounded-2xl bg-white/70 p-2"><p className="text-lg font-bold">{fmt(hist.reduce((a, f) => a + f.monto, 0))}</p><p className="text-[11px] text-slate-500">gastado</p></div>
            <div className="rounded-2xl bg-white/70 p-2"><p className="text-lg font-bold">{ddmm(hist[0].fecha)}</p><p className="text-[11px] text-slate-500">última visita</p></div>
          </div>
          <div className="flex gap-2">
            {['semana', 'mes'].map(k => <button key={k} onClick={() => setPor(k)} className={chip(por === k)}>Por {k}</button>)}
          </div>
          <div className="space-y-1.5">
            {periodos.map(([k, fs]) => (
              <div key={k} className={`rounded-2xl border border-white/80 px-3 py-2.5 ${fs.length ? 'bg-white/60' : 'bg-white/30'}`}>
                <div className={`flex justify-between text-sm font-semibold ${fs.length ? 'text-slate-800' : 'text-slate-400'}`}>
                  <span>{por === 'semana' ? `Semana del ${ddmm(k)}` : nombreMes(k)} · {fs.length ? `${fs.length} ${fs.length === 1 ? 'servicio' : 'servicios'}` : 'sin servicios'}</span>
                  <span>{fmt(fs.reduce((a, f) => a + f.monto, 0))}</span>
                </div>
                {fs.map((f, i) => (
                  <div key={i} className="flex gap-2 text-xs text-slate-600 mt-1">
                    <span className="w-12 shrink-0">{ddmm(f.fecha)}</span>
                    <span className="flex-1 min-w-0 truncate">{f.patente ? `${f.patente} · ` : ''}{f.servicio}{f.membresia ? ' · membresía' : ''}</span>
                    <span className="font-medium text-slate-800">{fmt(f.monto)}</span>
                  </div>
                ))}
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  )
}

function VistaVentas({ busqueda }) {
  const [cliente, setCliente] = useState(null)
  const [meses, setMeses] = useState(2)       // cuántos meses se muestran (actual + anteriores)
  const [oldest, setOldest] = useState(null)  // mes más antiguo con datos
  useEffect(() => {
    supabase.from('trabajos_aquapp').select('fecha').eq('local_id', LOCAL_FONTOVA).order('fecha').limit(1)
      .then(({ data }) => setOldest(data?.[0]?.fecha?.slice(0, 7) || null))
  }, [])
  const lista = Array.from({ length: meses }, (_, i) => { const [y, m] = ymHoy().split('-').map(Number); const d = new Date(y, m - 1 - i, 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}` })
  const hayMas = oldest ? lista[lista.length - 1] > oldest : false
  return (
    <PinVentas>
      <div className="space-y-4">
        <h1 className="text-2xl md:text-3xl font-bold tracking-tight text-slate-900 px-1">Ventas</h1>
        <BuscadorCliente onCliente={setCliente} externo={busqueda} />
        <div className="grid lg:grid-cols-2 gap-4 items-start">
          {lista.map(ym => <ResumenMes key={ym} ym={ym} cliente={cliente} />)}
        </div>
        {hayMas && <button onClick={() => setMeses(m => m + 1)} className={`${btnSecundario} w-full py-3`}>Ver un mes anterior</button>}
      </div>
    </PinVentas>
  )
}

// ---------- Uso de la membresía Gold ----------
const ddmm = (f) => f.split('-').reverse().slice(0, 2).join('-')
const MES = () => new Date().toLocaleDateString('es-CL', { month: 'long' })

function PanelMembresia({ membresia, servicios, items, onAgregar, onQuitar }) {
  const servInterior = servicios.find(s => s.es_membresia && tipoUsoMembresia(s.nombre) === 'interior')
  const servExterior = servicios.find(s => s.es_membresia && tipoUsoMembresia(s.nombre) === 'exterior')
  const enFormulario = (tipo) => items.filter(i => i.es_membresia && tipoUsoMembresia(i.nombre_base || i.nombre) === tipo)
  const usadosInt = membresia.usos.filter(u => u.tipo === 'interior')
  const nuevosInt = enFormulario('interior')
  const nuevosExt = enFormulario('exterior')
  const quedan = Math.max(0, membresia.cupoInterior - usadosInt.length - nuevosInt.length)

  return (
    <div className="rounded-2xl border border-amber-300/70 bg-gradient-to-br from-amber-50/90 to-yellow-50/70 p-4 space-y-3">
      <div className="flex items-center gap-2 text-sm font-semibold text-amber-700"><Crown size={16} /> Membresía Gold · uso de {MES()}</div>
      <div>
        <p className="text-xs text-slate-600 mb-1.5">
          Lavados con interior: <b>{usadosInt.length} de {membresia.cupoInterior}</b> usados
          {quedan > 0 ? ` · le ${quedan === 1 ? 'queda 1' : `quedan ${quedan}`}` : ''}
        </p>
        <div className="space-y-1.5">
          {Array.from({ length: membresia.cupoInterior }).map((_, i) => {
            if (i < usadosInt.length) {
              return <label key={i} className="flex items-center gap-2 text-sm text-slate-400"><input type="checkbox" checked disabled className="w-4 h-4" /> Lavado con interior {i + 1} · usado el {ddmm(usadosInt[i].fecha)}</label>
            }
            const nuevo = nuevosInt[i - usadosInt.length]
            // Solo se puede marcar el siguiente lavado disponible (en orden) y nunca más que el cupo del mes
            // Además, un vehículo lleva un solo lavado: con uno marcado no se puede marcar otro
            const habilitado = Boolean(nuevo) || (nuevosInt.length === 0 && i === usadosInt.length)
            return (
              <label key={i} className={`flex items-center gap-2 text-sm ${nuevo ? 'text-amber-800 font-medium' : habilitado ? 'text-slate-700' : 'text-slate-400'}`}>
                <input type="checkbox" className="w-4 h-4" checked={Boolean(nuevo)} disabled={!habilitado}
                  onChange={() => nuevo ? onQuitar(nuevo.key) : servInterior && onAgregar(servInterior)} />
                Lavado con interior {i + 1}{nuevo ? ' · se usa ahora' : ' · disponible'}
              </label>
            )
          })}
        </div>
        {usadosInt.length >= membresia.cupoInterior && nuevosInt.length === 0 && (
          <p className="text-xs text-amber-700 mt-1.5">Ya usó sus {membresia.cupoInterior} lavados con interior de este mes: no se pueden registrar más como membresía. Si quiere otro, se cobra como servicio normal.</p>
        )}
      </div>
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <p className="text-xs text-slate-600">Lavados exteriores: ilimitados · {membresia.exterioresUsados} este mes{nuevosExt.length ? ` (+${nuevosExt.length} ahora)` : ''}</p>
        {nuevosExt.length
          ? <button type="button" onClick={() => onQuitar(nuevosExt[nuevosExt.length - 1].key)} className="text-xs text-slate-500 hover:text-rose-600">Quitar lavado exterior</button>
          : <button type="button" onClick={() => servExterior && onAgregar(servExterior)} className={chip(false)}>+ Usar lavado exterior</button>}
      </div>
    </div>
  )
}

// ---------- Creando trabajo (modal, como Aquapp) ----------
const formVacio = () => ({ patente: '', cliente: '', telefono: '', marca: '', modelo: '', tamano: '', notas: '' })

// Sugerencias de clientes ya conocidos mientras se escribe el nombre o el teléfono (no volver a anotarlos
// cuando llegan con otro vehículo)
function SugerenciasCliente({ texto, onElegir }) {
  const [lista, setLista] = useState(null)
  useEffect(() => {
    if (!texto || texto.trim().length < 3) { setLista(null); return }
    let vivo = true
    const id = setTimeout(() => {
      buscarClientes(texto).then(l => vivo && setLista(l)).catch(() => vivo && setLista(null))
    }, 350)
    return () => { vivo = false; clearTimeout(id) }
  }, [texto])
  if (!lista?.length) return null
  return (
    <div className="rounded-2xl border border-sky-200 bg-sky-50/80 p-2 space-y-1.5">
      <p className="text-xs font-medium text-sky-800 px-1">¿Es un cliente que ya vino? Tócalo para no anotarlo de nuevo.</p>
      {lista.map((c, i) => (
        <div key={i} className="rounded-xl bg-white border border-slate-200/80 px-3 py-2">
          <button type="button" onClick={() => onElegir(c)} className="w-full text-left">
            <span className="block text-sm font-semibold text-slate-800">{c.nombre || 'Sin nombre'}</span>
            <span className="block text-xs text-slate-500">{c.telefono || 'sin teléfono'} · usar sus datos</span>
          </button>
          {c.vehiculos.length > 0 && (
            <div className="flex flex-wrap gap-1.5 mt-1.5">
              {c.vehiculos.map(v => (
                <button key={v.patente} type="button" onClick={() => onElegir(c, v)}
                  className="text-[11px] px-2 py-1 rounded-lg bg-slate-100 text-slate-700 hover:bg-sky-100">
                  {v.patente}{v.modelo || v.marca ? ` · ${v.modelo || v.marca}` : ''}
                </button>
              ))}
            </div>
          )}
        </div>
      ))}
    </div>
  )
}

function ModalNuevoTrabajo({ servicios, descuentos, onGuardado, onCerrar }) {
  const [form, setForm] = useState(formVacio)
  const [items, setItems] = useState([])
  const [descuentoId, setDescuentoId] = useState('')
  const [filtro, setFiltro] = useState('')
  const [info, setInfo] = useState(null)
  const [buscando, setBuscando] = useState(false)
  const [consulta, setConsulta] = useState('')   // lo que se está escribiendo en nombre o teléfono
  const [saving, setSaving] = useState(false)
  const [msg, setMsg] = useState(null)
  const ahora = useRef(new Date()).current
  // Fecha del trabajo: normalmente hoy; se puede ingresar uno de días anteriores que quedó anotado en papel
  const hoy = hoyLocal()
  const ayer = hoyLocal(new Date(Date.now() - 86400000))
  const minFecha = [CAJA_DESDE, hoyLocal(new Date(Date.now() - DIAS_ATRAS * 86400000))].sort().pop()
  const [dia, setDia] = useState('hoy')   // hoy | ayer | otro
  const [otraFecha, setOtraFecha] = useState(ayer)
  const [horaPasada, setHoraPasada] = useState(horaLocal(ahora).slice(0, 5))
  const fechaTrabajo = dia === 'hoy' ? hoy : dia === 'ayer' ? ayer : otraFecha
  const esPasado = fechaTrabajo < hoy
  const [yaEntregado, setYaEntregado] = useState(true)   // solo para trabajos de días anteriores
  const ultimaBuscada = useRef('')
  const autollenado = useRef({})   // campos que llenó la búsqueda (se reemplazan si cambia la patente)
  const patenteActual = useRef('')
  const formRef = useRef(form)
  formRef.current = form
  const serviciosRef = useRef(servicios)
  serviciosRef.current = servicios

  const set = (k, v) => setForm(f => ({ ...f, [k]: v }))
  // Escribir nombre o teléfono muestra los clientes conocidos que coinciden
  const escribirCliente = (k, v) => { set(k, v); setConsulta(v) }
  function elegirCliente(c, vehiculo) {
    setConsulta('')
    delete autollenado.current.cliente
    delete autollenado.current.telefono
    setForm(f => ({ ...f, cliente: c.nombre || f.cliente, telefono: c.telefono || f.telefono, ...(vehiculo ? { patente: vehiculo.patente } : {}) }))
  }
  const fid = useFidelidad(form.patente, form.telefono, fechaTrabajo)
  const [premio, setPremio] = useState(null)   // 'sellos' | 'cumple' | 'amigo'
  const [referidor, setReferidor] = useState(null)
  // Si cambia el cliente o el vehículo, el premio elegido ya no vale
  useEffect(() => { setPremio(null); setReferidor(null) }, [form.patente])
  useEffect(() => { setPremio(null) }, [form.telefono, fechaTrabajo, fid.cumple.dia, fid.cumple.mes])
  const usarPremio = (clave) => { setPremio(clave); if (clave) setDescuentoId('') }
  const vigentes = descuentos.filter(d => descuentoVigente(d, fechaTrabajo))
  const descuento = premio ? PREMIOS[premio] : vigentes.find(d => String(d.id) === String(descuentoId)) || null
  const calc = calcularTrabajo(items, descuento)
  const rapidos = servicios.filter(s => s.orden <= 6 && !s.es_membresia)
  const filtrados = filtro.trim()
    ? servicios.filter(s => nombreServicio(s).toLowerCase().includes(filtro.trim().toLowerCase())).slice(0, 8)
    : []
  const etiquetaPrecio = (s) => {
    if (!form.tamano) return 'elige tamaño'
    const p = precioServicio(s, form.tamano)
    return p === null ? 'precio a ingresar' : fmt(p)
  }
  // Datos del cliente que faltan (se avisa apenas se buscó la patente)
  const NOMBRES_CAMPO = { cliente: 'nombre', telefono: 'teléfono', marca: 'marca', modelo: 'modelo' }
  const faltan = info && !buscando ? Object.keys(NOMBRES_CAMPO).filter(k => !String(form[k] || '').trim()).map(k => NOMBRES_CAMPO[k]) : []
  const marcar = (k) => (info && !buscando && !String(form[k] || '').trim() ? 'border-amber-400 bg-amber-50/70' : '')
  const tamanoSugerido = info?.tamanoFuente && form.tamano && autollenado.current.tamano === form.tamano
    ? { caja: 'el registrado la última vez', historial: 'según lo que pagó antes', modelo: 'según su modelo' }[info.tamanoFuente]
    : null

  const buscar = useCallback(async (norm) => {
    ultimaBuscada.current = norm
    setBuscando(true)
    let r = null
    try { r = await buscarPatente(norm, serviciosRef.current) } catch { r = null }
    if (patenteActual.current !== norm) { setBuscando(false); return }   // la patente cambió mientras buscaba
    setInfo(r)
    // Reemplaza lo que había llenado una búsqueda anterior; respeta lo que escribió el cajero.
    const f = formRef.current
    const cambios = {}
    const llenados = {}
    for (const k of ['cliente', 'telefono', 'marca', 'modelo', 'tamano']) {
      const puedo = !f[k] || autollenado.current[k] === f[k]
      const nuevo = r?.encontrado ? (r[k] || '') : ''
      if (puedo) { cambios[k] = nuevo; if (nuevo) llenados[k] = nuevo }
    }
    autollenado.current = llenados
    setForm(prev => ({ ...prev, ...cambios }))
    setBuscando(false)
  }, [])

  // Buscar la patente apenas tiene 6 caracteres (las de moto, con el botón "Buscar")
  useEffect(() => {
    const norm = normalizePatente(form.patente)
    patenteActual.current = norm
    if (norm !== ultimaBuscada.current && info) setInfo(null)
    if (norm.length < 6 || norm === ultimaBuscada.current) return
    const id = setTimeout(() => buscar(norm), 400)
    return () => clearTimeout(id)
  }, [form.patente]) // eslint-disable-line react-hooks/exhaustive-deps

  // Al cambiar el tamaño, actualizar los precios que no se editaron a mano
  useEffect(() => {
    setItems(prev => prev.map(it => {
      if (it.manual) return it
      const s = servicios.find(x => x.id === it.servicio_id)
      const p = precioServicio(s, form.tamano)
      return { ...it, precio: p ?? it.precio, sinPrecio: p === null && !it.precio }
    }))
  }, [form.tamano, servicios])

  function agregar(s) {
    const p = precioServicio(s, form.tamano)
    setItems(prev => agregarItem(prev, {
      key: `${s.id}-${Date.now()}-${Math.random()}`, servicio_id: s.id, nombre: nombreServicio(s), nombre_base: s.nombre,
      precio: p ?? 0, sinPrecio: p === null, manual: false, es_membresia: s.es_membresia,
    }))
    setFiltro('')
  }
  const quitar = (key) => setItems(prev => prev.filter(x => x.key !== key))
  const cambiarPrecio = (key, v) => setItems(prev => prev.map(it => it.key === key ? { ...it, precio: v === '' ? '' : Number(v), manual: true, sinPrecio: false } : it))

  async function crear() {
    setMsg(null)
    const patente = normalizePatente(form.patente)
    if (!patente) return setMsg({ ok: false, text: 'Falta la patente del vehículo.' })
    if (!form.tamano) return setMsg({ ok: false, text: 'Elige el tamaño del vehículo.' })
    if (items.length === 0) return setMsg({ ok: false, text: 'Agrega al menos un servicio.' })
    if (items.filter(esLavado).length > 1) return setMsg({ ok: false, text: 'Va un solo lavado por vehículo: quita el que sobra.' })
    if (!fechaTrabajo || fechaTrabajo > hoy || fechaTrabajo < minFecha) return setMsg({ ok: false, text: `La fecha del trabajo debe estar entre el ${ddmm(minFecha)} y hoy.` })
    if (items.some(it => it.precio === '' || (it.sinPrecio && !it.es_membresia))) {
      return setMsg({ ok: false, text: 'Hay un servicio sin precio. Escríbelo antes de crear el trabajo.' })
    }
    const usosInterior = items.filter(i => i.es_membresia && tipoUsoMembresia(i.nombre_base || i.nombre) === 'interior').length
    if (usosInterior > 0) {
      if (!info?.membresia) return setMsg({ ok: false, text: 'Este vehículo no figura como socio: no se puede registrar un lavado de membresía. Si es socio nuevo, avisa a la administración.' })
      const quedan = info.membresia.cupoInterior - info.membresia.interioresUsados
      if (usosInterior > quedan) return setMsg({ ok: false, text: quedan <= 0 ? `Ya usó sus ${info.membresia.cupoInterior} lavados con interior de este mes. Quita el lavado de membresía o cóbralo como servicio normal.` : `Solo le ${quedan === 1 ? 'queda 1 lavado' : `quedan ${quedan} lavados`} con interior este mes.` })
    }
    if (premio && calc.descuentoMonto === 0) return setMsg({ ok: false, text: `Para usar el premio agrega ${PREMIOS[premio].sirve}, o quita el premio.` })
    setSaving(true)
    const ya = new Date()
    const { data: creado, error } = await supabase.from('caja_trabajos').insert({
      local_id: LOCAL_FONTOVA,
      fecha: esPasado ? fechaTrabajo : hoyLocal(ya),
      hora: esPasado ? `${horaPasada || '12:00'}:00` : horaLocal(ya),
      patente,
      cliente: form.cliente.trim() || null,
      telefono: form.telefono.trim() || null,
      marca: form.marca.trim() || null,
      modelo: form.modelo.trim() || null,
      tamano: form.tamano,
      items: items.map(({ servicio_id, nombre, nombre_base, precio, es_membresia }) => ({ servicio_id, nombre, nombre_base, precio: Number(precio) || 0, es_membresia })),
      subtotal: calc.subtotal,
      descuento_id: descuento?.id ?? null,
      descuento_nombre: descuento?.nombre ?? null,
      descuento_monto: calc.descuentoMonto,
      total: calc.total,
      campana: descuento?.campana ?? null,
      notas: form.notas.trim() || null,
      ...(esPasado && yaEntregado ? { estado: 'entregado', finalizado_at: ya.toISOString(), entregado_at: ya.toISOString() } : {}),
    }).select('*').single()
    if (error) { setSaving(false); return setMsg({ ok: false, text: 'No se pudo crear el trabajo. Revisa la conexión e intenta de nuevo.' }) }
    // Beneficios: si algo de esto falla, el trabajo ya quedó creado
    try {
      await guardarCumple(form.telefono, form.cliente.trim(), fid.cumple.dia, fid.cumple.mes)
      if (premio === 'amigo') {
        const [r] = await premiosAmigo(form.telefono, patente)
        if (r) await supabase.from('caja_referidos').update({ canjeado_trabajo_id: creado.id }).eq('id', r.id)
      }
      const mismoTel = referidor && telefonoWhatsApp(referidor.telefono) && telefonoWhatsApp(referidor.telefono) === telefonoWhatsApp(form.telefono)
      if (referidor && !mismoTel && referidor.patente !== patente && info && !info.encontrado) {
        await supabase.from('caja_referidos').insert({
          local_id: LOCAL_FONTOVA, referidor_nombre: referidor.nombre || null, referidor_telefono: telefonoWhatsApp(referidor.telefono),
          referidor_patente: referidor.patente || null, amigo_patente: patente, trabajo_id: creado.id,
        })
      }
    } catch { /* sin conexión */ }
    setSaving(false)
    if (esPasado) return onGuardado(`Trabajo de ${patente} guardado con fecha ${ddmm(fechaTrabajo)}.`, creado)
    onGuardado(`Trabajo de ${patente} creado. Cuando pague, tócalo y elige "Registrar cobro".`)
  }

  return (
    <Modal titulo="Creando trabajo" onCerrar={onCerrar} ancho="max-w-2xl"
      footer={<>
        <button onClick={onCerrar} className={`${btnSecundario} px-5 py-2.5`}>Cerrar</button>
        <button onClick={crear} disabled={saving} className={`${btnPrimario} px-5 py-2.5`}>{saving ? 'Creando...' : `Crear trabajo · ${fmt(calc.total)}`}</button>
      </>}>
      <div className="rounded-2xl bg-white/60 border border-slate-200/70 p-3 space-y-2">
        <p className="text-xs font-medium text-slate-500 flex items-center gap-1.5"><CalendarDays size={14} /> ¿De qué día es el trabajo?</p>
        <div className="grid grid-cols-3 gap-1.5">
          <button type="button" onClick={() => setDia('hoy')} className={chip(dia === 'hoy')}>Hoy</button>
          <button type="button" disabled={ayer < minFecha} onClick={() => setDia('ayer')} className={chip(dia === 'ayer')}>Ayer</button>
          <button type="button" onClick={() => setDia('otro')} className={chip(dia === 'otro')}>Otro día</button>
        </div>
        {dia === 'otro' && <input type="date" min={minFecha} max={hoy} value={otraFecha} onChange={e => e.target.value && setOtraFecha(e.target.value)} className={inputCls} />}
        <div className="flex items-center justify-between gap-2 text-sm font-medium text-slate-800">
          <span>Ingreso: {fechaTrabajo.split('-').reverse().join('-')}</span>
          {esPasado
            ? <input type="time" value={horaPasada} onChange={e => setHoraPasada(e.target.value)} aria-label="Hora de ingreso" className="bg-white border border-slate-200 rounded-lg px-2 py-1.5 text-base" />
            : <span>{horaLocal(ahora).slice(0, 5)}</span>}
        </div>
        {esPasado && (<>
          <label className="flex items-center gap-2 text-sm text-slate-700 select-none">
            <input type="checkbox" checked={yaEntregado} onChange={e => setYaEntregado(e.target.checked)} className="w-4 h-4" />
            El auto ya se entregó
          </label>
          <p className="text-xs text-amber-700">Se guarda con fecha {ddmm(fechaTrabajo)} y después se abre el cobro con esa misma fecha. Si ya estaba ingresado (aquí o en Aquapp), no lo repitas.</p>
        </>)}
      </div>

      {/* Vehículo */}
      <div>
        <label className={labelCls}>Vehículo · patente *</label>
        <div className="relative">
          <Car size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input value={form.patente} onChange={e => set('patente', e.target.value.toUpperCase())} placeholder="ABCD12"
            autoCapitalize="characters" autoComplete="off" autoFocus
            className={`${inputCls} pl-9 font-mono tracking-wider uppercase text-lg`} />
          {buscando
            ? <RefreshCw size={15} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 animate-spin" />
            : normalizePatente(form.patente).length >= 5 && !info && (
              <button type="button" onClick={() => buscar(normalizePatente(form.patente))} className="absolute right-2 top-1/2 -translate-y-1/2 text-xs font-semibold text-sky-600 px-2 py-1">Buscar</button>
            )}
        </div>
        {info && (
          <div className="mt-1.5 flex items-center gap-2 flex-wrap text-xs">
            {info.encontrado
              ? <span className="text-emerald-600 font-medium">Cliente conocido{info.ultimaVisita ? ` · última visita ${info.ultimaVisita.split('-').reverse().join('-')}` : ''}</span>
              : <span className="text-slate-500">Patente nueva. Si el cliente ya ha venido con otro auto, escribe su nombre o teléfono y elígelo.</span>}
            {info.socio && <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-100 text-amber-700 font-medium"><Crown size={11} /> Socio con membresía{info.zafepay?.plan ? ` · ${info.zafepay.plan}` : ''}{info.zafepay?.estado === 'indebt' ? ' · con pago pendiente' : ''}</span>}
          </div>
        )}
      </div>
      {info?.membresia && info.membresia.interioresUsados < info.membresia.cupoInterior
        && items.some(i => !i.es_membresia && /^lavado full/i.test(i.nombre_base || i.nombre)) && (
        <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
          Ojo: es socio y todavía tiene lavados con interior disponibles. ¿Corresponde cobrarle este Lavado full? Si no, usa la casilla de la membresía.
        </p>
      )}
      {info?.membresia && <PanelMembresia membresia={info.membresia} servicios={servicios} items={items} onAgregar={agregar} onQuitar={quitar} />}

      {/* Cliente */}
      {faltan.length > 0 && (
        <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
          <AlertTriangle size={13} className="inline -mt-0.5 mr-1" />
          {info?.encontrado ? 'A este cliente le faltan datos' : 'Cliente nuevo: completa sus datos'}: <b>{faltan.join(', ')}</b>. Pídeselos y anótalos.
        </p>
      )}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div><label className={labelCls}>Cliente</label><input value={form.cliente} onChange={e => escribirCliente('cliente', e.target.value)} placeholder="Nombre y apellido" autoComplete="off" className={`${inputCls} ${marcar('cliente')}`} /></div>
        <div><label className={labelCls}>Teléfono</label><input value={form.telefono} onChange={e => escribirCliente('telefono', e.target.value)} inputMode="tel" placeholder="+569..." autoComplete="off" className={`${inputCls} ${marcar('telefono')}`} /></div>
        {consulta && <div className="sm:col-span-2"><SugerenciasCliente texto={consulta} onElegir={elegirCliente} /></div>}
        <div><label className={labelCls}>Marca</label><input value={form.marca} onChange={e => set('marca', e.target.value)} className={`${inputCls} ${marcar('marca')}`} /></div>
        <div><label className={labelCls}>Modelo</label><input value={form.modelo} onChange={e => set('modelo', e.target.value)} className={`${inputCls} ${marcar('modelo')}`} /></div>
      </div>
      <div>
        <label className={labelCls}>Tamaño *{tamanoSugerido && <span className="text-sky-600"> · sugerido {tamanoSugerido} (puedes cambiarlo)</span>}</label>
        <div className="grid grid-cols-5 gap-1.5">
          {TAMANOS.map(t => <button key={t.key} type="button" onClick={() => set('tamano', t.key)} className={`${chip(form.tamano === t.key)} px-1`}>{t.label}</button>)}
        </div>
      </div>

      {info && !info.encontrado && <CampoReferido referidor={referidor} onElegir={setReferidor} Sugerencias={SugerenciasCliente} patenteNueva={form.patente} inputCls={inputCls} />}
      {normalizePatente(form.patente).length >= 5 && <PanelFidelidad fid={fid} socio={info?.socio} premio={premio} onUsar={usarPremio} items={items} />}

      {/* Servicios */}
      <div className="space-y-2">
        <label className={labelCls}>Servicio/s * · un solo lavado por vehículo (si eliges otro, lo reemplaza)</label>
        <div className="flex flex-wrap gap-2">
          {rapidos.map(s => {
            const puesto = esLavado(s) && items.some(i => i.servicio_id === s.id)
            return (
              <button key={s.id} type="button" disabled={puesto} onClick={() => agregar(s)} className={`${chip(puesto)} text-left`}>
                {puesto ? '✓' : '+'} {nombreServicio(s)} <span className={`text-xs font-normal ${puesto ? 'opacity-70' : 'text-slate-400'}`}>· {etiquetaPrecio(s)}</span>
              </button>
            )
          })}
        </div>
        <div className="relative">
          <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input value={filtro} onChange={e => setFiltro(e.target.value)} placeholder="Buscar otro servicio (tapiz, motor, cera...)" className={`${inputCls} pl-9`} />
        </div>
        {filtrados.length > 0 && (
          <div className="rounded-xl border border-slate-200/80 bg-white/80 divide-y divide-slate-100">
            {filtrados.map(s => (
              <button key={s.id} type="button" onClick={() => agregar(s)} className="w-full flex justify-between items-center px-3 py-2.5 text-left hover:bg-sky-50">
                <span className="text-sm text-slate-800">{nombreServicio(s)}</span>
                <span className="text-xs text-slate-400">{etiquetaPrecio(s)}</span>
              </button>
            ))}
          </div>
        )}
        {items.length > 0 && (
          <div className="rounded-xl bg-white/60 border border-slate-200/70 p-2 space-y-1.5">
            {items.map(it => (
              <div key={it.key} className="flex items-center gap-2">
                <ConciergeBell size={14} className="text-slate-400 shrink-0" />
                <span className="flex-1 text-sm text-slate-800 min-w-0 truncate">{it.nombre}</span>
                <input type="number" inputMode="numeric" value={it.precio} onChange={e => cambiarPrecio(it.key, e.target.value)}
                  className={`w-28 bg-white border ${it.sinPrecio && !it.es_membresia ? 'border-amber-400' : 'border-slate-200'} text-slate-900 rounded-lg px-2 py-1.5 text-right`} />
                <button type="button" onClick={() => quitar(it.key)} className="text-slate-400 hover:text-rose-600 p-1"><X size={16} /></button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Descuento y total */}
      <div className="grid sm:grid-cols-2 gap-3 items-end">
        <div>
          <label className={labelCls}>Descuento</label>
          <select value={premio ?? descuentoId} onChange={e => { setPremio(null); setDescuentoId(e.target.value) }} className={inputCls}>
            <option value="">Sin descuento</option>
            {premio && <option value={premio}>{PREMIOS[premio].nombre}</option>}
            {vigentes.map(d => <option key={d.id} value={d.id}>{d.nombre} ({Number(d.porcentaje)}%)</option>)}
          </select>
        </div>
        <div className="rounded-xl bg-white/70 border border-slate-200/70 px-3 py-2 text-sm">
          <div className="flex justify-between text-slate-500"><span>Subtotal</span><span>{fmt(calc.subtotal)}</span></div>
          {calc.descuentoMonto > 0 && <div className="flex justify-between text-violet-600"><span>Descuento</span><span>− {fmt(calc.descuentoMonto)}</span></div>}
          <div className="flex justify-between text-slate-900 font-bold text-base"><span>Total</span><span>{fmt(calc.total)}</span></div>
        </div>
      </div>
      {descuento?.solo_servicio && calc.descuentoMonto === 0 && items.length > 0 && (
        <p className="text-xs text-amber-600">Este descuento aplica solo a "{descuento.solo_servicio}".</p>
      )}
      <div><label className={labelCls}>Notas</label><input value={form.notas} onChange={e => set('notas', e.target.value)} placeholder="Opcional" className={inputCls} /></div>
      <Aviso msg={msg} />
    </Modal>
  )
}

// ---------- Caja: movimientos del día, flujo, billeteras y cierre (como Aquapp) ----------
const METODOS_GASTO = [
  { value: 'efectivo', label: 'Efectivo' },
  { value: 'tarjeta', label: 'Tarjeta' },
  { value: 'transferencia', label: 'Transferencia' },
]

function ModalMovimiento({ onGuardado, onCerrar }) {
  const [categorias, setCategorias] = useState([])
  const [f, setF] = useState({ categoria_id: '', monto: '', metodo_pago: 'efectivo', proveedor: '', notas: '' })
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState(null)
  useEffect(() => { supabase.from('categorias_gasto').select('id, nombre').order('nombre').then(({ data }) => setCategorias(data ?? [])) }, [])

  async function guardar() {
    if (!f.categoria_id || !Number(f.monto)) return setError('Elige la categoría y escribe el monto.')
    setSaving(true)
    const { error: e } = await supabase.from('gastos').insert({
      local_id: LOCAL_FONTOVA, categoria_id: Number(f.categoria_id), monto: Number(f.monto), proveedor: f.proveedor || null,
      fecha: hoyLocal(), notas: f.notas || null, metodo_carga: 'encargado', metodo_pago: f.metodo_pago, es_cuotas: false, num_cuotas: null,
    })
    setSaving(false)
    if (e) return setError('No se pudo guardar. Revisa la conexión.')
    onGuardado('Salida de dinero registrada.')
  }

  return (
    <Modal titulo="Nuevo movimiento" subtitulo={<p className="text-xs text-slate-500 mt-0.5">Salida de dinero (gasto del local)</p>} onCerrar={onCerrar}
      footer={<>
        <button onClick={onCerrar} className={`${btnSecundario} px-5 py-2.5`}>Cerrar</button>
        <button onClick={guardar} disabled={saving} className={`${btnPrimario} px-5 py-2.5`}>{saving ? 'Guardando...' : 'Guardar'}</button>
      </>}>
      <div>
        <label className={labelCls}>Categoría *</label>
        <select value={f.categoria_id} onChange={e => setF(x => ({ ...x, categoria_id: e.target.value }))} className={inputCls}>
          <option value="">Seleccionar...</option>
          {categorias.map(c => <option key={c.id} value={c.id}>{c.nombre}</option>)}
        </select>
      </div>
      <div><label className={labelCls}>Monto *</label><input type="number" inputMode="numeric" value={f.monto} onChange={e => setF(x => ({ ...x, monto: e.target.value }))} className={inputCls} /></div>
      <div>
        <label className={labelCls}>¿De dónde salió el dinero?</label>
        <div className="grid grid-cols-3 gap-2">
          {METODOS_GASTO.map(m => <button key={m.value} type="button" onClick={() => setF(x => ({ ...x, metodo_pago: m.value }))} className={chip(f.metodo_pago === m.value)}>{m.label}</button>)}
        </div>
      </div>
      <div><label className={labelCls}>Detalle / proveedor</label><input value={f.proveedor} onChange={e => setF(x => ({ ...x, proveedor: e.target.value }))} placeholder="ej: químicos, bencina, ferretería..." className={inputCls} /></div>
      <div><label className={labelCls}>Notas</label><input value={f.notas} onChange={e => setF(x => ({ ...x, notas: e.target.value }))} placeholder="Opcional" className={inputCls} /></div>
      {error && <p className="text-sm text-rose-600">{error}</p>}
    </Modal>
  )
}

// ---------- Propinas acumuladas (para que el equipo sepa cuánto les corresponde sin abrir cada servicio) ----------
function PropinasAcumuladas({ refrescar }) {
  const hoy = hoyLocal()
  const [periodo, setPeriodo] = useState('semana')
  const [desdeC, setDesdeC] = useState(hoy)
  const [hastaC, setHastaC] = useState(hoy)
  const [filas, setFilas] = useState(null)

  const [desde, hasta] = useMemo(() => {
    if (periodo === 'hoy') return [hoy, hoy]
    if (periodo === 'semana') return [lunesDe(hoy), moverDiaStr(lunesDe(hoy), 6)]
    if (periodo === 'mes') return [`${hoy.slice(0, 7)}-01`, finMes(hoy.slice(0, 7))]
    if (periodo === 'anterior') { const ym = ymAnterior(); return [`${ym}-01`, finMes(ym)] }
    return desdeC <= hastaC ? [desdeC, hastaC] : [hastaC, desdeC]
  }, [periodo, desdeC, hastaC, hoy])

  useEffect(() => {
    let vivo = true
    setFilas(null)
    supabase.from('caja_propinas').select('monto, medio, fecha').eq('local_id', LOCAL_FONTOVA).gte('fecha', desde).lte('fecha', hasta).order('fecha')
      .then(({ data }) => vivo && setFilas(data ?? []))
    return () => { vivo = false }
  }, [desde, hasta, refrescar])

  const total = (filas ?? []).reduce((a, f) => a + Number(f.monto), 0)
  const porMedio = Object.fromEntries(MEDIOS.map(m => [m.key, (filas ?? []).filter(f => f.medio === m.key).reduce((a, f) => a + Number(f.monto), 0)]))
  const porDia = Object.entries((filas ?? []).reduce((acc, f) => { acc[f.fecha] = (acc[f.fecha] || 0) + Number(f.monto); return acc }, {})).sort((a, b) => b[0].localeCompare(a[0]))
  const TABS = [['hoy', 'Hoy'], ['semana', 'Esta semana'], ['mes', 'Este mes'], ['anterior', 'Mes anterior'], ['rango', 'Rango']]

  return (
    <div className={`${glass} rounded-3xl p-5 space-y-3 text-sm`}>
      <p className="font-semibold text-slate-900 flex items-center gap-2"><Gift size={16} className="text-violet-500" /> Propinas acumuladas</p>
      <div className="flex flex-wrap gap-1.5">
        {TABS.map(([k, l]) => <button key={k} onClick={() => setPeriodo(k)} className={`${chip(periodo === k)} !px-2.5 !py-1.5 !text-xs`}>{l}</button>)}
      </div>
      {periodo === 'rango' && (
        <div className="grid grid-cols-2 gap-2">
          <div><label className={labelCls}>Desde</label><input type="date" value={desdeC} onChange={e => e.target.value && setDesdeC(e.target.value)} className={inputCls} /></div>
          <div><label className={labelCls}>Hasta</label><input type="date" value={hastaC} onChange={e => e.target.value && setHastaC(e.target.value)} className={inputCls} /></div>
        </div>
      )}
      <p className="text-xs text-slate-400">{desde === hasta ? ddmm(desde) : `${ddmm(desde)} al ${ddmm(hasta)}`}</p>
      {!filas ? <p className="text-xs text-slate-500">Cargando...</p> : (
        <>
          <p className="text-3xl font-bold text-violet-600">{fmt(total)}</p>
          <p className="text-xs text-slate-400">{filas.length} {filas.length === 1 ? 'propina' : 'propinas'} · total para repartir</p>
          {MEDIOS.filter(m => porMedio[m.key] > 0).map(m => (
            <div key={m.key} className="flex justify-between text-slate-600"><span>{m.label}</span><span className="font-semibold text-slate-800">{fmt(porMedio[m.key])}</span></div>
          ))}
          {porDia.length > 1 && (
            <div className="pt-2 border-t border-slate-200/70 space-y-0.5">
              {porDia.map(([f, v]) => <div key={f} className="flex justify-between text-xs text-slate-500"><span>{ddmm(f)}</span><span>{fmt(v)}</span></div>)}
            </div>
          )}
        </>
      )}
    </div>
  )
}

function VistaCaja({ trabajos, anteriores, pagos, gastos, propinas, onNuevoMovimiento }) {
  const gastosEfectivo = gastos.filter(g => g.metodo_pago === 'efectivo').reduce((a, g) => a + Number(g.monto), 0)
  const totalGastos = gastos.reduce((a, g) => a + Number(g.monto), 0)
  const r = resumenDia(trabajos, pagos, gastosEfectivo, propinas)
  // Los cobros de hoy pueden ser de trabajos de días anteriores
  const porId = Object.fromEntries([...anteriores, ...trabajos].map(t => [t.id, t]))
  const movimientos = [
    ...propinas.map(pr => ({ tipo: 'propina', ts: pr.created_at, monto: Number(pr.monto), pr, t: porId[pr.trabajo_id] })),
    ...pagos.map(p => ({ tipo: 'ingreso', ts: p.created_at, monto: Number(p.monto) + Number(p.recargo || 0), p, t: porId[p.trabajo_id] })),
    ...gastos.map(g => ({ tipo: 'salida', ts: g.created_at, monto: Number(g.monto), g })),
  ].sort((a, b) => (b.ts || '').localeCompare(a.ts || ''))

  // Cierre
  const [cierre, setCierre] = useState(null)
  const [contado, setContado] = useState('')
  const [notas, setNotas] = useState('')
  const [saving, setSaving] = useState(false)
  const [msg, setMsg] = useState(null)
  const hoy = hoyLocal()
  useEffect(() => {
    supabase.from('caja_cierres').select('*').eq('local_id', LOCAL_FONTOVA).eq('fecha', hoy).maybeSingle()
      .then(({ data }) => { if (data) { setCierre(data); setContado(data.efectivo_contado ?? ''); setNotas(data.notas ?? '') } })
  }, [hoy])
  const diferencia = contado === '' ? null : Number(contado) - r.efectivoEsperado

  async function guardarCierre() {
    if (contado === '') return setMsg({ ok: false, text: 'Ingresa el efectivo contado.' })
    setSaving(true)
    const { data, error } = await supabase.from('caja_cierres').upsert({
      local_id: LOCAL_FONTOVA, fecha: hoy, resumen: r, efectivo_contado: Number(contado), notas: notas.trim() || null,
    }, { onConflict: 'local_id,fecha' }).select('*').single()
    setSaving(false)
    if (error) return setMsg({ ok: false, text: 'No se pudo guardar el cierre. Revisa la conexión.' })
    setCierre(data); setMsg({ ok: true, text: 'Cierre de caja guardado.' })
  }

  return (
    <div className="grid lg:grid-cols-[1fr_320px] gap-4 items-start">
      <section className={`${glass} rounded-3xl p-4 md:p-6`}>
        <div className="flex items-start justify-between gap-3 mb-5">
          <div>
            <h1 className="text-2xl md:text-3xl font-bold tracking-tight text-slate-900">Caja</h1>
            <p className="text-xs text-slate-400 mt-0.5">Movimientos de hoy ({movimientos.length})</p>
          </div>
          <button onClick={onNuevoMovimiento} className={`${btnPrimario} hidden md:inline-flex px-5 py-2.5`}><Plus size={18} /> Nuevo movimiento</button>
        </div>
        <div className="inline-flex items-center gap-2 rounded-xl bg-white/70 border border-slate-200/80 px-3 py-2 mb-4 text-sky-600 font-medium">
          <CalendarDays size={16} /> {fechaLarga()}
        </div>
        <div className="hidden md:grid grid-cols-[1fr_0.7fr_1fr_2fr] gap-3 px-4 pb-2 text-[11px] font-semibold tracking-wide text-slate-400">
          <span>CATEGORÍA</span><span>MONTO</span><span>DETALLE</span><span>INFO</span>
        </div>
        <div className="space-y-2">
          {movimientos.length === 0 && <div className="rounded-2xl bg-white/60 p-10 text-center text-sm text-slate-500">Sin movimientos todavía.</div>}
          {movimientos.map((m, i) => (
            <div key={i} className="rounded-2xl bg-white/70 border border-white/80 px-4 py-3 grid grid-cols-[1fr_auto] md:grid-cols-[1fr_0.7fr_1fr_2fr] gap-x-3 gap-y-1 items-center text-sm">
              <span className="font-medium text-slate-800 flex items-center gap-2">
                {m.tipo === 'salida' ? <ArrowUpRight size={15} className="text-rose-500" /> : m.tipo === 'propina' ? <Gift size={15} className="text-violet-500" /> : <ArrowDownLeft size={15} className="text-emerald-500" />}
                {m.tipo === 'ingreso' ? 'Cobro por trabajos' : m.tipo === 'propina' ? 'Propina (equipo)' : (m.g.categorias_gasto?.nombre || 'Gasto')}
              </span>
              <span className={`font-bold text-right md:text-left ${m.tipo === 'ingreso' ? 'text-emerald-600' : m.tipo === 'propina' ? 'text-violet-600' : 'text-rose-600'}`}>{m.tipo === 'salida' ? '− ' : ''}{fmt(m.monto)}</span>
              <span className="text-slate-700 truncate">{m.tipo === 'salida' ? (m.g.proveedor || '—') : (m.t?.cliente || 'Sin nombre')}</span>
              <span className="text-xs text-slate-500 col-span-2 md:col-span-1">
                {m.tipo === 'propina'
                  ? <>Propina {m.t ? `del trabajo de ${m.t.cliente || 'sin nombre'} (patente ${m.t.patente})` : 'suelta'} · {nombreMedio(m.pr.medio)}. No es ingreso del negocio.</>
                  : m.tipo === 'ingreso'
                  ? <>Vinculado al trabajo de {m.t?.cliente || 'sin nombre'} ({m.t?.marca || 'sin marca'}, patente {m.t?.patente}). Servicios: {(m.t?.items || []).map(x => x.nombre).join(', ')}. Billetera: {nombreMedio(m.p.medio)}{Number(m.p.recargo) > 0 ? ` (incluye recargo ${fmt(m.p.recargo)})` : ''}.</>
                  : <>Salida de dinero · {METODOS_GASTO.find(x => x.value === m.g.metodo_pago)?.label || 'sin medio'}{m.g.notas ? ` · ${m.g.notas}` : ''}</>}
              </span>
            </div>
          ))}
        </div>
      </section>

      <div className="space-y-4">
        <div className={`${glass} rounded-3xl p-5 space-y-2 text-sm`}>
          <p className="font-semibold text-slate-900 flex items-center gap-2"><Gift size={16} className="text-violet-500" /> Propinas del día</p>
          <p className="text-3xl font-bold text-violet-600">{fmt(r.propinas)}</p>
          <p className="text-xs text-slate-400">{propinas.length === 0 ? 'Aún no hay propinas hoy' : `${propinas.length} ${propinas.length === 1 ? 'propina' : 'propinas'} · para repartir al equipo`}</p>
          {MEDIOS.filter(m => r.propinasPorMedio[m.key] > 0).map(m => (
            <div key={m.key} className="flex justify-between text-slate-600"><span>{m.label}</span><span className="font-semibold text-slate-800">{fmt(r.propinasPorMedio[m.key])}</span></div>
          ))}
        </div>
        <PropinasAcumuladas refrescar={propinas.length} />
        <div className={`${glass} rounded-3xl p-5 space-y-2 text-sm`}>
          <p className="font-semibold text-slate-900">Flujo de dinero</p>
          <div className="flex justify-between text-slate-600"><span>Ingresos de dinero</span><span className="text-emerald-600 font-semibold">{fmt(r.cobrado)}</span></div>
          <div className="flex justify-between text-slate-600"><span>Salidas de dinero</span><span className="text-rose-600 font-semibold">− {fmt(totalGastos)}</span></div>
          <div className="flex justify-between text-slate-900 font-bold pt-1 border-t border-slate-200/70"><span>Flujo de dinero</span><span>{fmt(r.cobrado - totalGastos)}</span></div>
        </div>
        <div className={`${glass} rounded-3xl p-5 space-y-2 text-sm`}>
          <p className="font-semibold text-slate-900">Balances por billetera</p>
          {MEDIOS.map(m => {
            const Icon = ICONO_MEDIO[m.key]
            const salida = m.key === 'efectivo' ? gastosEfectivo : 0
            return <div key={m.key} className="flex justify-between text-slate-600"><span className="flex items-center gap-2"><Icon size={14} /> {m.label}</span><span className="font-semibold text-slate-800">{fmt(r.porMedio[m.key] + r.propinasPorMedio[m.key] - salida)}</span></div>
          })}
          {r.propinas > 0 && <p className="text-[11px] text-slate-400">Incluye {fmt(r.propinas)} de propinas del equipo.</p>}
        </div>
        <div className={`${glass} rounded-3xl p-5 space-y-3`}>
          <p className="font-semibold text-slate-900 flex items-center gap-2"><Calculator size={16} /> Cierre de caja</p>
          <div className="text-sm flex justify-between text-slate-600"><span>Efectivo que debería haber</span><span className="font-bold text-slate-900">{fmt(r.efectivoEsperado)}</span></div>
          {r.propinas > 0 && (
            <div className="text-xs text-slate-500 space-y-0.5 rounded-xl bg-white/60 px-3 py-2">
              <p className="font-semibold text-slate-600">Propinas del equipo: {fmt(r.propinas)}</p>
              {MEDIOS.filter(m => r.propinasPorMedio[m.key] > 0).map(m => <p key={m.key}>{m.label}: {fmt(r.propinasPorMedio[m.key])}{m.key === 'efectivo' ? ' (está dentro del efectivo de arriba)' : ''}</p>)}
            </div>
          )}
          <div>
            <label className={labelCls}>Efectivo contado *</label>
            <input type="number" inputMode="numeric" value={contado} onChange={e => setContado(e.target.value)} className={inputCls} />
            <p className="text-[11px] text-slate-400 mt-1">Sin contar el sencillo con que se abrió la caja.</p>
          </div>
          {diferencia !== null && (
            <p className={`text-sm font-semibold ${diferencia === 0 ? 'text-emerald-600' : 'text-amber-600'}`}>
              {diferencia === 0 ? 'La caja cuadra.' : diferencia > 0 ? `Sobran ${fmt(diferencia)}` : `Faltan ${fmt(-diferencia)}`}
            </p>
          )}
          <input value={notas} onChange={e => setNotas(e.target.value)} placeholder="Notas (opcional)" className={inputCls} />
          <button onClick={guardarCierre} disabled={saving} className={`${btnPrimario} w-full py-2.5`}>{saving ? 'Guardando...' : cierre ? 'Actualizar cierre' : 'Guardar cierre del día'}</button>
          {cierre && <p className="text-[11px] text-slate-400">Cierre guardado a las {new Date(cierre.created_at).toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit', hour12: false })}</p>}
          <Aviso msg={msg} />
        </div>
      </div>
    </div>
  )
}

// ---------- Página ----------
const NAV = [
  { key: 'trabajos', label: 'Trabajos', icon: ClipboardCheck },
  { key: 'caja', label: 'Caja', icon: ArrowUpDown },
  { key: 'ventas', label: 'Ventas', icon: TrendingUp },
  { key: 'inventario', label: 'Inventario', icon: Package },
]

function Caja() {
  const [vista, setVista] = useState('trabajos')
  const [servicios, setServicios] = useState([])
  const [descuentos, setDescuentos] = useState([])
  const [trabajos, setTrabajos] = useState([])
  const [pagos, setPagos] = useState([])
  const [gastos, setGastos] = useState([])
  const [propinas, setPropinas] = useState([])
  const [anteriores, setAnteriores] = useState([])
  const [pagosAnteriores, setPagosAnteriores] = useState([])
  const [idsPendientes, setIdsPendientes] = useState(() => new Set())
  const [pagosOtroDia, setPagosOtroDia] = useState([])   // pagos de trabajos de hoy registrados con fecha de otro día
  const [loading, setLoading] = useState(true)
  const [busqueda, setBusqueda] = useState('')
  const [modal, setModal] = useState(null)   // { tipo: 'nuevo' | 'acciones' | 'cobro' | 'movimiento', trabajo }
  const [msg, setMsg] = useState(null)

  const cargarDia = useCallback(async () => {
    const hoy = hoyLocal()
    const desde = moverDiaStr(hoy, -60)
    const [t, p, g, pr, prev] = await Promise.all([
      supabase.from('caja_trabajos').select('*').eq('local_id', LOCAL_FONTOVA).eq('fecha', hoy),
      supabase.from('caja_pagos').select('*').eq('local_id', LOCAL_FONTOVA).eq('fecha', hoy),
      supabase.from('gastos').select('id, monto, proveedor, notas, metodo_pago, created_at, categorias_gasto(nombre)').eq('local_id', LOCAL_FONTOVA).eq('fecha', hoy),
      supabase.from('caja_propinas').select('*').eq('local_id', LOCAL_FONTOVA).eq('fecha', hoy),
      // Trabajos de días anteriores (con sus pagos) para ver cuáles quedan por terminar o por cobrar
      traerTodo(() => supabase.from('caja_trabajos').select('id, estado, total, caja_pagos(*)').eq('local_id', LOCAL_FONTOVA)
        .eq('anulado', false).lt('fecha', hoy).or(`estado.eq.ingresado,fecha.gte.${desde}`).order('id')).catch(() => null),
    ])
    if (prev) {
      // Pendiente = sin finalizar, o con saldo aunque el auto ya se haya entregado
      const pend = new Set(prev.filter(x => x.estado === 'ingresado' || Number(x.total) - cobradoDe(x, x.caja_pagos || []) > 0.5).map(x => x.id))
      // También se necesitan los trabajos antiguos que se cobraron hoy (para mostrarlos en la caja)
      const ids = [...new Set([...pend, ...(p.data ?? []).map(x => x.trabajo_id).filter(id => prev.some(x => x.id === id))])]
      const completos = ids.length ? await supabase.from('caja_trabajos').select('*').in('id', ids) : { data: [] }
      if (completos.data) {
        setPagosAnteriores(prev.flatMap(x => x.caja_pagos || []))
        setAnteriores(completos.data)
        setIdsPendientes(pend)
      }
    }
    if (t.error || p.error) setMsg({ ok: false, text: 'No se pudieron cargar los datos. Revisa la conexión.' })
    const idsHoy = (t.data ?? []).map(x => x.id)
    if (idsHoy.length) supabase.from('caja_pagos').select('*').in('trabajo_id', idsHoy).neq('fecha', hoy).then(({ data: po }) => setPagosOtroDia(po ?? []))
    else setPagosOtroDia([])
    setTrabajos(t.data ?? [])
    setPagos(p.data ?? [])
    setGastos(g.data ?? [])
    setPropinas(pr.data ?? [])   // si la tabla aún no existe, simplemente no hay propinas
  }, [])

  const recargarServicios = useCallback(async () => {
    const { data } = await supabase.from('caja_servicios').select('*').eq('activo', true).order('orden').order('nombre')
    if (data) setServicios(data)
  }, [])

  useEffect(() => {
    (async () => {
      const [s, d] = await Promise.all([
        supabase.from('caja_servicios').select('*').eq('activo', true).order('orden').order('nombre'),
        supabase.from('caja_descuentos').select('*').eq('activo', true).order('id'),
      ])
      setServicios(s.data ?? [])
      setDescuentos(d.data ?? [])
      await cargarDia()
      setLoading(false)
    })()
  }, [cargarDia])

  // Refresca cada minuto por si hay otro dispositivo registrando (computador y celular a la vez)
  useEffect(() => { const id = setInterval(cargarDia, 60000); return () => clearInterval(id) }, [cargarDia])

  // Cambio inmediato en pantalla (antes de que la base responda)
  function aplicarLocal(id, campos) {
    const mapa = (lista) => lista.map(t => t.id === id ? { ...t, ...campos } : t)
    setTrabajos(mapa); setAnteriores(mapa)
    setModal(m => m?.trabajo?.id === id ? { ...m, trabajo: { ...m.trabajo, ...campos } } : m)
  }
  function aviso(text, ok = true) { setMsg({ ok, text }); setTimeout(() => setMsg(null), 5000) }
  const trabajoActual = modal?.trabajo ? [...trabajos, ...anteriores].find(t => t.id === modal.trabajo.id) || modal.trabajo : null
  const pagosTrabajosHoy = useMemo(() => [...pagos, ...pagosOtroDia], [pagos, pagosOtroDia])
  // Sin repetidos: un cobro de hoy a un trabajo anterior viene en las dos listas
  const todosPagos = useMemo(() => [...new Map([...pagosAnteriores, ...pagosTrabajosHoy].map(p => [p.id, p])).values()], [pagosTrabajosHoy, pagosAnteriores])
  const pendienteActual = trabajoActual ? Math.max(0, Number(trabajoActual.total) - cobradoDe(trabajoActual, todosPagos)) : 0
  const pendientesAnteriores = useMemo(() => anteriores.filter(t => idsPendientes.has(t.id)), [anteriores, idsPendientes])
  const pendientesHoy = useMemo(() => resumenDia(trabajos, pagosTrabajosHoy).conDeuda + pendientesAnteriores.length, [trabajos, pagosTrabajosHoy, pendientesAnteriores])

  return (
    <div className="min-h-screen relative text-slate-900" style={{ fontFamily: '-apple-system, BlinkMacSystemFont, "SF Pro Text", "Segoe UI", Inter, Roboto, sans-serif' }}>
      <Fondo />
      <div className="flex gap-4 p-3 md:p-4 max-w-[1440px] mx-auto">
        {/* Menú lateral (computador) */}
        <aside className="hidden md:flex w-60 shrink-0 flex-col gap-3 sticky top-4 h-[calc(100vh-2rem)]">
          <div className={`${glass} rounded-2xl p-3 flex items-center gap-3`}>
            <div className="w-10 h-10 rounded-xl bg-gradient-to-b from-[#3d9bff] to-[#0a6cff] flex items-center justify-center shadow-md shadow-blue-500/30 shrink-0"><Droplets size={20} className="text-white" /></div>
            <div className="min-w-0">
              <p className="font-bold text-sm truncate">Alpha Cleaners</p>
              <p className="text-[11px] text-slate-500 truncate flex items-center gap-1"><MapPin size={11} /> {LOCAL_DIRECCION}</p>
            </div>
          </div>
          <nav className={`${glass} rounded-2xl p-2 space-y-0.5`}>
            {NAV.map(({ key, label, icon: Icon }) => (
              <button key={key} onClick={() => setVista(key)}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-[15px] transition ${vista === key ? 'bg-white/90 shadow-sm font-semibold text-slate-900' : 'text-slate-600 hover:bg-white/60'}`}>
                <Icon size={18} /> {label}
                {key === 'trabajos' && pendientesHoy > 0 && <span className="ml-auto text-[11px] px-1.5 rounded-full bg-amber-100 text-amber-700">{pendientesHoy}</span>}
              </button>
            ))}
          </nav>
          <p className="mt-auto text-[11px] text-slate-400 px-2">Caja {LOCAL_NOMBRE} · día de hoy y pendientes</p>
        </aside>

        <main className="flex-1 min-w-0 space-y-4 pb-28 md:pb-4">
          {/* Barra superior */}
          <div className="flex items-center gap-3">
            <div className="md:hidden w-10 h-10 rounded-xl bg-gradient-to-b from-[#3d9bff] to-[#0a6cff] flex items-center justify-center shadow-md shadow-blue-500/30 shrink-0"><Droplets size={20} className="text-white" /></div>
            <div className={`${glass} rounded-2xl flex-1 flex items-center gap-2 px-3`}>
              <Search size={18} className="text-slate-400" />
              <input value={busqueda} onChange={e => { setBusqueda(e.target.value); if (vista !== 'ventas' && vista !== 'inventario') setVista('trabajos') }} placeholder="Buscar cliente, patente, vehículo..."
                className="flex-1 min-w-0 bg-transparent py-3 text-[15px] placeholder:text-slate-400 focus:outline-none" />
              {busqueda && <button onClick={() => setBusqueda('')} className="text-slate-400"><X size={16} /></button>}
            </div>
            <button onClick={cargarDia} className={`${glass} rounded-2xl p-3 text-slate-500 hover:text-slate-800`} aria-label="Actualizar"><RefreshCw size={18} /></button>
          </div>

          <Aviso msg={msg} />
          {loading ? <div className={`${glass} rounded-3xl p-10 text-center text-slate-500`}>Cargando...</div> : (
            vista === 'ventas' ? <VistaVentas busqueda={busqueda} />
            : vista === 'inventario' ? <VistaInventario servicios={servicios} busqueda={busqueda} onProductosCambiados={recargarServicios} />
            : vista === 'trabajos'
              ? <VistaTrabajos trabajos={trabajos} pagos={pagosTrabajosHoy} anteriores={pendientesAnteriores} pagosAnteriores={todosPagos} busqueda={busqueda} onNuevo={() => setModal({ tipo: 'nuevo' })} onAbrir={(t) => setModal({ tipo: 'acciones', trabajo: t })} onHistorial={() => setVista('ventas')} />
              : <VistaCaja trabajos={trabajos} anteriores={anteriores} pagos={pagos} gastos={gastos} propinas={propinas} onNuevoMovimiento={() => setModal({ tipo: 'movimiento' })} />
          )}
        </main>
      </div>

      {/* Barra inferior (celular) */}
      <div className="md:hidden fixed bottom-0 inset-x-0 z-40 p-3">
        <div className={`${glassFuerte} rounded-3xl flex items-center gap-2 p-2`}>
          {NAV.map(({ key, label, icon: Icon }) => (
            <button key={key} onClick={() => setVista(key)}
              className={`flex-1 flex flex-col items-center gap-0.5 py-1.5 rounded-2xl text-[11px] font-medium ${vista === key ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500'}`}>
              <Icon size={20} /> {label}
            </button>
          ))}
          <button onClick={() => vista === 'caja' ? setModal({ tipo: 'movimiento' }) : setModal({ tipo: 'nuevo' })} className={`${btnPrimario} px-4 py-3 text-sm ${vista === 'ventas' || vista === 'inventario' ? 'hidden' : ''}`}>
            <Plus size={18} /> {vista === 'caja' ? 'Movimiento' : 'Nuevo trabajo'}
          </button>
        </div>
      </div>

      {modal?.tipo === 'nuevo' && (
        <ModalNuevoTrabajo servicios={servicios} descuentos={descuentos} onCerrar={() => setModal(null)}
          onGuardado={async (text, pasado) => {
            aviso(text)
            // Trabajo de un día anterior: se abre el cobro de inmediato, con esa fecha
            setModal(pasado && Number(pasado.total) > 0 ? { tipo: 'cobro', trabajo: pasado, diaPago: pasado.fecha } : null)
            cargarDia()
          }} />
      )}
      {modal?.tipo === 'acciones' && trabajoActual && (
        <ModalAcciones trabajo={trabajoActual} pagos={todosPagos} propinas={propinas} servicios={servicios} descuentos={descuentos} onCambio={cargarDia} onLocal={aplicarLocal} onCerrar={() => setModal(null)}
          onCobrar={() => setModal({ tipo: 'cobro', trabajo: trabajoActual })} />
      )}
      {modal?.tipo === 'cobro' && trabajoActual && (
        <ModalCobro trabajo={trabajoActual} pendiente={pendienteActual} fechaInicial={modal.diaPago} onCerrar={() => setModal(null)}
          onListo={() => { setModal(null); aviso('Cobro registrado.'); cargarDia() }} />
      )}
      {modal?.tipo === 'movimiento' && (
        <ModalMovimiento onCerrar={() => setModal(null)} onGuardado={(text) => { setModal(null); aviso(text); cargarDia() }} />
      )}
    </div>
  )
}

export default function CajaLocal({ token }) {
  if (token !== CAJA_TOKEN) {
    return (
      <div className="min-h-screen bg-slate-50 text-slate-600 flex items-center justify-center p-6 text-center">
        <p className="text-sm">Enlace no válido. Pide un enlace nuevo.</p>
      </div>
    )
  }
  return <PinGate><Caja /></PinGate>
}
