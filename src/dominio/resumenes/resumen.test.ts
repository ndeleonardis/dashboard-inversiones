import { describe, expect, it } from 'vitest'
import { resumenParaGuardar, type ResumenLeido } from './resumen.ts'

const RESUMEN: ResumenLeido = {
  formato: 'icbc',
  cierre: '2026-11-26',
  vencimiento: '2026-12-09',
  lineas: [
    {
      seccion: 'consumos',
      fecha: '2026-11-10',
      descripcion: 'COMERCIO DE EJEMPLO',
      tarjeta: 'terminada en 1111',
      cuota: { numero: 2, de: 12 },
      centavos: 10000000n,
      moneda: 'ARS',
    },
    { seccion: 'ajustes', fecha: null, descripcion: 'DEVOLUCION', tarjeta: null, cuota: null, centavos: -5n, moneda: 'ARS' },
  ],
  totales: { ARS: 9999995n, USD: 0n },
}

describe('el resumen como lo recibe la base', () => {
  it('manda los montos como texto exacto, con signo, y la cuota en dos números', () => {
    expect(resumenParaGuardar(RESUMEN)).toEqual({
      formato: 'icbc',
      cierre: '2026-11-26',
      vencimiento: '2026-12-09',
      totales: { ARS: '99999.95', USD: '0.00' },
      lineas: [
        {
          seccion: 'consumos',
          fecha: '2026-11-10',
          descripcion: 'COMERCIO DE EJEMPLO',
          tarjeta: 'terminada en 1111',
          cuota_numero: 2,
          cuota_de: 12,
          monto: '100000.00',
          moneda: 'ARS',
        },
        {
          seccion: 'ajustes',
          fecha: null,
          descripcion: 'DEVOLUCION',
          tarjeta: null,
          cuota_numero: null,
          cuota_de: null,
          monto: '-0.05',
          moneda: 'ARS',
        },
      ],
    })
  })

  it('se puede pasar a JSON, sin BigInt adentro', () => {
    expect(() => JSON.stringify(resumenParaGuardar(RESUMEN))).not.toThrow()
  })
})
