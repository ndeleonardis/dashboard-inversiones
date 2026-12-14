// Lee los montos y las fechas tal como los escribe cada banco en el resumen de
// la tarjeta. Los montos salen en centavos enteros con signo, así se suman sin
// errores de coma flotante. Lo que no se entiende es un error, nunca cero: un
// resumen que se lee mal no tiene que cuadrar por casualidad.
import { dosDigitos } from '../formato.ts'
import type { Moneda } from '../moneda.ts'

export type MontoLeido = { ok: true; centavos: bigint; moneda: Moneda | null } | { ok: false; error: string }
export type FechaLeida = { ok: true; fecha: string } | { ok: false; error: string }

// Siempre con dos decimales: "$ 254.871" (sin coma) no es un monto entero, es
// un monto al que se le perdieron los centavos.
const NUMERO = /^(\d{1,3}(?:\.\d{3})+|\d+),(\d{2})$/
const SIGNOS: ReadonlyArray<[RegExp, Moneda]> = [
  [/^(?:U\$S|US\$|U\$D|USD)\s*/, 'USD'],
  [/^\$\s*/, 'ARS'],
]
const PALABRAS: ReadonlyArray<[RegExp, Moneda]> = [
  [/\s+(?:dólares|dolares)$/, 'USD'],
  [/\s+pesos$/, 'ARS'],
]

export function leerMonto(texto: string): MontoLeido {
  const error: MontoLeido = { ok: false, error: `No se entiende el monto: ${texto.trim()}` }
  let resto = texto.trim().replace(/\s+/g, ' ')
  let negativo = false
  let moneda: Moneda | null = null

  if (resto.startsWith('menos ')) {
    negativo = true
    resto = resto.slice('menos '.length)
  } else if (resto.startsWith('-')) {
    negativo = true
    resto = resto.slice(1)
  }
  if (resto.endsWith('-')) {
    if (negativo) return error
    negativo = true
    resto = resto.slice(0, -1)
  }
  for (const [signo, suya] of SIGNOS) {
    if (signo.test(resto)) {
      moneda = suya
      resto = resto.replace(signo, '')
      break
    }
  }
  for (const [palabra, suya] of PALABRAS) {
    if (palabra.test(resto)) {
      if (moneda !== null) return error
      moneda = suya
      resto = resto.replace(palabra, '')
      break
    }
  }

  const partes = NUMERO.exec(resto)
  if (!partes) return error
  const [, entera = '', decimales = ''] = partes
  const centavos = BigInt(entera.replace(/\./g, '')) * 100n + BigInt(decimales)
  return { ok: true, centavos: negativo ? -centavos : centavos, moneda }
}

const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']
const NOMBRES = [
  'enero',
  'febrero',
  'marzo',
  'abril',
  'mayo',
  'junio',
  'julio',
  'agosto',
  'septiembre',
  'octubre',
  'noviembre',
  'diciembre',
]

const CON_NUMEROS = /^(\d{1,2})[./](\d{1,2})[./](\d{2}|\d{4})$/
const CON_MES = /^(\d{1,2})(?:\s+de\s+|\s+|\/)([a-záéíóú]+)(?:\s+(?:de\s+)?(\d{2}|\d{4}))?$/i

/**
 * Para una fecha sin año: `hasta` es la última fecha posible (un consumo no
 * es posterior al cierre) y `desde` la primera (el vencimiento no es anterior
 * al cierre). El año sale de esa fecha y, si no entra, es el de al lado.
 */
export type ReferenciaDelAnio = { hasta?: string; desde?: string }

function numeroDeMes(nombre: string): number | null {
  const minuscula = nombre.toLowerCase()
  const completo = NOMBRES.indexOf(minuscula)
  if (completo >= 0) return completo + 1
  const abreviado = MESES.indexOf(minuscula)
  if (abreviado >= 0) return abreviado + 1
  if (minuscula === 'set' || minuscula === 'setiembre') return 9
  return null
}

function existe(anio: number, mes: number, dia: number): boolean {
  const fecha = new Date(Date.UTC(anio, mes - 1, dia))
  return fecha.getUTCFullYear() === anio && fecha.getUTCMonth() === mes - 1 && fecha.getUTCDate() === dia
}

const comoTexto = (anio: number, mes: number, dia: number) => `${anio}-${dosDigitos(mes)}-${dosDigitos(dia)}`

export function leerFecha(texto: string, referencia: ReferenciaDelAnio = {}): FechaLeida {
  const limpio = texto.trim().replace(/\s+/g, ' ')
  const error: FechaLeida = { ok: false, error: `No se entiende la fecha: ${limpio}` }

  let dia: number
  let mes: number | null
  let anioEscrito: string | undefined
  const conNumeros = CON_NUMEROS.exec(limpio)
  const conMes = conNumeros ? null : CON_MES.exec(limpio)
  if (conNumeros) {
    dia = Number(conNumeros[1])
    mes = Number(conNumeros[2])
    anioEscrito = conNumeros[3]
  } else if (conMes) {
    dia = Number(conMes[1])
    mes = numeroDeMes(conMes[2] ?? '')
    anioEscrito = conMes[3]
  } else {
    return error
  }
  if (mes === null || mes < 1 || mes > 12) return error

  if (anioEscrito !== undefined) {
    const anio = anioEscrito.length === 2 ? 2000 + Number(anioEscrito) : Number(anioEscrito)
    return existe(anio, mes, dia) ? { ok: true, fecha: comoTexto(anio, mes, dia) } : error
  }

  const base = referencia.hasta ?? referencia.desde
  if (base === undefined) return { ok: false, error: `Falta el año de la fecha: ${limpio}` }
  let anio = Number(base.slice(0, 4))
  const candidata = () => comoTexto(anio, mes, dia)
  if (referencia.hasta !== undefined && candidata() > referencia.hasta) anio -= 1
  if (referencia.desde !== undefined && candidata() < referencia.desde) anio += 1
  return existe(anio, mes, dia) ? { ok: true, fecha: candidata() } : error
}
