// Lector del resumen de la Visa de ICBC. Cada fila está en su lugar, así que
// se lee por filas, y el monto va a la moneda de su columna. Algunas filas
// vienen dibujadas dos veces: ya llegan sin repetir desde la lectura del PDF.
// No lee el titular, que aparece en el encabezado y en el total de cada
// tarjeta, ni la cuenta del débito (C180).
import type { Moneda } from '../moneda.ts'
import { cuota, fechaCompleta, filas, monto, tiene, type Lector, type Lectura } from './lector.ts'
import type { LineaDelResumen, Pieza } from './resumen.ts'

// Columnas del detalle, en puntos: lo de la izquierda es la descripción (con
// el monto original de una compra en otra moneda), y después pesos y dólares.
const DESDE_PESOS = 380
const DESDE_DOLARES = 480
const DESDE_DESCRIPCION = 140

const columna = (pieza: Pieza): Moneda | null =>
  pieza.x >= DESDE_DOLARES ? 'USD' : pieza.x >= DESDE_PESOS ? 'ARS' : null

const textos = (fila: Pieza[]) => fila.map((pieza) => pieza.texto)

function fechaDeLaFila(enFilas: Pieza[][], titulo: string): string | null {
  const fila = enFilas.find((piezas) => textos(piezas).includes(titulo))
  for (const pieza of fila ?? []) {
    const fecha = fechaCompleta(pieza.texto)
    if (fecha) return fecha
  }
  return null
}

/** Los montos de la fila con su moneda, por columna. */
function montosDe(fila: Pieza[]) {
  return fila.flatMap((pieza) => {
    const moneda = columna(pieza)
    const leido = moneda ? monto(pieza.texto) : null
    return leido && moneda ? [{ moneda, centavos: leido.centavos }] : []
  })
}

function leer(paginas: Pieza[][]): Lectura {
  const porPagina = paginas.map((piezas) => filas(piezas))
  const todas = porPagina.flat()
  const cierre = fechaDeLaFila(todas, 'CIERRE ACTUAL')
  if (!cierre) return { ok: false, error: 'No encuentro el cierre' }
  const vencimiento = fechaDeLaFila(todas, 'VENCIMIENTO ACTUAL')
  if (!vencimiento) return { ok: false, error: 'No encuentro el vencimiento' }

  const lineas: LineaDelResumen[] = []
  // Las líneas desde la última tarjeta: son consumos de la tarjeta que cierra
  // el grupo, o impuestos si después no viene ninguna.
  let pendientes: LineaDelResumen[] = []
  let totales: Record<Moneda, bigint> | null = null

  for (const enFilas of porPagina) {
    let enDetalle = false
    for (const fila of enFilas) {
      const partes = textos(fila)
      if (partes.includes('PESOS') && partes.includes('DOLARES')) {
        enDetalle = true
        continue
      }
      if (!enDetalle || totales) continue

      const montos = montosDe(fila)
      if (partes.includes('SALDO ACTUAL')) {
        totales = { ARS: 0n, USD: 0n }
        for (const { moneda, centavos } of montos) totales[moneda] = centavos
        continue
      }
      // "TARJETA 0671 Total Consumos de ...": cierra el grupo de esa tarjeta.
      const deTarjeta = /^TARJETA (\d{4})\b/.exec(partes.join(' '))
      if (deTarjeta) {
        const tarjeta = `terminada en ${deTarjeta[1]}`
        lineas.push(...pendientes.map((linea) => ({ ...linea, seccion: 'consumos' as const, tarjeta })))
        pendientes = []
        continue
      }
      if (partes[0] === 'SALDO ANTERIOR') {
        for (const { moneda, centavos } of montos) {
          if (centavos !== 0n) {
            const sinFecha = { fecha: null, descripcion: 'SALDO ANTERIOR', tarjeta: null, cuota: null }
            lineas.push({ seccion: 'saldo_anterior', ...sinFecha, centavos, moneda })
          }
        }
        continue
      }

      const fecha = fila[0] && fila[0].x < DESDE_DESCRIPCION ? fechaCompleta(fila[0].texto) : null
      if (!fecha || montos.length === 0) continue
      const enDescripcion = fila.filter((pieza) => pieza.x >= DESDE_DESCRIPCION && columna(pieza) === null)
      const partesDeLaDescripcion = enDescripcion.map((pieza) => pieza.texto)
      const descripcion = partesDeLaDescripcion.filter((parte) => !cuota(parte)).join(' ')
      const deLaCuota = partesDeLaDescripcion.map(cuota).find((encontrada) => encontrada !== null) ?? null
      const esPago = descripcion.startsWith('SU PAGO')
      for (const { moneda, centavos } of montos) {
        if (centavos === 0n) continue
        const linea: LineaDelResumen = {
          seccion: esPago ? 'pagos' : 'impuestos',
          fecha,
          descripcion,
          tarjeta: null,
          cuota: deLaCuota,
          centavos,
          moneda,
        }
        if (esPago) lineas.push(linea)
        else pendientes.push(linea)
      }
    }
  }

  if (!totales) return { ok: false, error: 'No encuentro el total a pagar' }
  lineas.push(...pendientes)
  return { ok: true, resumen: { formato: 'icbc', cierre, vencimiento, lineas, totales } }
}

export const icbc: Lector = {
  formato: 'icbc',
  reconoce: (paginas) => tiene(paginas, 'VENCIMIENTO ACTUAL', 'CIERRE ACTUAL', 'SALDO ANTERIOR', 'SALDO ACTUAL'),
  leer,
}
