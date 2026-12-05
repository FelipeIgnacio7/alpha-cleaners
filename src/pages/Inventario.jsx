import { createPortal } from 'react-dom'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Plus, X, ShoppingBag, ClipboardCheck, Trash2 } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { LOCAL_FONTOVA, fmt, hoyLocal, nombreServicio } from '../lib/caja'
import { calcularInventario } from '../lib/inventario'

// Pestaña Inventario de la caja del local.
const glass = 'bg-white/55 backdrop-blur-lg border border-white/70 shadow-[0_8px_32px_rgba(15,23,42,0.08)]'
const btnPrimario = 'inline-flex items-center justify-center gap-2 rounded-full bg-gradient-to-b from-[#3d9bff] to-[#0a6cff] text-white font-semibold shadow-lg shadow-blue-500/30 disabled:opacity-50'
const btnSecundario = 'inline-flex items-center justify-center gap-2 rounded-full bg-white/70 border border-slate-200/80 text-slate-700 font-medium hover:bg-white'
const inputCls = 'w-full bg-white/70 border border-slate-200/80 text-slate-900 rounded-xl px-3 py-2.5 text-base focus:outline-none focus:ring-2 focus:ring-sky-400/60'
const labelCls = 'block text-xs font-medium text-slate-500 mb-1'

const TIPOS = {
  compra: { titulo: 'Anotar compra', cantidad: '¿Cuántas unidades llegaron?', icono: ShoppingBag, ok: 'Compra anotada.' },
  conteo: { titulo: 'Contar lo que hay', cantidad: '¿Cuántas unidades hay ahora? (cuéntalas)', icono: ClipboardCheck, ok: 'Conteo guardado.' },
  salida: { titulo: 'Salida sin venta', cantidad: '¿Cuántas unidades salieron?', icono: Trash2, ok: 'Salida anotada.' },
}
const ddmm = (f) => f.split('-').reverse().slice(0, 2).join('-')

async function traerTodo(consulta) {
  const todo = []
  for (let desde = 0; ; desde += 1000) {
    const { data, error } = await consulta().range(desde, desde + 999)
    if (error) throw error
    todo.push(...(data ?? []))
    if (!data || data.length < 1000) return todo
  }
}

function Formulario({ tipo, inicial, productos, recalcular, onCerrar, onGuardado }) {
  const [id, setId] = useState(inicial ?? '')
  const [cantidad, setCantidad] = useState('')
  const [costo, setCosto] = useState('')
  const [nota, setNota] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState(null)
  const info = TIPOS[tipo]

  async function guardar() {
    const n = Number(cantidad)
    if (!id) return setError('Elige el producto.')
    if (cantidad === '' || !Number.isInteger(n) || n < 0 || (tipo !== 'conteo' && n === 0)) return setError('Escribe la cantidad en unidades enteras.')
    if (tipo === 'salida' && !nota.trim()) return setError('Escribe el motivo (se rompió, uso del local, regalo...).')
    setSaving(true)
    // El conteo se compara contra lo que debe haber AHORA (puede haber ventas desde que se abrió la pestaña)
    let actual = null
    if (tipo === 'conteo') {
      const fresco = await recalcular()
      if (!fresco) { setSaving(false); return setError('No se pudo revisar las ventas. Revisa la conexión.') }
      actual = fresco.find(p => p.id === String(id))
    }
    const { error: e } = await supabase.from('caja_inventario').insert({
      local_id: LOCAL_FONTOVA, servicio_id: Number(id), tipo, cantidad: n, fecha: hoyLocal(),
      diferencia: tipo === 'conteo' && actual ? n - actual.stock : null,
      costo_total: tipo === 'compra' && Number(costo) > 0 ? Number(costo) : null,
      nota: nota.trim() || null,
    })
    setSaving(false)
    if (e) return setError('No se pudo guardar. Revisa la conexión.')
    onGuardado(info.ok)
  }

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/25 backdrop-blur-sm sm:p-4" onClick={onCerrar}>
      <div className="bg-white w-full max-w-lg rounded-t-3xl sm:rounded-3xl max-h-[92vh] overflow-y-auto p-5 space-y-4 text-slate-900" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between">
          <h2 className="text-xl font-bold">{info.titulo}</h2>
          <button onClick={onCerrar} className="p-1.5 rounded-full text-slate-500 hover:bg-slate-100" aria-label="Cerrar"><X size={18} /></button>
        </div>
        <div>
          <label className={labelCls}>Producto *</label>
          <select value={id} onChange={e => setId(e.target.value)} className={inputCls}>
            <option value="">Seleccionar...</option>
            {productos.map(p => <option key={p.id} value={p.id}>{nombreServicio(p)}</option>)}
          </select>
        </div>
        <div>
          <label className={labelCls}>{info.cantidad} *</label>
          <input type="number" inputMode="numeric" min="0" step="1" value={cantidad} onChange={e => setCantidad(e.target.value)} className={inputCls} />
        </div>
        {tipo === 'compra' && (
          <div>
            <label className={labelCls}>¿Cuánto costó todo? (opcional)</label>
            <input type="number" inputMode="numeric" value={costo} onChange={e => setCosto(e.target.value)} className={inputCls} />
            <p className="text-[11px] text-slate-500 mt-1">Esto no descuenta plata de la caja: si se pagó aquí, anótalo también en Caja → Movimiento.</p>
          </div>
        )}
        <div>
          <label className={labelCls}>{tipo === 'salida' ? 'Motivo *' : 'Nota (opcional)'}</label>
          <input value={nota} onChange={e => setNota(e.target.value)} className={inputCls} />
        </div>
        {error && <p className="text-sm text-rose-600">{error}</p>}
        <div className="flex justify-end gap-2">
          <button onClick={onCerrar} className={`${btnSecundario} px-5 py-2.5`}>Cerrar</button>
          <button onClick={guardar} disabled={saving} className={`${btnPrimario} px-5 py-2.5`}>{saving ? 'Guardando...' : 'Guardar'}</button>
        </div>
      </div>
    </div>,
    document.body
  )
}

