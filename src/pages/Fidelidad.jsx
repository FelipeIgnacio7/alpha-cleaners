import { useEffect, useState } from 'react'
import { Cake, Gift, Stamp, UserPlus, X } from 'lucide-react'
import { buscarPatente, normalizePatente } from '../lib/caja'
import { PREMIOS, SELLOS_META, celular, sellosDe, cumpleDe, cumpleUsado, premiosAmigo, enSemanaDeCumple } from '../lib/fidelidad'

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']
const selectCls = 'bg-white/70 border border-slate-200/80 text-slate-900 rounded-xl px-2 py-2 text-base'

export function Puntos({ saldo }) {
  return (
    <span className="inline-flex gap-1 align-middle">
      {Array.from({ length: SELLOS_META }, (_, i) => (
        <span key={i} className={`w-3.5 h-3.5 rounded-full border ${i < saldo ? 'bg-sky-600 border-sky-600' : 'bg-white border-slate-300'}`} />
      ))}
    </span>
  )
}

// Lo que se sabe de los beneficios del cliente que se está ingresando
export function useFidelidad(patente, telefono, fecha) {
  const [datos, setDatos] = useState({ sellos: null, amigos: [], cumpleGuardado: null, usado: false })
  const [anotado, setAnotado] = useState(null)   // lo que el cajero eligió a mano
  const norm = normalizePatente(patente)
  const tel = celular(telefono)

  useEffect(() => {
    let vivo = true
    setDatos({ sellos: null, amigos: [], cumpleGuardado: null, usado: false })
    if (norm.length < 5 && !tel) return
    const id = setTimeout(async () => {
      try {
        const [sellos, amigos, guardado, usado] = await Promise.all([
          sellosDe(norm), premiosAmigo(tel, norm), cumpleDe(tel), cumpleUsado(tel, norm, fecha),
        ])
        if (!vivo) return
        setDatos({ sellos, amigos, cumpleGuardado: guardado, usado })
      } catch { /* sin conexión: no se ofrecen beneficios */ }
    }, 400)
    return () => { vivo = false; clearTimeout(id) }
  }, [norm, tel, fecha])

  useEffect(() => { setAnotado(null) }, [norm])
  const guardado = datos.cumpleGuardado
  const cumple = anotado ?? (guardado ? { dia: String(guardado.dia), mes: String(guardado.mes) } : { dia: '', mes: '' })
  const setCumple = (cambio) => setAnotado(cambio(cumple))

  const esCumple = Boolean(cumple.dia && cumple.mes && enSemanaDeCumple(Number(cumple.dia), Number(cumple.mes), fecha))
  return { ...datos, cumple, setCumple, esCumple }
}

