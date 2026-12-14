// Lector del resumen de la Visa de Santander. Se lee en el orden del archivo:
// cada monto viene justo después de su consumo, aunque en el PDF real pueda
// estar dibujado en otro lugar. No lee el titular ni la cuenta (C180).
import { cuota, fechaCompleta, monto, tiene, type Lector, type Lectura } from './lector.ts'
import type { LineaDelResumen, Pieza, Seccion } from './resumen.ts'

const ENCABEZADOS = new Set(['Fecha', 'Descripción', 'Cuota', 'Comprobante', 'Monto en pesos', 'Monto en dólares'])
const SUBTOTALES = new Set(['Subtotal', 'Saldo del resumen anterior', 'Total consumido'])
const COMPROBANTE = /^\d{6}$/
const TARJETA = /terminada en (\d{4})$/
const PIE = 'Copia fiel de carácter informativo'

type BaseDeLinea = Omit<LineaDelResumen, 'centavos' | 'moneda'>

function fechaDespuesDe(piezas: string[], titulo: string, cual: string): string | null {
  for (let i = 0; i + 2 < piezas.length; i++) {
    if (piezas[i] === titulo && piezas[i + 1] === cual) return fechaCompleta(piezas[i + 2]!)
  }
  return null
}

function totalDespuesDe(piezas: string[], titulo: string) {
  const desde = piezas.indexOf(titulo)
  if (desde < 0) return null
  for (const texto of piezas.slice(desde + 1)) {
    const leido = monto(texto)
    if (leido) return leido
  }
  return null
}

function leer(paginas: Pieza[][]): Lectura {
  const piezas = paginas.flat().map((pieza) => pieza.texto)
  const cierre = fechaDespuesDe(piezas, 'Cierre', 'actual')
  if (!cierre) return { ok: false, error: 'No encuentro el cierre' }
  const vencimiento = fechaDespuesDe(piezas, 'Vencimiento', 'actual')
  if (!vencimiento) return { ok: false, error: 'No encuentro el vencimiento' }
  const pesos = totalDespuesDe(piezas, 'En pesos')
  const dolares = totalDespuesDe(piezas, 'En dólares')
  if (!pesos || !dolares) return { ok: false, error: 'No encuentro el total a pagar' }

  const lineas: LineaDelResumen[] = []
  let seccion: 'pagos' | 'consumos' | 'impuestos' | null = null
  let tarjeta: string | null = null
  let acumulado: string[] = []
  // La línea recién leída, por si la fila trae otro monto en la otra moneda.
  let anterior: BaseDeLinea | null = null

  for (let i = 0; i < piezas.length; i++) {
    const texto = piezas[i]!
    if (texto === 'Pago anterior y devoluciones') [seccion, tarjeta, acumulado] = ['pagos', null, []]
    else if (texto === 'Movimientos') [seccion, tarjeta, acumulado] = ['consumos', null, []]
    else if (texto === 'Impuestos, intereses y percepciones') [seccion, tarjeta, acumulado] = ['impuestos', null, []]
    else if (texto === 'Total a pagar') [seccion, acumulado] = [null, []]
    if (seccion === null) continue

    if (texto === PIE) {
      if (/^\d+ de \d+$/.test(piezas[i + 1] ?? '')) i++
      acumulado = []
      anterior = null
      continue
    }
    const deTarjeta = TARJETA.exec(texto)
    if (seccion === 'consumos' && deTarjeta) {
      tarjeta = `terminada en ${deTarjeta[1]}`
      acumulado = []
      continue
    }
    if (ENCABEZADOS.has(texto)) {
      acumulado = []
      anterior = null
      continue
    }

    const leido = monto(texto)
    if (!leido) {
      if (fechaCompleta(texto)) acumulado = []
      acumulado.push(texto)
      anterior = null
      continue
    }
    if (!leido.moneda) return { ok: false, error: `No sé en qué moneda está ${texto}` }

    let base: BaseDeLinea | null = anterior
    if (acumulado.length > 0) {
      const [primera, ...resto] = acumulado
      const fecha = fechaCompleta(primera!)
      const partes = fecha ? resto : acumulado
      const descripcion = partes.filter((parte) => !cuota(parte) && !COMPROBANTE.test(parte)).join(' ')
      const deLaCuota = partes.map(cuota).find((encontrada) => encontrada !== null) ?? null
      let deSeccion: Seccion = seccion
      if (seccion === 'pagos') {
        if (descripcion === 'Saldo anterior') deSeccion = 'saldo_anterior'
        else deSeccion = descripcion.startsWith('Su pago') ? 'pagos' : 'ajustes'
      }
      const deLaTarjeta = seccion === 'consumos' ? tarjeta : null
      base = SUBTOTALES.has(descripcion)
        ? null
        : { seccion: deSeccion, fecha, descripcion, tarjeta: deLaTarjeta, cuota: deLaCuota }
      acumulado = []
    }
    if (base && leido.centavos !== 0n) lineas.push({ ...base, centavos: leido.centavos, moneda: leido.moneda })
    anterior = base
  }

  if (pesos.moneda !== 'ARS' || dolares.moneda !== 'USD') return { ok: false, error: 'No encuentro el total a pagar' }
  const totales = { ARS: pesos.centavos, USD: dolares.centavos }
  return { ok: true, resumen: { formato: 'santander', cierre, vencimiento, lineas, totales } }
}

export const santander: Lector = {
  formato: 'santander',
  reconoce: (paginas) => tiene(paginas, 'Pago anterior y devoluciones', 'Impuestos, intereses y percepciones', PIE),
  leer,
}
