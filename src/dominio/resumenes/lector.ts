// Lo que tiene cada lector de un formato de resumen, y las piezas que
// comparten. Sumar un banco es sumar un lector que devuelva el resumen neutro
// (C191): la base y las pantallas no cambian.
import { leerFecha, leerMonto, type ReferenciaDelAnio } from './lectura.ts'
import type { Formato, LineaDelResumen, Pieza, ResumenLeido } from './resumen.ts'

export type Lectura = { ok: true; resumen: ResumenLeido } | { ok: false; error: string }

export type Lector = {
  formato: Formato
  /** Si el texto es de este formato, por los títulos que solo tiene ese banco. */
  reconoce: (paginas: Pieza[][]) => boolean
  /** `hoy` es el día en que se sube: algunos resúmenes no dicen el año del cierre. */
  leer: (paginas: Pieza[][], hoy: string) => Lectura
}

export const tiene = (paginas: Pieza[][], ...textos: string[]) =>
  textos.every((texto) => paginas.some((piezas) => piezas.some((pieza) => pieza.texto === texto)))

/** Una fecha con día, mes y año, o null. */
export function fechaCompleta(texto: string): string | null {
  const leida = leerFecha(texto)
  return leida.ok ? leida.fecha : null
}

/** Una fecha sin año, deducido con la referencia, o null. */
export function fechaSinAnio(texto: string, referencia: ReferenciaDelAnio): string | null {
  const leida = leerFecha(texto, referencia)
  return leida.ok ? leida.fecha : null
}

export function monto(texto: string) {
  const leido = leerMonto(texto)
  return leido.ok ? leido : null
}

const CUOTA = /^(?:C\.)?(\d{1,2})(?:\/| de )(\d{1,2})$/

/** "6 de 6" o "C.06/09". */
export function cuota(texto: string): LineaDelResumen['cuota'] {
  const partes = CUOTA.exec(texto)
  return partes ? { numero: Number(partes[1]), de: Number(partes[2]) } : null
}

/** Las piezas de una página agrupadas en filas, de arriba abajo y de izquierda a derecha. */
export function filas(piezas: Pieza[], tolerancia = 2): Pieza[][] {
  const ordenadas = [...piezas].sort((a, b) => b.y - a.y || a.x - b.x)
  const resultado: Pieza[][] = []
  let fila: Pieza[] = []
  for (const pieza of ordenadas) {
    if (fila.length > 0 && Math.abs(fila[0]!.y - pieza.y) > tolerancia) {
      resultado.push(fila)
      fila = []
    }
    fila.push(pieza)
  }
  if (fila.length > 0) resultado.push(fila)
  return resultado.map((enFila) => enFila.sort((a, b) => a.x - b.x))
}