const CATEGORIAS = ['Bebidas', 'Snacks', 'Accesorios', 'Otros']

function NuevoProducto({ categorias, onCerrar, onGuardado }) {
  const [f, setF] = useState({ nombre: '', categoria: 'Bebidas', precio: '' })
  const [otra, setOtra] = useState(false)   // escribiendo una categoría nueva
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState(null)
  async function guardar() {
    const nombre = f.nombre.trim()
    const precio = Number(f.precio)
    const categoria = f.categoria.trim()
    if (!categoria) return setError('Escribe el nombre de la categoría nueva.')
    if (!nombre) return setError('Escribe el nombre del producto (ej: Agua con gas 500 cc).')
    if (!precio || precio < 0) return setError('Escribe el precio de venta.')
    setSaving(true)
    const { error: e } = await supabase.from('caja_servicios').insert({
      nombre, categoria, en_inventario: true, activo: true, es_membresia: false, orden: 85,
      precio_moto: precio, precio_pequeno: precio, precio_mediano: precio, precio_grande: precio, precio_xl: precio,
    })
    setSaving(false)
    if (e) return setError('No se pudo guardar. Revisa la conexión.')
    onGuardado(`Producto "${nombre}" creado. Ya se puede vender en la caja; ahora cuenta cuántos hay.`)
  }
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/25 backdrop-blur-sm sm:p-4" onClick={onCerrar}>
      <div className="bg-white w-full max-w-lg rounded-t-3xl sm:rounded-3xl max-h-[92vh] overflow-y-auto p-5 space-y-4 text-slate-900" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between">
          <h2 className="text-xl font-bold">Nuevo producto</h2>
          <button onClick={onCerrar} className="p-1.5 rounded-full text-slate-500 hover:bg-slate-100" aria-label="Cerrar"><X size={18} /></button>
        </div>
        <div><label className={labelCls}>Nombre *</label><input value={f.nombre} onChange={e => setF(x => ({ ...x, nombre: e.target.value }))} placeholder="ej: Agua con gas, Papas fritas, Maní" className={inputCls} /></div>
        <div>
          <label className={labelCls}>Categoría</label>
          <div className="flex flex-wrap gap-2">
            {categorias.map(c => <button key={c} type="button" onClick={() => { setOtra(false); setF(x => ({ ...x, categoria: c })) }}
              className={`px-3 py-2 rounded-xl text-sm border ${!otra && f.categoria === c ? 'bg-sky-600 border-sky-600 text-white font-semibold' : 'bg-white border-slate-200 text-slate-700'}`}>{c}</button>)}
            <button type="button" onClick={() => { setOtra(true); setF(x => ({ ...x, categoria: '' })) }}
              className={`px-3 py-2 rounded-xl text-sm border ${otra ? 'bg-sky-600 border-sky-600 text-white font-semibold' : 'bg-white border-dashed border-slate-300 text-slate-600'}`}>+ Otra categoría</button>
          </div>
          {otra && <input value={f.categoria} onChange={e => setF(x => ({ ...x, categoria: e.target.value }))} placeholder="ej: Limpieza, Repuestos, Cafetería" className={`${inputCls} mt-2`} autoFocus />}
        </div>
        <div><label className={labelCls}>Precio de venta *</label><input type="number" inputMode="numeric" value={f.precio} onChange={e => setF(x => ({ ...x, precio: e.target.value }))} className={inputCls} /></div>
        {error && <p className="text-sm text-rose-600">{error}</p>}
        <div className="flex justify-end gap-2">
          <button onClick={onCerrar} className={`${btnSecundario} px-5 py-2.5`}>Cerrar</button>
          <button onClick={guardar} disabled={saving} className={`${btnPrimario} px-5 py-2.5`}>{saving ? 'Guardando...' : 'Crear producto'}</button>
        </div>
      </div>
    </div>,
    document.body
  )
}

