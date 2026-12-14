// El resumen de una tarjeta tal como lo devuelve cualquier lector, sin nada
// del banco: la base y las pantallas solo conocen esta forma (C191). Los montos
// van en centavos enteros con signo; las devoluciones y el pago son negativos.
import { MONEDAS, type Moneda } from '../moneda.ts'

/** Un pedazo de texto del PDF y dónde está dibujado, en puntos desde abajo a la izquierda. */
export type Pieza = { texto: string; x: number; y: number }

export const FORMATOS = ['santander', 'icbc', 'mercado_pago'] as const
export type Formato = (typeof FORMATOS)[number]

/** El nombre de cada formato para las pantallas (C178). */
export const NOMBRE_DE_FORMATO: Record<Formato, string> = {
  santander: 'Visa de Santander',
  icbc: 'Visa de ICBC',
  mercado_pago: 'Mercado Pago',
}

export const SECCIONES = ['saldo_anterior', 'pagos', 'consumos', 'impuestos', 'ajustes'] as const
export type Seccion = (typeof SECCIONES)[number]

export type LineaDelResumen = {
  seccion: Seccion
  /** "AAAA-MM-DD". Algunas líneas, como el pago en Santander, no traen fecha. */
  fecha: string | null
  descripcion: string
  /** Qué tarjeta del resumen hizo el consumo, sin el titular: "terminada en 3013". */
  tarjeta: string | null
  /** La cuota de una compra en cuotas: 2 de 12. */
  cuota: { numero: number; de: number } | null
  centavos: bigint
  moneda: Moneda
}

export type ResumenLeido = {
  formato: Formato
  cierre: string
  vencimiento: string
  lineas: LineaDelResumen[]
  /** El total a pagar de cada moneda, como lo dice el resumen. Puede ser cero o a favor. */
  totales: Record<Moneda, bigint>
}

/** Centavos como texto decimal exacto, como los guarda la base: -123456n → "-1234.56". */
export function centavosATexto(centavos: bigint): string {
  const signo = centavos < 0n ? '-' : ''
  const absoluto = centavos < 0n ? -centavos : centavos
  return `${signo}${absoluto / 100n}.${String(absoluto % 100n).padStart(2, '0')}`
}

/** La suma exacta de las líneas de cada moneda. Pesos y dólares nunca se mezclan (regla 2). */
export function sumaPorMoneda(lineas: Pick<LineaDelResumen, 'centavos' | 'moneda'>[]): Record<Moneda, bigint> {
  const suma = Object.fromEntries(MONEDAS.map((moneda) => [moneda, 0n])) as Record<Moneda, bigint>
  for (const linea of lineas) suma[linea.moneda] += linea.centavos
  return suma
}

/** Una línea como la recibe guardar_resumen_tarjeta: el monto en texto exacto. */
export type LineaParaGuardar = Omit<LineaDelResumen, 'cuota' | 'centavos'> & {
  cuota_numero: number | null
  cuota_de: number | null
  monto: string
}

/** El resumen como lo recibe guardar_resumen_tarjeta. Sin BigInt, para que viaje en JSON. */
export type ResumenParaGuardar = Omit<ResumenLeido, 'lineas' | 'totales'> & {
  lineas: LineaParaGuardar[]
  totales: Record<Moneda, string>
}

export function resumenParaGuardar({ formato, cierre, vencimiento, lineas, totales }: ResumenLeido): ResumenParaGuardar {
  return {
    formato,
    cierre,
    vencimiento,
    totales: Object.fromEntries(MONEDAS.map((moneda) => [moneda, centavosATexto(totales[moneda])])) as Record<Moneda, string>,
    lineas: lineas.map(({ cuota, centavos, ...linea }) => ({
      ...linea,
      cuota_numero: cuota?.numero ?? null,
      cuota_de: cuota?.de ?? null,
      monto: centavosATexto(centavos),
    })),
  }
}
