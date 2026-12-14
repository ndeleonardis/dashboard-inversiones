// Lector del resumen de la tarjeta de Mercado Pago. Se lee en el orden del
// archivo. Las fechas no traen año: el cierre lo toma del día en que se sube,
// y el resto del cierre. El total de arriba tiene los centavos aparte, así que
// el total sale del bloque Consolidado. No lee el titular, el documento ni el
// domicilio que trae al final (C180).
import type { Moneda } from '../moneda.ts'
import { cuota, fechaSinAnio, monto, tiene, type Lector, type Lectura } from './lector.ts'
import type { LineaDelResumen, Pieza, Seccion } from './resumen.ts'

const ENCABEZADOS = new Set(['Fecha', 'Descripción', 'Cuota', 'Operación', 'Pesos', 'Dólares'])
const SECCIONES: Record<string, Seccion> = {
  'Composición del saldo del periodo anterior': 'pagos',
  Consumos: 'consumos',
  'Impuestos e intereses': 'impuestos',
  'Pagos anticipados': 'pagos',
  'Ajustes y devoluciones': 'ajustes',
}
const FECHA_SIN_ANIO = /^\d{1,2}\/[a-záéíóú]{3}$/i
const OPERACION = /^\d{6,}$/

const despuesDe = (piezas: string[], titulo: string, desde = 0) => {
  const donde = piezas.indexOf(titulo, desde)
  return donde < 0 ? null : (piezas[donde + 1] ?? null)
}

function leer(paginas: Pieza[][], hoy: string): Lectura {
  const piezas = paginas.flat().map((pieza) => pieza.texto)
  const textoDelCierre = despuesDe(piezas, 'Fecha de cierre')
  const cierre = textoDelCierre ? fechaSinAnio(textoDelCierre, { hasta: hoy }) : null
  if (!cierre) return { ok: false, error: 'No encuentro el cierre' }
  const textoDelVencimiento = despuesDe(piezas, 'Fecha de vencimiento')
  const vencimiento = textoDelVencimiento ? fechaSinAnio(textoDelVencimiento, { desde: cierre }) : null
  if (!vencimiento) return { ok: false, error: 'No encuentro el vencimiento' }

  const consolidado = piezas.indexOf('Consolidado')
  const total = piezas.indexOf('Total a pagar', consolidado)
  if (consolidado < 0 || total < 0) return { ok: false, error: 'No encuentro el total a pagar' }
  const totales: Record<Moneda, bigint> = { ARS: 0n, USD: 0n }
  for (const texto of piezas.slice(total + 1)) {
    const leido = monto(texto)
    if (!leido?.moneda) break
    totales[leido.moneda] = leido.centavos
  }

  const lineas: LineaDelResumen[] = []
  let seccion: Seccion | null = null
  let tarjeta: string | null = null
  let acumulado: string[] = []
  for (const texto of piezas.slice(piezas.indexOf('DETALLE DE MOVIMIENTOS'))) {
    if (Object.hasOwn(SECCIONES, texto)) {
      ;[seccion, tarjeta, acumulado] = [SECCIONES[texto]!, null, []]
      continue
    }
    if (texto === 'Total a pagar' || texto === 'INFORMACIÓN ADICIONAL') {
      ;[seccion, acumulado] = [null, []]
      continue
    }
    if (seccion === null) continue
    if (seccion === 'consumos' && texto.startsWith('Con tarjeta')) {
      tarjeta = texto.replace(/^Con /, '')
      continue
    }
    if (ENCABEZADOS.has(texto)) {
      acumulado = []
      continue
    }
    const leido = monto(texto)
    if (!leido) {
      if (FECHA_SIN_ANIO.test(texto)) acumulado = []
      acumulado.push(texto)
      continue
    }
    const [primera, ...resto] = acumulado
    acumulado = []
    const fecha = primera ? fechaSinAnio(primera, { hasta: cierre }) : null
    if (!fecha || !FECHA_SIN_ANIO.test(primera!) || leido.centavos === 0n) continue
    if (!leido.moneda) return { ok: false, error: `No sé en qué moneda está ${texto}` }
    const descripcion = resto.filter((parte) => !cuota(parte) && !OPERACION.test(parte)).join(' ')
    const deLaCuota = resto.map(cuota).find((encontrada) => encontrada !== null) ?? null
    const deSeccion: Seccion =
      seccion === 'pagos' && descripcion === 'Total a pagar del periodo anterior' ? 'saldo_anterior' : seccion
    lineas.push({
      seccion: deSeccion,
      fecha,
      descripcion,
      tarjeta: seccion === 'consumos' ? tarjeta : null,
      cuota: deLaCuota,
      centavos: leido.centavos,
      moneda: leido.moneda,
    })
  }
  return { ok: true, resumen: { formato: 'mercado_pago', cierre, vencimiento, lineas, totales } }
}

export const mercadoPago: Lector = {
  formato: 'mercado_pago',
  reconoce: (paginas) =>
    tiene(paginas, 'Consolidado', 'DETALLE DE MOVIMIENTOS', 'Composición del saldo del periodo anterior'),
  leer,
}
