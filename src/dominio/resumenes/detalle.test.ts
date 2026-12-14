import { describe, expect, it } from 'vitest'
import { aCentavos, detalleDeMoneda, type LineaGuardada } from './detalle.ts'

let orden = 0
function linea(cambios: Partial<LineaGuardada>): LineaGuardada {
  orden += 1
  return {
    orden,
    seccion: 'consumos',
    fecha: '2026-11-10',
    descripcion: 'COMERCIO',
    tarjeta: null,
    cuota_numero: null,
    cuota_de: null,
    monto: 0,
    moneda: 'ARS',
    ...cambios,
  }
}

const titulos = (lineas: LineaGuardada[]) =>
  detalleDeMoneda(lineas, 'ARS').map((grupo) => [grupo.titulo, grupo.lineas.map((l) => l.descripcion), grupo.subtotal])

describe('el detalle de una moneda del resumen', () => {
  it('pasa el monto de la base a centavos exactos', () => {
    expect(aCentavos(55300.5)).toBe(5530050n)
    expect(aCentavos('-0.05')).toBe(-5n)
    expect(aCentavos(0.1 + 0.2)).toBe(30n)
    expect(aCentavos('105000.00')).toBe(10500000n)
  })

  it('con el anterior pagado no muestra el saldo ni el pago (C184)', () => {
    const lineas = [
      linea({ seccion: 'saldo_anterior', fecha: null, descripcion: 'SALDO ANTERIOR', monto: 500 }),
      linea({ seccion: 'pagos', descripcion: 'SU PAGO', monto: -500 }),
      linea({ descripcion: 'KIOSCO', monto: 10 }),
    ]
    expect(titulos(lineas)).toEqual([['Consumos', ['KIOSCO'], 1000n]])
  })

  it('con algo sin pagar, el saldo y el pago son una línea más del total (C184)', () => {
    const lineas = [
      linea({ seccion: 'saldo_anterior', fecha: null, descripcion: 'SALDO ANTERIOR', monto: 500 }),
      linea({ seccion: 'pagos', descripcion: 'SU PAGO', monto: -400 }),
      linea({ descripcion: 'KIOSCO', monto: 10 }),
    ]
    expect(titulos(lineas)).toEqual([
      ['Saldo anterior y pagos', ['SALDO ANTERIOR', 'SU PAGO'], 10000n],
      ['Consumos', ['KIOSCO'], 1000n],
    ])
  })

  it('agrupa los consumos por tarjeta con su subtotal, y después impuestos y ajustes (C185)', () => {
    const lineas = [
      linea({ descripcion: 'KIOSCO', tarjeta: 'terminada en 2222', monto: 450.25 }),
      linea({ descripcion: 'CLUB', tarjeta: 'terminada en 1111', monto: 5500 }),
      linea({ seccion: 'ajustes', descripcion: 'DEVOLUCION', monto: -75 }),
      linea({ seccion: 'impuestos', descripcion: 'SELLOS', monto: 125 }),
      linea({ descripcion: 'LIBRERIA', tarjeta: 'terminada en 1111', monto: 4000 }),
      linea({ descripcion: 'NUBE', tarjeta: 'terminada en 1111', monto: 12, moneda: 'USD' }),
    ]
    expect(titulos(lineas)).toEqual([
      ['Tarjeta terminada en 2222', ['KIOSCO'], 45025n],
      ['Tarjeta terminada en 1111', ['CLUB', 'LIBRERIA'], 950000n],
      ['Impuestos y cargos', ['SELLOS'], 12500n],
      ['Ajustes y devoluciones', ['DEVOLUCION'], -7500n],
    ])
    expect(detalleDeMoneda(lineas, 'USD').map((grupo) => grupo.titulo)).toEqual(['Tarjeta terminada en 1111'])
  })

  it('ordena por fecha, del más viejo al más nuevo, y las sin fecha primero (C186)', () => {
    const lineas = [
      linea({ descripcion: 'NOVIEMBRE', fecha: '2026-11-20' }),
      linea({ descripcion: 'JUNIO', fecha: '2026-06-02' }),
      linea({ descripcion: 'SIN FECHA', fecha: null }),
      linea({ descripcion: 'NOVIEMBRE TAMBIEN', fecha: '2026-11-20' }),
    ]
    expect(titulos(lineas)[0]![1]).toEqual(['SIN FECHA', 'JUNIO', 'NOVIEMBRE', 'NOVIEMBRE TAMBIEN'])
  })

  it('lo que se muestra suma el total de la moneda (C183)', () => {
    const lineas = [
      linea({ seccion: 'saldo_anterior', fecha: null, monto: 500 }),
      linea({ seccion: 'pagos', monto: -500 }),
      linea({ tarjeta: 'terminada en 1', monto: 100.1 }),
      linea({ tarjeta: 'terminada en 2', monto: 0.2 }),
      linea({ seccion: 'impuestos', monto: 3.03 }),
    ]
    const suma = detalleDeMoneda(lineas, 'ARS').reduce((total, grupo) => total + grupo.subtotal, 0n)
    expect(suma).toBe(10333n)
  })
})
