// Tarjeta de sellos del cliente: /tarjeta/<token>, o /tarjeta (QR del local) para buscarla con patente y teléfono. Página pública; solo muestra lo que devuelve tarjeta_ver
// (primer nombre, patente y beneficios). Ver supabase/sql/2026-12-29_tarjeta_cliente.sql.
import { useCallback, useEffect, useState } from 'react'
import { Cake, Check, Crown, Droplets, Gift, MapPin, UserPlus } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { SELLOS_META, enSemanaDeCumple } from '../lib/fidelidad'

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']
const caja = 'rounded-3xl bg-white border border-slate-200 p-5 shadow-sm'

function Sellos({ saldo }) {
  const gratis = saldo >= SELLOS_META
  return (
    <div className="grid grid-cols-5 gap-2.5">
      {Array.from({ length: SELLOS_META }, (_, i) => (
        <div key={i} className={`aspect-square rounded-full flex items-center justify-center ${i < saldo ? 'bg-white text-sky-600' : 'border-2 border-dashed border-white/50 text-white/60'}`}>
          {i < saldo ? <Droplets size={24} /> : <span className="font-semibold">{i + 1}</span>}
        </div>
      ))}
      <div className={`aspect-square rounded-full flex items-center justify-center ${gratis ? 'bg-amber-300 text-amber-900' : 'border-2 border-dashed border-amber-200/80 text-amber-200'}`}><Gift size={24} /></div>
    </div>
  )
}