export function PanelFidelidad({ fid, socio, premio, onUsar, items }) {
  const { sellos, amigos, cumple, setCumple, esCumple, usado } = fid
  const boton = (clave, texto) => {
    const p = PREMIOS[clave]
    const puesto = premio === clave
    return (
      <div>
        <button type="button" onClick={() => onUsar(puesto ? null : clave)}
          className={`px-3 py-2 rounded-xl text-sm font-semibold border ${puesto ? 'bg-emerald-600 border-emerald-600 text-white' : 'bg-white border-emerald-300 text-emerald-700'}`}>
          {puesto ? '✓ Premio aplicado (tocar para quitar)' : texto}
        </button>
        {puesto && !items.some(p.aplica) && <p className="text-xs text-amber-700 mt-1">Agrega {p.sirve} para que se descuente.</p>}
      </div>
    )
  }
  return (
    <div className="rounded-2xl bg-white/60 border border-slate-200/70 p-3 space-y-2">
      {!socio && sellos && (
        <div className="space-y-1.5">
          <p className="text-sm text-slate-800 flex items-center gap-2 flex-wrap">
            <Stamp size={15} className="text-sky-600" /> Sellos <Puntos saldo={sellos.saldo} />
            <span className="text-slate-500">{sellos.gratis ? '¡Le toca un lavado exterior gratis!' : `lleva ${sellos.saldo} de ${SELLOS_META}`}</span>
          </p>
          {sellos.gratis && boton('sellos', 'Usar lavado exterior gratis')}
        </div>
      )}
      {amigos.length > 0 && (
        <div className="space-y-1.5">
          <p className="text-sm text-slate-800 flex items-center gap-2"><Gift size={15} className="text-violet-600" /> Trajo un amigo: tiene 50% en un lavado{amigos.length > 1 ? ` (${amigos.length} disponibles)` : ''}.</p>
          {boton('amigo', 'Usar 50% por traer un amigo')}
        </div>
      )}
      <div className="flex items-center gap-2 flex-wrap text-sm text-slate-700">
        <Cake size={15} className="text-rose-500" /> Cumpleaños
        <select aria-label="Día de cumpleaños" value={cumple.dia} onChange={e => setCumple(c => ({ ...c, dia: e.target.value }))} className={selectCls}>
          <option value="">día</option>
          {Array.from({ length: 31 }, (_, i) => <option key={i} value={i + 1}>{i + 1}</option>)}
        </select>
        <select aria-label="Mes de cumpleaños" value={cumple.mes} onChange={e => setCumple(c => ({ ...c, mes: e.target.value }))} className={selectCls}>
          <option value="">mes</option>
          {MESES.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
        </select>
      </div>
      {esCumple && (usado
        ? <p className="text-xs text-slate-500">Está de cumpleaños, pero ya usó su 50% este año.</p>
        : <div className="space-y-1.5">
            <p className="text-sm text-rose-600 font-medium">¡Semana de cumpleaños! Pídele el carnet.</p>
            {boton('cumple', 'Usar 50% en Lavado full')}
          </div>)}
    </div>
  )
}

// Solo para patentes nuevas: quién lo recomendó (gana 50% en su próximo lavado)
export function CampoReferido({ referidor, onElegir, Sugerencias, patenteNueva, inputCls }) {
  const [texto, setTexto] = useState('')
  const [porPatente, setPorPatente] = useState(null)
  const norm = normalizePatente(texto)
  const pareceP = /^([A-Z]{4}\d{2}|[A-Z]{2}\d{4}|[A-Z]{3}\d{2,3})$/.test(norm)

  useEffect(() => {
    let vivo = true
    setPorPatente(null)
    if (!pareceP || norm === normalizePatente(patenteNueva)) return
    buscarPatente(norm).then(r => vivo && r?.encontrado && setPorPatente({ nombre: r.cliente, telefono: r.telefono, patente: norm })).catch(() => {})
    return () => { vivo = false }
  }, [norm, pareceP, patenteNueva])

  if (referidor) {
    return (
      <div className="flex items-center gap-2 text-sm rounded-xl bg-violet-50 border border-violet-200 px-3 py-2 text-violet-800">
        <UserPlus size={15} /> <span className="flex-1">Lo recomendó <b>{referidor.nombre || referidor.patente}</b>. Esa persona gana 50% en su próximo lavado.</span>
        <button type="button" onClick={() => { onElegir(null); setTexto('') }} aria-label="Quitar"><X size={15} /></button>
      </div>
    )
  }
  return (
    <div className="space-y-1.5">
      <label className="block text-xs font-medium text-slate-500">¿Lo recomendó un cliente? (opcional)</label>
      <input value={texto} onChange={e => setTexto(e.target.value)} placeholder="Patente, nombre o teléfono de quien lo recomendó" autoComplete="off" className={inputCls} />
      {porPatente && (
        <button type="button" onClick={() => onElegir(porPatente)} className="w-full text-left rounded-xl bg-white border border-slate-200 px-3 py-2 text-sm">
          <b>{porPatente.nombre || 'Cliente'}</b> · {porPatente.patente}
        </button>
      )}
      {!pareceP && <Sugerencias texto={texto} onElegir={(c, v) => onElegir({ nombre: c.nombre, telefono: c.telefono, patente: v?.patente || c.vehiculos[0]?.patente || '' })} />}
    </div>
  )
}
