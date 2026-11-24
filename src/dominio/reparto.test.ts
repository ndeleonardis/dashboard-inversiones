import { describe, expect, it } from 'vitest'
import type { Moneda } from './moneda.ts'
import { monedaInicial, monedasDelMes, repartoDelMes } from './reparto.ts'

type Gasto = { tipo_gasto_id: string; monto: number | string; moneda: Moneda }

const nombres = new Map([
  ['comida', 'Comida'],
  ['nafta', 'Nafta'],
  ['servicios', 'Servicios'],
])

const gasto = (tipo_gasto_id: string, monto: number | string, moneda: Moneda = 'ARS'): Gasto => ({ tipo_gasto_id, monto, moneda })

describe('el reparto del mes por categoría (C90)', () => {
  it('suma cada categoría y las ordena de mayor a menor', () => {
    const gastos = [
      gasto('nafta', 100),
      gasto('comida', 300),
      gasto('servicios', 50),
      gasto('comida', 200),
      gasto('nafta', 200),
      gasto('servicios', 150),
    ]

    expect(repartoDelMes(gastos, 'ARS', nombres)).toEqual([
      { categoriaId: 'comida', nombre: 'Comida', total: '500.00', fraccion: 0.5 },
      { categoriaId: 'nafta', nombre: 'Nafta', total: '300.00', fraccion: 0.3 },
      { categoriaId: 'servicios', nombre: 'Servicios', total: '200.00', fraccion: 0.2 },
    ])
  })

  it('las fracciones suman 1', () => {
    const gastos = [gasto('comida', '333.33'), gasto('nafta', '333.33'), gasto('servicios', '333.34')]
    const total = repartoDelMes(gastos, 'ARS', nombres).reduce((suma, fila) => suma + fila.fraccion, 0)
    expect(total).toBeCloseTo(1, 10)
  })

  it('si dos categorías empatan, van por nombre', () => {
    const gastos = [gasto('servicios', 100), gasto('comida', 100), gasto('nafta', 100)]
    expect(repartoDelMes(gastos, 'ARS', nombres).map((fila) => fila.nombre)).toEqual(['Comida', 'Nafta', 'Servicios'])
  })

  it('con una sola categoría, la fracción es 1', () => {
    expect(repartoDelMes([gasto('comida', 80)], 'ARS', nombres)).toEqual([
      { categoriaId: 'comida', nombre: 'Comida', total: '80.00', fraccion: 1 },
    ])
  })

  it('sin gastos en esa moneda, no hay filas', () => {
    expect(repartoDelMes([gasto('comida', 80, 'USD')], 'ARS', nombres)).toEqual([])
    expect(repartoDelMes([], 'ARS', nombres)).toEqual([])
  })
})

describe('pesos y dólares nunca se suman (C91, regla 2)', () => {
  it('el reparto en pesos no incluye los gastos en dólares', () => {
    const enPesos = [gasto('comida', 500), gasto('nafta', 500)]
    const mezclado = [...enPesos, gasto('comida', 1000, 'USD')]

    expect(repartoDelMes(mezclado, 'ARS', nombres)).toEqual(repartoDelMes(enPesos, 'ARS', nombres))
    expect(repartoDelMes(mezclado, 'USD', nombres)).toEqual([
      { categoriaId: 'comida', nombre: 'Comida', total: '1000.00', fraccion: 1 },
    ])
  })
})

describe('las sumas son exactas', () => {
  it('0,10 más 0,20 da 0,30', () => {
    expect(repartoDelMes([gasto('comida', 0.1), gasto('comida', 0.2)], 'ARS', nombres)[0]?.total).toBe('0.30')
  })

  it('lee los montos como los devuelve la base, en texto y con ceros de más', () => {
    const gastos = [gasto('comida', '1500'), gasto('comida', '2250.0000000000000000'), gasto('comida', '0.05')]
    expect(repartoDelMes(gastos, 'ARS', nombres)[0]?.total).toBe('3750.05')
  })

  it('un monto de más de dos decimales es un error, no se redondea a escondidas', () => {
    expect(() => repartoDelMes([gasto('comida', '1.005')], 'ARS', nombres)).toThrow()
  })
})

describe('el nombre de la categoría (C96)', () => {
  it('sale de los nombres de hoy, así una categoría renombrada sale renombrada', () => {
    const renombrados = new Map([['comida', 'Súper']])
    expect(repartoDelMes([gasto('comida', 10)], 'ARS', renombrados)[0]?.nombre).toBe('Súper')
  })
})

describe('las monedas del mes y con cuál arranca el gráfico (C92)', () => {
  it('lista las monedas con gastos, pesos primero', () => {
    expect(monedasDelMes([gasto('comida', 1, 'USD'), gasto('comida', 1, 'ARS')])).toEqual(['ARS', 'USD'])
    expect(monedasDelMes([gasto('comida', 1, 'USD')])).toEqual(['USD'])
    expect(monedasDelMes([])).toEqual([])
  })

  it('arranca en pesos si hay pesos, y si no en dólares', () => {
    expect(monedaInicial(['ARS', 'USD'], null)).toBe('ARS')
    expect(monedaInicial(['USD'], null)).toBe('USD')
  })

  it('respeta la moneda pedida si el mes la tiene', () => {
    expect(monedaInicial(['ARS', 'USD'], 'USD')).toBe('USD')
  })

  it('ignora una moneda pedida que el mes no tiene, o que no existe', () => {
    expect(monedaInicial(['USD'], 'ARS')).toBe('USD')
    expect(monedaInicial(['ARS', 'USD'], 'EUR')).toBe('ARS')
  })

  it('sin gastos, no hay moneda', () => {
    expect(monedaInicial([], 'ARS')).toBeNull()
  })
})
