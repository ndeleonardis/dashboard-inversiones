// T5 del resumen de tarjeta: cada lector con el texto de su PDF de prueba (T2).
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { textoDelPdf } from '../../datos/pdf.ts'
import { cuadrar } from './cuadrar.ts'
import { reconocer } from './reconocer.ts'
import type { LineaDelResumen, Pieza } from './resumen.ts'

const HOY = '2026-12-14'
const pdfjsDeNode = () => import('pdfjs-dist/legacy/build/pdf.mjs')

async function paginasDe(nombre: string): Promise<Pieza[][]> {
  const leido = await textoDelPdf(readFileSync(`tests/fixtures/resumenes/${nombre}`), pdfjsDeNode)
  if (!leido.ok) throw new Error(leido.motivo)
  return leido.paginas
}

async function leer(nombre: string) {
  const resultado = reconocer(await paginasDe(nombre), HOY)
  if (!resultado.ok) throw new Error(resultado.motivo)
  return resultado.resumen
}

/** Una línea como fila corta para comparar: sección, fecha, descripción, tarjeta, cuota, centavos y moneda. */
const fila = (linea: LineaDelResumen) => [
  linea.seccion,
  linea.fecha,
  linea.descripcion,
  linea.tarjeta,
  linea.cuota ? `${linea.cuota.numero}/${linea.cuota.de}` : null,
  linea.centavos,
  linea.moneda,
]

describe('lector de Santander', () => {
  it('lee fechas, líneas con su monto (no el de la fila de al lado), tarjetas, cuotas y totales (C175, C185)', async () => {
    const resumen = await leer('santander.pdf')
    expect(resumen.formato).toBe('santander')
    expect(resumen.cierre).toBe('2026-11-26')
    expect(resumen.vencimiento).toBe('2026-12-09')
    expect(resumen.totales).toEqual({ ARS: 10500000n, USD: 1200n })
    expect(resumen.lineas.map(fila)).toEqual([
      ['saldo_anterior', '2026-11-13', 'Saldo anterior', null, null, 9612000n, 'ARS'],
      ['pagos', null, 'Su pago en pesos', null, null, -9612000n, 'ARS'],
      ['consumos', '2026-06-02', 'Libreria del Puerto', 'terminada en 3013', '6/6', 4000000n, 'ARS'],
      ['consumos', '2026-10-01', 'Club Atletico Ficticio', 'terminada en 3013', '2/12', 5530050n, 'ARS'],
      ['consumos', '2026-11-20', 'Servicio Nube Ejemplo', 'terminada en 3013', null, 1200n, 'USD'],
      ['consumos', '2026-11-15', 'Panaderia La Espiga', 'terminada en 4521', null, 845025n, 'ARS'],
      ['impuestos', '2026-11-26', 'Impuesto de sellos $', null, null, 124925n, 'ARS'],
    ])
    expect(cuadrar(resumen)).toEqual({ ok: true })
  })
})

describe('lector de ICBC', () => {
  it('lee cada línea una vez aunque esté dibujada dos veces, y cada monto en la columna de su moneda (C175, C185)', async () => {
    const resumen = await leer('icbc.pdf')
    expect(resumen.formato).toBe('icbc')
    expect(resumen.cierre).toBe('2026-11-26')
    expect(resumen.vencimiento).toBe('2026-12-10')
    expect(resumen.totales).toEqual({ ARS: 6034952n, USD: 300n })
    expect(resumen.lineas.map(fila)).toEqual([
      ['saldo_anterior', null, 'SALDO ANTERIOR', null, null, 51203407n, 'ARS'],
      ['saldo_anterior', null, 'SALDO ANTERIOR', null, null, 250n, 'USD'],
      ['pagos', '2026-11-11', 'SU PAGO EN PESOS', null, null, -51203407n, 'ARS'],
      ['pagos', '2026-11-11', 'SU PAGO EN USD', null, null, -250n, 'USD'],
      ['consumos', '2026-06-08', 'LIBRERIA DEL PUERTO', 'terminada en 1111', '6/9', 3000000n, 'ARS'],
      ['consumos', '2026-06-14', 'FERRETERIA EJEMPLO', 'terminada en 1111', '6/12', 1250050n, 'ARS'],
      ['consumos', '2026-11-07', 'STREAMING FICTICIO', 'terminada en 1111', null, 999900n, 'ARS'],
      ['consumos', '2026-11-26', 'NUBE EJEMPLO USD 3,00', 'terminada en 1111', null, 300n, 'USD'],
      ['consumos', '2026-11-20', 'KIOSCO LA ESQUINA', 'terminada en 2222', null, 450025n, 'ARS'],
      ['impuestos', '2026-11-26', 'IIBB PERCEP-CABA 2,00%( 9999,00)', null, null, 19998n, 'ARS'],
      ['impuestos', '2026-11-26', 'IVA RG 4240 21%( 9999,00)', null, null, 209979n, 'ARS'],
      ['impuestos', '2026-11-26', 'DB.RG 5617 30% ( 3500,00 )', null, null, 105000n, 'ARS'],
    ])
    expect(cuadrar(resumen)).toEqual({ ok: true })
  })
})