export default function VistaInventario({ servicios, busqueda, onProductosCambiados }) {
  const [movs, setMovs] = useState(null)
  const [trabajos, setTrabajos] = useState([])
  const [form, setForm] = useState(null)   // { tipo, id }
  const [nuevo, setNuevo] = useState(false)
  const [msg, setMsg] = useState(null)
  const [error, setError] = useState(null)
  const mes = hoyLocal().slice(0, 7)
  const productos = useMemo(() => servicios.filter(s => s.en_inventario), [servicios])
  const nombre = (id) => { const s = servicios.find(x => String(x.id) === String(id)); return s ? nombreServicio(s) : `Producto ${id}` }

  const cargar = useCallback(async () => {
    try {
      const m = await traerTodo(() => supabase.from('caja_inventario').select('*').eq('local_id', LOCAL_FONTOVA).order('created_at').order('id'))
      const primera = m.reduce((a, x) => (x.fecha < a ? x.fecha : a), `${mes}-01`)
      const t = await traerTodo(() => supabase.from('caja_trabajos').select('id, fecha, created_at, items, anulado')
        .eq('local_id', LOCAL_FONTOVA).eq('anulado', false).gte('fecha', primera).order('id'))
      setTrabajos(t); setMovs(m); setError(null)
      return calcularInventario(m, t, mes)
    } catch {
      setError('No se pudo cargar el inventario. Revisa la conexión.')
      return null
    }
  }, [mes])
  useEffect(() => { cargar() }, [cargar])

  const inventario = useMemo(() => calcularInventario(movs ?? [], trabajos, mes), [movs, trabajos, mes])
  const filtro = busqueda.trim().toLowerCase()
  // Todos los productos del inventario, aunque todavía no tengan movimientos
  const vacio = (id) => ({ id: String(id), stock: 0, contado: false, compradas: 0, salidas: 0, vendidas: 0, ventas: 0, ultimoConteo: null })
  const filas = productos.map(s => inventario.find(p => p.id === String(s.id)) || vacio(s.id))
    .filter(p => !filtro || nombre(p.id).toLowerCase().includes(filtro))
    .sort((a, b) => nombre(a.id).localeCompare(nombre(b.id)))
  const categoriaDe = (id) => servicios.find(x => String(x.id) === String(id))?.categoria || 'Otros'
  const grupos = [...CATEGORIAS, ...new Set(filas.map(p => categoriaDe(p.id)).filter(c => !CATEGORIAS.includes(c)))]
    .map(c => [c, filas.filter(p => categoriaDe(p.id) === c)]).filter(([, ps]) => ps.length)

  async function anular(m) {
    if (!window.confirm(`¿Borrar este registro de ${nombre(m.servicio_id)}?`)) return
    const { error: e } = await supabase.from('caja_inventario').update({ anulado: true }).eq('id', m.id)
    if (e) return setError('No se pudo borrar.')
    cargar()
  }

  if (movs === null) return <div className={`${glass} rounded-3xl p-10 text-center text-slate-500`}>{error || 'Cargando...'}</div>

  const historial = movs.filter(m => !m.anulado).slice(-15).reverse()

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        {Object.entries(TIPOS).map(([tipo, info]) => (
          <button key={tipo} onClick={() => { setMsg(null); setForm({ tipo }) }} className={`${tipo === 'compra' ? btnPrimario : btnSecundario} px-4 py-2.5 text-sm`}>
            <info.icono size={16} /> {info.titulo}
          </button>
        ))}
        <button onClick={() => { setMsg(null); setNuevo(true) }} className={`${btnSecundario} px-4 py-2.5 text-sm`}><Plus size={16} /> Nuevo producto</button>
      </div>
      {msg && <div className="rounded-xl px-3 py-2.5 text-sm bg-emerald-50 text-emerald-700 border border-emerald-200">{msg}</div>}
      {error && <div className="rounded-xl px-3 py-2.5 text-sm bg-rose-50 text-rose-700 border border-rose-200">{error}</div>}

      {filas.length === 0 ? (
        <div className={`${glass} rounded-3xl p-8 text-center text-slate-500 text-sm`}>
          {filtro ? 'Ningún producto con ese nombre.' : 'Todavía no hay productos. Crea cada uno con "Nuevo producto" y después cuenta cuántos hay.'}
        </div>
      ) : (
        grupos.map(([cat, ps]) => (
        <div key={cat} className="space-y-2">
        <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide px-1">{cat}</p>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {ps.map(p => (
            <div key={p.id} className={`${glass} rounded-2xl p-4`}>
              <div className="flex items-start justify-between gap-3">
                <p className="font-semibold text-sm">{nombre(p.id)}</p>
                <div className="text-right">
                  <p className={`text-2xl font-bold leading-none ${p.stock < 0 ? 'text-rose-600' : p.stock <= 2 ? 'text-amber-600' : 'text-slate-900'}`}>{p.stock}</p>
                  <p className="text-[11px] text-slate-500">deben quedar</p>
                </div>
              </div>
              <p className="text-xs text-slate-500 mt-2">Este mes: compradas {p.compradas} · vendidas {p.vendidas} ({fmt(p.ventas)}){p.salidas > 0 && ` · sin venta ${p.salidas}`}</p>
              {p.stock < 0 && <p className="text-xs text-rose-600 mt-1">Se vendió más de lo anotado: falta registrar una compra o contar.</p>}
              {!p.contado && <p className="text-xs text-amber-700 mt-1">Aún no se ha contado.</p>}
              {p.ultimoConteo && (
                <p className={`text-xs mt-1 ${Number(p.ultimoConteo.diferencia) === 0 ? 'text-emerald-700' : 'text-rose-600'}`}>
                  Conteo del {ddmm(p.ultimoConteo.fecha)}: {Number(p.ultimoConteo.diferencia) === 0 ? 'cuadró' : Number(p.ultimoConteo.diferencia) < 0 ? `faltaron ${-p.ultimoConteo.diferencia}` : `sobraron ${p.ultimoConteo.diferencia}`}
                </p>
              )}
              <div className="flex gap-2 mt-3">
                <button onClick={() => setForm({ tipo: 'compra', id: p.id })} className={`${btnSecundario} px-3 py-1.5 text-xs`}><Plus size={13} /> Compra</button>
                <button onClick={() => setForm({ tipo: 'conteo', id: p.id })} className={`${btnSecundario} px-3 py-1.5 text-xs`}>Contar</button>
              </div>
            </div>
          ))}
        </div>
        </div>
        ))
      )}

      {historial.length > 0 && (
        <div className={`${glass} rounded-2xl p-4`}>
          <p className="text-sm font-semibold mb-2">Últimos registros</p>
          <div className="divide-y divide-slate-200/70">
            {historial.map(m => (
              <div key={m.id} className="flex items-center gap-3 py-2 text-sm">
                <span className="text-slate-500 w-12 shrink-0">{ddmm(m.fecha)}</span>
                <span className="flex-1 min-w-0">{m.tipo === 'compra' ? 'Compra' : m.tipo === 'conteo' ? 'Conteo' : 'Salida'} · {nombre(m.servicio_id)} · {m.cantidad}{m.costo_total ? ` · ${fmt(m.costo_total)}` : ''}{m.nota ? ` · ${m.nota}` : ''}</span>
                {m.fecha === hoyLocal() && <button onClick={() => anular(m)} className="text-slate-400 hover:text-rose-600" aria-label="Borrar registro"><Trash2 size={15} /></button>}
              </div>
            ))}
          </div>
        </div>
      )}

      {form && (
        <Formulario tipo={form.tipo} inicial={form.id} productos={productos} recalcular={cargar}
          onCerrar={() => setForm(null)} onGuardado={(t) => { setForm(null); setMsg(t); cargar() }} />
      )}
      {nuevo && <NuevoProducto categorias={[...new Set([...CATEGORIAS, ...productos.map(s => s.categoria).filter(Boolean)])]} onCerrar={() => setNuevo(false)} onGuardado={(t) => { setNuevo(false); setMsg(t); onProductosCambiados?.() }} />}
    </div>
  )
}