function Cumple({ token, datos, onListo }) {
  const [dia, setDia] = useState('')
  const [mes, setMes] = useState('')
  const [estado, setEstado] = useState(null)   // guardando | error
  const c = datos.cumple
  if (!c && !datos.puede_cumple) return null

  async function guardar() {
    setEstado('guardando')
    const { data, error } = await supabase.rpc('tarjeta_cumple', { p_token: token, p_dia: Number(dia), p_mes: Number(mes) })
    if (error || !data) return setEstado('error')
    onListo()
  }
  const sel = 'flex-1 min-w-0 rounded-xl border border-slate-300 bg-white px-3 py-3 text-base text-slate-900'
  return (
    <section className={caja}>
      <h2 className="font-bold text-slate-900 flex items-center gap-2"><Cake size={18} className="text-rose-500" /> Tu cumpleaños</h2>
      {c ? (
        <p className="text-sm text-slate-600 mt-1.5">
          {enSemanaDeCumple(c.dia, c.mes) && !datos.cumple_usado
            ? <b className="text-rose-600">¡Es tu semana! Tienes 50% en un Lavado full. Muestra tu carnet al llegar.</b>
            : <>El {c.dia} de {MESES[c.mes - 1]}. En esa semana tienes 50% en un Lavado full.</>}
        </p>
      ) : (<>
        <p className="text-sm text-slate-600 mt-1.5">Anótalo y en esa semana tienes 50% en un Lavado full. Se pide el carnet, así que revisa que esté bien: se anota una sola vez.</p>
        <div className="flex gap-2 mt-3">
          <select aria-label="Día" value={dia} onChange={e => setDia(e.target.value)} className={sel}>
            <option value="">Día</option>{Array.from({ length: 31 }, (_, i) => <option key={i} value={i + 1}>{i + 1}</option>)}
          </select>
          <select aria-label="Mes" value={mes} onChange={e => setMes(e.target.value)} className={sel}>
            <option value="">Mes</option>{MESES.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
          </select>
        </div>
        <button type="button" onClick={guardar} disabled={!dia || !mes || estado === 'guardando'} className="w-full mt-2 rounded-xl bg-sky-600 text-white font-semibold py-3 disabled:opacity-40">
          {estado === 'guardando' ? 'Guardando...' : 'Guardar mi cumpleaños'}
        </button>
        {estado === 'error' && <p className="text-sm text-rose-600 mt-2">No se pudo guardar. Revisa la fecha e intenta de nuevo.</p>}
      </>)}
    </section>
  )
}

// ---------- Entrada por el QR del local ----------
const KEY = 'alpha:mi-tarjeta'
const leerToken = () => { try { return localStorage.getItem(KEY) || '' } catch { return '' } }
const guardarToken = (t) => { try { if (t) localStorage.setItem(KEY, t); else localStorage.removeItem(KEY) } catch { /* sin almacenamiento */ } }

function Buscador({ onToken }) {
  const [patente, setPatente] = useState('')
  const [ultimos, setUltimos] = useState('')
  const [buscando, setBuscando] = useState(false)
  const [error, setError] = useState(null)
  useEffect(() => { document.title = 'Alpha Cleaners' }, [])

  async function buscar(e) {
    e.preventDefault()
    setBuscando(true); setError(null)
    const { data, error: falla } = await supabase.rpc('tarjeta_buscar', { p_patente: patente, p_ultimos: ultimos })
    setBuscando(false)
    if (falla) return setError('No se pudo buscar. Revisa tu conexión e intenta de nuevo.')
    if (data?.estado === 'ok' && data.token) return onToken(data.token)
    setError(data?.estado === 'espera'
      ? 'Van muchos intentos con esta patente. Espera 15 minutos o pregunta en el local.'
      : 'No encontramos esa patente con ese teléfono. Revisa los datos o pide en el local que anoten tu teléfono.')
  }
  const campo = 'w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-lg text-slate-900 font-mono tracking-wider'
  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <form onSubmit={buscar} className="max-w-md mx-auto p-4 space-y-4">
        <div className="rounded-3xl bg-sky-700 text-white p-5 shadow-lg shadow-sky-900/20">
          <p className="font-bold text-lg">Alpha Cleaners</p>
          <p className="text-xl font-bold leading-snug mt-3">Mira cuántos sellos llevas</p>
          <p className="text-sky-100 text-sm mt-1">Con {SELLOS_META} lavados, el siguiente lavado exterior es gratis.</p>
        </div>
        <div className={`${caja} space-y-4`}>
          <div>
            <label htmlFor="patente" className="block text-sm font-medium text-slate-700 mb-1">Patente de tu vehículo</label>
            <input id="patente" value={patente} onChange={e => setPatente(e.target.value.toUpperCase())} placeholder="ABCD12" maxLength={10} autoComplete="off" autoCapitalize="characters" className={`${campo} uppercase`} />
          </div>
          <div>
            <label htmlFor="ultimos" className="block text-sm font-medium text-slate-700 mb-1">Últimos 4 números de tu teléfono</label>
            <input id="ultimos" value={ultimos} onChange={e => setUltimos(e.target.value.replace(/\D/g, '').slice(0, 4))} inputMode="numeric" placeholder="1234" autoComplete="off" className={campo} />
          </div>
          <button type="submit" disabled={buscando || patente.replace(/[^A-Z0-9]/g, '').length < 5 || ultimos.length !== 4} className="w-full rounded-xl bg-sky-600 text-white font-semibold py-3.5 disabled:opacity-40">
            {buscando ? 'Buscando...' : 'Ver mis sellos'}
          </button>
          {error && <p role="alert" className="text-sm text-rose-600">{error}</p>}
        </div>
        <p className="text-xs text-slate-500 text-center px-4">Tu tarjeta aparece después de tu primer lavado, con el teléfono que dejaste en el local.</p>
      </form>
    </div>
  )
}

// Con el QR, la primera vez se piden los datos; después el celular recuerda la tarjeta y entra directo
export default function Tarjeta({ token }) {
  const [actual, setActual] = useState(() => token || leerToken())
  function elegir(t) {
    guardarToken(t)
    window.history.replaceState(null, '', t ? `/tarjeta/${t}` : '/tarjeta')
    setActual(t)
    window.scrollTo(0, 0)
  }
  return actual
    ? <VerTarjeta key={actual} token={actual} onOtra={() => elegir('')} />
    : <Buscador onToken={elegir} />
}

