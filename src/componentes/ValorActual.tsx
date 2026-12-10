// Lo que vale hoy una posición o un total, con la fecha del valor (C34). Sin
// precio dice "Sin precio" y nunca $ 0 (C37, regla 5): por eso el valor puede
// ser null acá, y en Monto no.
import { estaDesactualizado, hoy } from '../dominio/fechas.ts'
import { formatearDiaYMes, formatearFecha } from '../dominio/formato.ts'
import type { Moneda } from '../dominio/moneda.ts'
import { Monto } from './Monto.tsx'

type PropsValorActual = {
  valor: number | string | null
  moneda: Moneda
  /** La fecha del valor. Un total no tiene una sola fecha, y va null. */
  fecha: string | null
  /** En un total, cuántos instrumentos no tienen precio (C41). */
  sinPrecio?: number
  reloj?: Date
}

/**
 * "Valor al 02/11", o "al 02/11" junto a un precio (C34). Un valor de otro año
 * lleva el año, así un fondo que dejó de publicar no parece de ayer. Uno de
 * más de 7 días se marca como desactualizado (C38).
 */
export function FechaDelValor({ fecha, prefijo, reloj }: { fecha: string; prefijo: string; reloj?: Date | undefined }) {
  return (
    <span className="valor-fecha">
      {prefijo} {fecha.slice(0, 4) === hoy(reloj).slice(0, 4) ? formatearDiaYMes(fecha) : formatearFecha(fecha)}
      {estaDesactualizado(fecha, reloj) && <span className="valor-desactualizado"> · desactualizado</span>}
    </span>
  )
}

export function ValorActual({ valor, moneda, fecha, sinPrecio = 0, reloj }: PropsValorActual) {
  return (
    <span className="valor-actual">
      {valor === null ? <span className="sin-precio">Sin precio</span> : <Monto valor={valor} moneda={moneda} />}
      {valor !== null && fecha !== null && <FechaDelValor fecha={fecha} prefijo="Valor al" reloj={reloj} />}
      {sinPrecio > 0 && (
        <span className="valor-parcial">
          Parcial: {sinPrecio} {sinPrecio === 1 ? 'instrumento' : 'instrumentos'} sin precio
        </span>
      )}
    </span>
  )
}
