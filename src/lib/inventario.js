// Cálculo del inventario. El stock NO se guarda: sale de los movimientos (caja_inventario) y de lo vendido
// en la caja (caja_trabajos.items, una unidad por ítem).

// Punto de partida de un producto: su último conteo; si nunca se contó, el primer movimiento (stock 0).
function puntoDePartida(movs) {
  for (let i = movs.length - 1; i >= 0; i--) if (movs[i].tipo === 'conteo') return { i, mov: movs[i], inicial: Number(movs[i].cantidad), desde: i + 1 }
  return { i: 0, mov: movs[0], inicial: 0, desde: 0 }
}

// ¿El trabajo se registró después del punto de partida? (un trabajo fechado antes ya estaba descontado al contar)
const posterior = (t, mov) => t.fecha > mov.fecha || (t.fecha === mov.fecha && new Date(t.created_at) > new Date(mov.created_at))

const unidades = (t, id) => (t.items || []).filter(i => String(i.servicio_id) === String(id))

export function calcularInventario(movimientos, trabajos, mes) {
  const porProducto = new Map()
  for (const m of movimientos) {
    if (m.anulado) continue
    const k = String(m.servicio_id)
    if (!porProducto.has(k)) porProducto.set(k, [])
    porProducto.get(k).push(m)
  }
  return [...porProducto.entries()].map(([id, movs]) => {
    movs.sort((a, b) => new Date(a.created_at) - new Date(b.created_at))
    const base = puntoDePartida(movs)
    let stock = base.inicial
    for (const m of movs.slice(base.desde)) {
      if (m.tipo === 'compra') stock += Number(m.cantidad)
      if (m.tipo === 'salida') stock -= Number(m.cantidad)
    }
    const validos = trabajos.filter(t => !t.anulado)
    stock -= validos.filter(t => posterior(t, base.mov)).reduce((a, t) => a + unidades(t, id).length, 0)

    const delMes = validos.filter(t => t.fecha.startsWith(mes)).flatMap(t => unidades(t, id))
    const suma = (tipo) => movs.filter(m => m.tipo === tipo && m.fecha.startsWith(mes)).reduce((a, m) => a + Number(m.cantidad), 0)
    const conteos = movs.filter(m => m.tipo === 'conteo' && m.diferencia !== null && m.diferencia !== undefined)
    return {
      id, stock,
      contado: movs.some(m => m.tipo === 'conteo'),
      compradas: suma('compra'),
      salidas: suma('salida'),
      vendidas: delMes.length,
      ventas: delMes.reduce((a, i) => a + Number(i.precio || 0), 0),
      ultimoConteo: conteos.length ? conteos[conteos.length - 1] : null,
    }
  })
}
