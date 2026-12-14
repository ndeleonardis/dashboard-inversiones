// Un resumen se guarda solo si cuadra (C177): las líneas de cada moneda suman
// al centavo el total a pagar de esa moneda. Así, una línea leída dos veces o
// un monto que se perdió nunca terminan en Gastos.
import { formatearMonto } from '../formato.ts'
import { MONEDAS, type Moneda } from '../moneda.ts'
import { centavosATexto, sumaPorMoneda, type ResumenLeido } from './resumen.ts'

export type Diferencia = { moneda: Moneda; suma: bigint; total: bigint }
export type Cuadre = { ok: true } | { ok: false; diferencias: Diferencia[]; sinLineas?: true }

export function cuadrar(resumen: Pick<ResumenLeido, 'lineas' | 'totales'>): Cuadre {
  if (resumen.lineas.length === 0) return { ok: false, diferencias: [], sinLineas: true }
  const suma = sumaPorMoneda(resumen.lineas)
  const diferencias = MONEDAS.filter((moneda) => suma[moneda] !== resumen.totales[moneda]).map((moneda) => ({
    moneda,
    suma: suma[moneda],
    total: resumen.totales[moneda],
  }))
  return diferencias.length === 0 ? { ok: true } : { ok: false, diferencias }
}

/** "Las líneas suman $ 867.809,15 y el resumen dice $ 589.996,23" */
export function mensajeDeDiferencia({ moneda, suma, total }: Diferencia): string {
  const monto = (centavos: bigint) => formatearMonto(centavosATexto(centavos), moneda)
  return `Las líneas suman ${monto(suma)} y el resumen dice ${monto(total)}`
}