describe('lector de Mercado Pago', () => {
  it('deduce los años con el cierre y toma el total del bloque Consolidado (C175)', async () => {
    const resumen = await leer('mercado-pago.pdf')
    expect(resumen.formato).toBe('mercado_pago')
    expect(resumen.cierre).toBe('2026-12-05')
    expect(resumen.vencimiento).toBe('2026-12-10')
    expect(resumen.totales).toEqual({ ARS: 8801640n, USD: 500n })
    expect(resumen.lineas.map(fila)).toEqual([
      ['saldo_anterior', '2026-11-05', 'Total a pagar del periodo anterior', null, null, 7025010n, 'ARS'],
      ['pagos', '2026-11-06', 'Pago de tarjeta', null, null, -7025010n, 'ARS'],
      ['consumos', '2026-06-21', 'MERPAGO*LIBRERIA', 'tarjeta virtual', '6/6', 750000n, 'ARS'],
      ['consumos', '2026-07-19', 'MERPAGO*JUGUETERIA', 'tarjeta virtual', '5/6', 1250000n, 'ARS'],
      ['consumos', '2026-11-22', 'MERPAGO*ESTACION', 'tarjeta virtual', null, 4500000n, 'ARS'],
      ['consumos', '2026-12-03', 'MERPAGO*MERCADO', 'tarjeta virtual', null, 2000000n, 'ARS'],
      ['consumos', '2026-12-04', 'APP DE EJEMPLO', 'tarjeta virtual', null, 500n, 'USD'],
      ['impuestos', '2026-12-05', 'Impuesto al sello Córdoba', null, null, 301640n, 'ARS'],
    ])
    expect(cuadrar(resumen)).toEqual({ ok: true })
  })
})

describe('reconocer el formato', () => {
  it('un PDF de otro banco no se reconoce (C178)', async () => {
    expect(reconocer(await paginasDe('otro-banco.pdf'), HOY)).toEqual({ ok: false, motivo: 'no_reconocido' })
  })

  it('el resumen no tiene nada del titular: ni nombre, ni domicilio, ni cuenta (C180)', async () => {
    for (const nombre of ['santander.pdf', 'icbc.pdf', 'mercado-pago.pdf']) {
      const resumen = await leer(nombre)
      expect(Object.keys(resumen).sort()).toEqual(['cierre', 'formato', 'lineas', 'totales', 'vencimiento'])
      const todo = JSON.stringify(resumen, (_clave, valor) => (typeof valor === 'bigint' ? String(valor) : valor))
      for (const dato of ['Ana', 'ANA', 'LUIS', 'Calle Falsa', '0000000001', '00000000001', 'CUIL', 'DNI']) {
        expect(todo, `${nombre}: ${dato}`).not.toContain(dato)
      }
    }
  })

  it('un resumen reconocido al que le falta el vencimiento no se lee a medias', async () => {
    const paginas = (await paginasDe('mercado-pago.pdf')).map((piezas) =>
      piezas.filter((pieza) => pieza.texto !== 'Fecha de vencimiento'),
    )
    const resultado = reconocer(paginas, HOY)
    expect(resultado).toEqual({ ok: false, motivo: 'no_se_lee', formato: 'mercado_pago', error: 'No encuentro el vencimiento' })
  })
})
