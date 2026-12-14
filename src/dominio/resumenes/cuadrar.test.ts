import { describe, expect, it } from 'vitest'
import { cuadrar, mensajeDeDiferencia } from './cuadrar.ts'
import { centavosATexto, type LineaDelResumen, type ResumenLeido } from './resumen.ts'

const linea = (centavos: bigint, moneda: 'ARS' | 'USD' = 'ARS', descripcion = 'Consumo'): LineaDelResumen => ({
  seccion: 'consumos',
  fecha: '2026-11-20',
  descripcion,
  tarjeta: null,
  cuota: null,
  centavos,
  moneda,
})

const resumen = (lineas: LineaDelResumen[], ars: bigint, usd = 0n): ResumenLeido => ({
  formato: 'icbc',
  cierre: '2026-11-26',
  vencimiento: '2026-12-10',
  lineas,
  totales: { ARS: ars, USD: usd },
})

// Lo mismo que el ejemplo de la spec: un saldo pagado, consumos e impuestos.
const lineasQueCuadran = [
  { ...linea(51203407n), seccion: 'saldo_anterior' as const },
  { ...linea(-51203407n), seccion: 'pagos' as const },
  linea(3000000n, 'ARS', 'Libreria del Puerto'),
  linea(999900n, 'ARS', 'Streaming ficticio'),
  { ...linea(19998n), seccion: 'impuestos' as const },
  linea(300n, 'USD'),
]

describe('cuadrar el resumen', () => {
  it('cuadra cuando las líneas de cada moneda suman su total al centavo', () => {
    expect(cuadrar(resumen(lineasQueCuadran, 4019898n, 300n))).toEqual({ ok: true })
  })

  it('con una línea contada dos veces no cuadra, y dice la diferencia exacta (C177)', () => {
    const repetida = [...lineasQueCuadran, linea(3000000n, 'ARS', 'Libreria del Puerto')]
    const resultado = cuadrar(resumen(repetida, 4019898n, 300n))
    expect(resultado).toEqual({ ok: false, diferencias: [{ moneda: 'ARS', suma: 7019898n, total: 4019898n }] })
    if (!resultado.ok) {
      expect(resultado.diferencias.map((d) => mensajeDeDiferencia(d).replace(/\u00a0/g, ' '))).toEqual([
        'Las líneas suman $ 70.198,98 y el resumen dice $ 40.198,98',
      ])
    }
  })

  it('un consumo en dólares no cambia el total en pesos (regla 2)', () => {
    const conDolares = [...lineasQueCuadran, linea(4019898n, 'USD')]
    const resultado = cuadrar(resumen(conDolares, 4019898n, 300n))
    expect(resultado.ok).toBe(false)
    if (!resultado.ok) expect(resultado.diferencias.map((d) => d.moneda)).toEqual(['USD'])
  })

  it('un resumen sin líneas en una moneda cuadra si su total es cero', () => {
    expect(cuadrar(resumen([linea(100n)], 100n, 0n))).toEqual({ ok: true })
    expect(cuadrar(resumen([linea(100n)], 100n, 5n)).ok).toBe(false)
  })

  it('un resumen sin ninguna línea no cuadra aunque los totales sean cero: no se leyó nada', () => {
    expect(cuadrar(resumen([], 0n, 0n))).toEqual({ ok: false, diferencias: [], sinLineas: true })
  })
})

describe('centavos como texto exacto', () => {
  it('escribe el signo y los dos decimales', () => {
    expect(centavosATexto(123456n)).toBe('1234.56')
    expect(centavosATexto(-5n)).toBe('-0.05')
    expect(centavosATexto(0n)).toBe('0.00')
  })
})
