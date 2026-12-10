import { describe, expect, it } from 'vitest'
import {
  formatearCantidad,
  formatearDiaYMes,
  formatearFecha,
  formatearMes,
  formatearMomento,
  formatearMonto,
  formatearParte,
  formatearPorcentaje,
  formatearPrecio,
  formatearPrecioDeInversion,
  formatearVariacion,
} from './formato.ts'
import { MONEDAS } from './moneda.ts'

// Intl separa el símbolo del número con un espacio duro (U+00A0).
const sinEspacioDuro = (texto: string) => texto.replace(/ /g, ' ')

describe('montos (C24)', () => {
  it('los pesos salen como $ 25.291,50', () => {
    expect(sinEspacioDuro(formatearMonto(25291.5, 'ARS'))).toBe('$ 25.291,50')
  })

  it('los dólares salen como US$ 25.291,50', () => {
    expect(sinEspacioDuro(formatearMonto(25291.5, 'USD'))).toBe('US$ 25.291,50')
  })

  it('acepta el monto como texto, como lo puede devolver la base', () => {
    expect(sinEspacioDuro(formatearMonto('2250.0000000000000000', 'ARS'))).toBe('$ 2.250,00')
  })

  it('cada moneda se ve distinta y siempre con su símbolo', () => {
    const textos = MONEDAS.map((moneda) => sinEspacioDuro(formatearMonto(0, moneda)))
    expect(textos).toEqual(['$ 0,00', 'US$ 0,00'])
  })

  it('un monto negativo lleva el signo', () => {
    expect(sinEspacioDuro(formatearMonto(-1234, 'ARS'))).toBe('-$ 1.234,00')
  })
})

describe('precios unitarios', () => {
  it('muestran los decimales que tienen, hasta 8, sin redondear a centavos', () => {
    expect(sinEspacioDuro(formatearPrecio('0.00012345', 'USD'))).toBe('US$ 0,00012345')
    expect(sinEspacioDuro(formatearPrecio('12.345678', 'ARS'))).toBe('$ 12,345678')
  })

  it('con menos de 2 decimales salen como un monto', () => {
    expect(sinEspacioDuro(formatearPrecio('1500', 'ARS'))).toBe('$ 1.500,00')
    expect(sinEspacioDuro(formatearPrecio('102.5', 'USD'))).toBe('US$ 102,50')
  })
})

describe('precios de Inversiones (C139, C140)', () => {
  it('un precio promedio sale con centavos, no con todos los decimales de la división', () => {
    expect(sinEspacioDuro(formatearPrecioDeInversion('93.3333333333333333', 'ARS', 'CEDEAR'))).toBe('$ 93,33')
    expect(sinEspacioDuro(formatearPrecioDeInversion('102.5', 'USD', 'ON'))).toBe('US$ 102,50')
  })

  it('el valor de una cuotaparte sale con 4 decimales, que es como se lee', () => {
    expect(sinEspacioDuro(formatearPrecioDeInversion('1.09', 'USD', 'FCI'))).toBe('US$ 1,0900')
    expect(sinEspacioDuro(formatearPrecioDeInversion('1.10204', 'USD', 'FCI'))).toBe('US$ 1,1020')
  })

  it('un precio de menos de una unidad no se redondea a cero', () => {
    expect(sinEspacioDuro(formatearPrecioDeInversion('0.00012345', 'USD', 'CRIPTO'))).toBe('US$ 0,00012345')
  })
})

describe('la parte de cada categoría en el reparto (C90, C97)', () => {
  it('sale sin signo y sin decimales', () => {
    expect(formatearParte(0.38)).toBe('38%')
    expect(formatearParte(0.384)).toBe('38%')
    expect(formatearParte(1)).toBe('100%')
  })

  it('una parte de menos del 1% no dice 0% ni 1%', () => {
    expect(formatearParte(0.004)).toBe('menos de 1%')
    expect(formatearParte(0.005)).toBe('menos de 1%')
    expect(formatearParte(0.0099)).toBe('menos de 1%')
  })

  it('desde el 1% se escribe el número', () => {
    expect(formatearParte(0.01)).toBe('1%')
  })

  it('una parte de más del 99% que no es todo el mes no dice 100% (C97)', () => {
    expect(formatearParte(0.995)).toBe('más de 99%')
    expect(formatearParte(0.999)).toBe('más de 99%')
    expect(formatearParte(0.994)).toBe('99%')
    expect(formatearParte(1)).toBe('100%')
  })
})

describe('rendimiento (C42)', () => {
  it('el porcentaje sale de una fracción, con signo y hasta un decimal', () => {
    expect(formatearPorcentaje(0.125)).toBe('+12,5%')
    expect(formatearPorcentaje('-0.1')).toBe('-10%')
    expect(formatearPorcentaje('0.39394')).toBe('+39,4%')
    expect(formatearPorcentaje(0)).toBe('0%')
  })

  it('la variación es un monto con su moneda y con signo', () => {
    expect(sinEspacioDuro(formatearVariacion('97297.5', 'ARS'))).toBe('+$ 97.297,50')
    expect(sinEspacioDuro(formatearVariacion(-21, 'USD'))).toBe('-US$ 21,00')
    expect(sinEspacioDuro(formatearVariacion(0, 'ARS'))).toBe('$ 0,00')
  })
})

describe('cantidades', () => {
  it('usan punto de miles y coma decimal, sin ceros de más', () => {
    expect(formatearCantidad(1234.5)).toBe('1.234,5')
    expect(formatearCantidad('15.00000000')).toBe('15')
    expect(formatearCantidad('0.05')).toBe('0,05')
  })

  it('muestran hasta 8 decimales, como guarda la base', () => {
    expect(formatearCantidad('0.12345678')).toBe('0,12345678')
  })
})

describe('fechas', () => {
  it('una fecha sale como día, mes y año', () => {
    expect(formatearFecha('2026-03-01')).toBe('01/03/2026')
  })

  it('la fecha de un valor sale como día y mes', () => {
    expect(formatearDiaYMes('2026-11-02')).toBe('02/11')
  })

  it('un mes sale con su nombre', () => {
    expect(formatearMes('2026-10-01')).toBe('octubre de 2026')
  })

  it('un momento sale con fecha y hora local', () => {
    const momento = new Date(2026, 9, 26, 18, 5).toISOString()
    expect(formatearMomento(momento)).toBe('26/10/2026 18:05')
  })
})
