// En qué se fue la plata del mes: el total de cada categoría en una moneda
// (C90). Pesos y dólares nunca se suman (regla 2): el reparto se pide para una
// moneda y solo suma las filas de esa moneda (C91). La suma va en centavos
// enteros, leídos del texto del monto, así no hay errores de coma flotante.
import { compararTextos } from './nombres.ts'
import { MONEDAS, type Moneda } from './moneda.ts'

type GastoDelReparto = { tipo_gasto_id: string; monto: number | string; moneda: Moneda }

export type ParteDelReparto = {
  categoriaId: string
  nombre: string
  /** El total exacto, como texto decimal con dos decimales: "1234.56". */
  total: string
  /** La parte del total del mes en esa moneda, entre 0 y 1. */
  fraccion: number
}

const MONTO = /^(\d+)(?:\.(\d+))?$/

/** Un monto en centavos. La base guarda hasta dos decimales; si llega uno con más, es un error. */
function enCentavos(monto: number | string): bigint {
  const texto = String(monto)
  const partes = MONTO.exec(texto)
  if (!partes) throw new Error(`Monto ilegible: ${texto}`)
  const [, entero = '0', decimales = ''] = partes
  if (/[^0]/.test(decimales.slice(2))) throw new Error(`Monto con más de dos decimales: ${texto}`)
  return BigInt(entero) * 100n + BigInt(decimales.slice(0, 2).padEnd(2, '0'))
}

const comoTexto = (centavos: bigint) => `${centavos / 100n}.${String(centavos % 100n).padStart(2, '0')}`

/**
 * El total de cada categoría con gastos en esa moneda, de mayor a menor y por
 * nombre si empatan. El nombre sale de los nombres de hoy, así una categoría
 * renombrada sale con su nombre nuevo (C96).
 */
export function repartoDelMes(
  gastos: GastoDelReparto[],
  moneda: Moneda,
  nombres: ReadonlyMap<string, string>,
): ParteDelReparto[] {
  const porCategoria = new Map<string, bigint>()
  for (const gasto of gastos) {
    if (gasto.moneda !== moneda) continue
    porCategoria.set(gasto.tipo_gasto_id, (porCategoria.get(gasto.tipo_gasto_id) ?? 0n) + enCentavos(gasto.monto))
  }
  const totalDelMes = [...porCategoria.values()].reduce((suma, centavos) => suma + centavos, 0n)

  return [...porCategoria]
    .map(([categoriaId, centavos]) => ({ categoriaId, nombre: nombres.get(categoriaId) ?? '', centavos }))
    .sort((a, b) => (a.centavos === b.centavos ? compararTextos(a.nombre, b.nombre) : a.centavos > b.centavos ? -1 : 1))
    .map(({ categoriaId, nombre, centavos }) => ({
      categoriaId,
      nombre,
      total: comoTexto(centavos),
      fraccion: Number(centavos) / Number(totalDelMes),
    }))
}

/** Las monedas con gastos en el mes, en el orden de siempre: pesos primero. */
export function monedasDelMes(gastos: { moneda: Moneda }[]): Moneda[] {
  return MONEDAS.filter((moneda) => gastos.some((gasto) => gasto.moneda === moneda))
}

/**
 * La moneda con la que arranca el gráfico (C92): la pedida si el mes la tiene,
 * si no pesos, si no dólares. Sin gastos, ninguna.
 */
export function monedaInicial(monedas: Moneda[], pedida: string | null): Moneda | null {
  const elegida = monedas.find((moneda) => moneda === pedida)
  return elegida ?? MONEDAS.find((moneda) => monedas.includes(moneda)) ?? null
}