function VerTarjeta({ token, onOtra }) {
  const [datos, setDatos] = useState(undefined)   // undefined = cargando, null = no existe, 'error' = sin conexión
  const cargar = useCallback(async () => {
    const { data, error } = await supabase.rpc('tarjeta_ver', { p_token: token || '' })
    if (data) guardarToken(token)   // así el QR del local la abre directo la próxima vez
    setDatos(prev => (error ? (prev && prev !== 'error' ? prev : 'error') : data ?? null))
  }, [token])
  useEffect(() => {
    document.title = 'Alpha Cleaners'
    cargar()
    // Al volver a abrirla desde la pantalla de inicio, se actualiza sola
    const alVolver = () => { if (document.visibilityState === 'visible') cargar() }
    document.addEventListener('visibilitychange', alVolver)
    return () => document.removeEventListener('visibilitychange', alVolver)
  }, [cargar])

  if (datos === undefined || datos === null || datos === 'error') {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center gap-3 p-6 text-center text-slate-600">
        <p>{datos === undefined ? 'Cargando tu tarjeta...' : datos === null ? 'No encontramos esta tarjeta.' : 'No se pudo cargar. Revisa tu conexión.'}</p>
        {datos === null && <button type="button" onClick={onOtra} className="rounded-xl bg-sky-600 text-white font-semibold px-5 py-2.5">Buscar con mi patente</button>}
        {datos === 'error' && <button type="button" onClick={cargar} className="rounded-xl bg-sky-600 text-white font-semibold px-5 py-2.5">Reintentar</button>}
      </div>
    )
  }

  const saldo = Math.min(SELLOS_META, datos.saldo)
  const faltan = SELLOS_META - saldo
  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <div className="max-w-md mx-auto p-4 space-y-4">
        <div className="rounded-3xl bg-sky-700 text-white p-5 space-y-5 shadow-lg shadow-sky-900/20">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="font-bold text-lg leading-tight">Alpha Cleaners</p>
              <p className="text-sky-100 text-sm">{datos.nombre ? `Hola, ${datos.nombre}` : 'Tu tarjeta'}</p>
            </div>
            <span className="font-mono text-sm bg-white/15 rounded-lg px-2 py-1">{datos.patente}</span>
          </div>
          {datos.socio ? (
            <p className="flex items-center gap-2 font-semibold"><Crown size={20} className="text-amber-300" /> Eres socio Gold: tus lavados exteriores ya están incluidos.</p>
          ) : (<>
            <Sellos saldo={saldo} />
            <p className="text-xl font-bold leading-snug">{faltan === 0 ? '¡Tu próximo lavado exterior es gratis!' : saldo === 0 ? `Con ${SELLOS_META} lavados, el siguiente exterior es gratis` : `Llevas ${saldo} de ${SELLOS_META}. Te ${faltan === 1 ? 'falta 1 lavado' : `faltan ${faltan} lavados`} para uno exterior gratis`}</p>
          </>)}
        </div>

        {datos.amigos > 0 && (
          <section className={`${caja} flex items-start gap-2`}>
            <Check size={20} className="text-emerald-600 shrink-0" />
            <p className="text-sm"><b>Tienes 50% en un lavado</b> por traer a un amigo{datos.amigos > 1 ? ` (${datos.amigos} disponibles)` : ''}. Avísalo al llegar.</p>
          </section>
        )}

        <Cumple token={token} datos={datos} onListo={cargar} />

        <section className={caja}>
          <h2 className="font-bold flex items-center gap-2"><UserPlus size={18} className="text-violet-600" /> Trae a un amigo</h2>
          <p className="text-sm text-slate-600 mt-1.5">Si viene por primera vez y da tu patente <b>{datos.patente}</b> al llegar, tú ganas 50% en tu próximo lavado.</p>
        </section>

        <a href="https://www.google.com/maps/search/?api=1&query=Av.+Pedro+Fontova+7420+Huechuraba" target="_blank" rel="noreferrer" className={`${caja} flex items-center gap-2 text-sm font-medium text-sky-700`}>
          <MapPin size={18} /> Av. Pedro Fontova 7420, Huechuraba
        </a>
        <button type="button" onClick={onOtra} className="w-full rounded-xl border border-slate-300 bg-white py-3 text-sm font-medium text-slate-700">Ver otro vehículo</button>
        <p className="text-xs text-slate-500 text-center px-4 pb-4">Para tenerla a mano: en el menú del navegador, elige "Agregar a pantalla de inicio". Los sellos son por vehículo y los descuentos no se suman entre sí.</p>
      </div>
    </div>
  )
}
