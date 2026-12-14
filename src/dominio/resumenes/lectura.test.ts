import { describe, expect, it } from 'vitest'
import { leerFecha, leerMonto } from './lectura.ts'

const centavos = (texto: string) => {
  const leido = leerMonto(texto)
  return leido.ok ? leido.centavos : leido.error
}
const moneda = (texto: string) => {
  const leido = leerMonto(texto)
  return leido.ok ? leido.moneda : leido.error
}

describe('leer los montos de un resumen', () => {
  it('lee el monto sin signo de moneda, en formato argentino', () => {
    expect(centavos('512.034,07')).toBe(51203407n)
    expect(centavos('1,99')).toBe(199n)
    expect(centavos('0,00')).toBe(0n)
    expect(centavos('12.345.678,90')).toBe(1234567890n)
  })

  it('lee los negativos de cada banco: con el menos al final, adelante del signo o en palabras', () => {
    expect(centavos('512.034,07-')).toBe(-51203407n)
    expect(centavos('1,99-')).toBe(-199n)
    expect(centavos('-$ 208.411,30')).toBe(-20841130n)
    expect(centavos('menos 96.120,00 pesos')).toBe(-9612000n)
  })

  it('lee el signo de moneda, pegado o separado, y en palabras', () => {
    expect(centavos('$ 96.120,00')).toBe(9612000n)
    expect(centavos('$54.300,25')).toBe(5430025n)
    expect(moneda('$ 96.120,00')).toBe('ARS')
    expect(moneda('-$ 208.411,30')).toBe('ARS')
    for (const texto of ['U$S 0,00', 'US$ 2,50', 'U$D 2,50', 'USD 2,50', '2,50 dólares', '2,50 dolares']) {
      expect(moneda(texto), texto).toBe('USD')
    }
    expect(moneda('96.120,00 pesos')).toBe('ARS')
    expect(moneda('512.034,07-')).toBeNull()
  })

  it('un monto sin centavos no se lee: el total de arriba de Mercado Pago pierde la coma', () => {
    expect(centavos('$ 254.871')).toBe('No se entiende el monto: $ 254.871')
    expect(centavos('US$ 0')).toBe('No se entiende el monto: US$ 0')
  })

  it('lo que no se entiende es un error, nunca cero', () => {
    for (const texto of ['', 'abc', '1.234.56', '12,3', '1,234', '12.34,56', '--1,00', '- $ 1,00 -', 'menos 1,00-']) {
      const leido = leerMonto(texto)
      expect(leido.ok, texto).toBe(false)
    }
  })
})

describe('leer las fechas de un resumen', () => {
  it('lee día, mes y año con punto o con barra', () => {
    expect(leerFecha('08.06.26')).toEqual({ ok: true, fecha: '2026-06-08' })
    expect(leerFecha('02/06/26')).toEqual({ ok: true, fecha: '2026-06-02' })
    expect(leerFecha('2/6/2026')).toEqual({ ok: true, fecha: '2026-06-02' })
  })

  it('lee el mes abreviado o con su nombre', () => {
    expect(leerFecha('10 Dic 26')).toEqual({ ok: true, fecha: '2026-12-10' })
    expect(leerFecha('26 nov 26')).toEqual({ ok: true, fecha: '2026-11-26' })
    expect(leerFecha('3 Ene 2027')).toEqual({ ok: true, fecha: '2027-01-03' })
  })

  it('una fecha sin año es del año del cierre, o del anterior si cae después del cierre', () => {
    expect(leerFecha('21/jun', { hasta: '2026-12-05' })).toEqual({ ok: true, fecha: '2026-06-21' })
    expect(leerFecha('3/dic', { hasta: '2026-12-05' })).toEqual({ ok: true, fecha: '2026-12-03' })
    expect(leerFecha('21/dic', { hasta: '2027-01-05' })).toEqual({ ok: true, fecha: '2026-12-21' })
    expect(leerFecha('21/dic', { hasta: '2026-12-05' })).toEqual({ ok: true, fecha: '2025-12-21' })
    expect(leerFecha('5 de diciembre', { hasta: '2026-12-14' })).toEqual({ ok: true, fecha: '2026-12-05' })
  })

  it('el vencimiento sin año es del año del cierre, o del siguiente si cae antes del cierre', () => {
    expect(leerFecha('10 de diciembre', { desde: '2026-12-05' })).toEqual({ ok: true, fecha: '2026-12-10' })
    expect(leerFecha('8 de enero', { desde: '2026-12-26' })).toEqual({ ok: true, fecha: '2027-01-08' })
    expect(leerFecha('11/ene', { desde: '2026-12-26' })).toEqual({ ok: true, fecha: '2027-01-11' })
  })

  it('una fecha sin año y sin referencia no se adivina', () => {
    expect(leerFecha('21/jun')).toEqual({ ok: false, error: 'Falta el año de la fecha: 21/jun' })
  })

  it('lo que no es una fecha es un error', () => {
    for (const texto of ['', '31/02/26', '32.01.26', '10 Foo 26', '1/13/26', 'Saldo anterior', '13/2026']) {
      expect(leerFecha(texto, { hasta: '2026-12-05' }).ok, texto).toBe(false)
    }
  })
})
