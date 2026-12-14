// Cómo se lee el detalle de un resumen guardado, una moneda a la vez (C183 a
// C186). Lo que se muestra suma el total a pagar de esa moneda: lo único que
// se esconde es el saldo anterior con su pago, cuando se cancelan entre sí.
import type { Moneda } from '../moneda.ts'

/** Una línea como la devuelve la base. El monto llega como número. */
export type LineaGuardada = {
  orden: number
  seccion: string
  fecha: string | null
  descripcion: string
  tarjeta: string | null
  cuota_numero: number | null
  cuota_de: number | null
  monto: number | string
  moneda: Moneda
}

export type Grupo<L extends LineaGuardada = LineaGuardada> = { titulo: string; lineas: L[]; subtotal: bigint }

/** El monto de la base en centavos exactos. Con dos decimales, toFixed no pierde nada. */
export function aCentavos(monto: number | string): bigint {
  return BigInt(Number(monto).toFixed(2).replace('.', ''))
}

const sumar = (lineas: LineaGuardada[]) => lineas.reduce((suma, linea) => suma + aCentavos(linea.monto), 0n)

/** Por fecha, del más viejo al más nuevo; las sin fecha (el saldo anterior) primero. Iguales, en el orden del PDF. */
function porFecha<L extends LineaGuardada>(lineas: L[]): L[] {
  return [...lineas].sort((a, b) => (a.fecha ?? '').localeCompare(b.fecha ?? '') || a.orden - b.orden)
}

export function detalleDeMoneda<L extends LineaGuardada>(todas: L[], moneda: Moneda): Grupo<L>[] {
  const lineas = todas.filter((linea) => linea.moneda === moneda).sort((a, b) => a.orden - b.orden)
  const de = (seccion: string) => lineas.filter((linea) => linea.seccion === seccion)
  const grupos: Grupo<L>[] = []
  const agregar = (titulo: string, delGrupo: L[]) => {
    if (delGrupo.length > 0) grupos.push({ titulo, lineas: porFecha(delGrupo), subtotal: sumar(delGrupo) })
  }

  const saldoYPagos = [...de('saldo_anterior'), ...de('pagos')]
  if (sumar(saldoYPagos) !== 0n) agregar('Saldo anterior y pagos', saldoYPagos)

  const consumos = de('consumos')
  const tarjetas = [...new Set(consumos.map((linea) => linea.tarjeta))]
  for (const tarjeta of tarjetas) {
    agregar(
      tarjeta ? `Tarjeta ${tarjeta}` : 'Consumos',
      consumos.filter((linea) => linea.tarjeta === tarjeta),
    )
  }
  agregar('Impuestos y cargos', de('impuestos'))
  agregar('Ajustes y devoluciones', de('ajustes'))
  return grupos
}
