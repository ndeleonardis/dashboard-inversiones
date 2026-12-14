// T4 del resumen de tarjeta. Se prueba con los PDFs de prueba (T2) y con la
// versión de pdf.js para Node; en el navegador se carga la otra, con su worker.
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { descartarRepetidas, textoDelPdf, type Pieza } from './pdf.ts'

const pdfjsDeNode = () => import('pdfjs-dist/legacy/build/pdf.mjs')
const leer = (nombre: string) => textoDelPdf(readFileSync(`tests/fixtures/resumenes/${nombre}`), pdfjsDeNode)

const textos = (paginas: Pieza[][]) => paginas.flat().map((pieza) => pieza.texto)

describe('sacar el texto del PDF', () => {
  it('devuelve las piezas de cada página en el orden del archivo, sin piezas vacías', async () => {
    const leido = await leer('mercado-pago.pdf')
    if (!leido.ok) throw new Error(leido.motivo)
    expect(leido.paginas).toHaveLength(3)
    const piezas = textos(leido.paginas)
    expect(piezas.slice(0, 3)).toEqual(['Tarjeta de crédito', '¡Hola, Ana!', 'Este es tu resumen de diciembre'])
    expect(piezas.every((texto) => texto.trim() !== '')).toBe(true)
  })

  it('en Santander cada monto queda después de su consumo, aunque esté dibujado en otra fila', async () => {
    const leido = await leer('santander.pdf')
    if (!leido.ok) throw new Error(leido.motivo)
    const piezas = textos(leido.paginas)
    const despuesDe = (texto: string) => piezas[piezas.indexOf(texto) + 1]
    expect(despuesDe('Saldo anterior')).toBe('$ 96.120,00')
    expect(despuesDe('Su pago en pesos')).toBe('-$ 96.120,00')
    expect(piezas[piezas.indexOf('Club Atletico Ficticio') + 3]).toBe('$ 55.300,50')
  })

  it('en ICBC una línea dibujada dos veces se lee una sola vez', async () => {
    const leido = await leer('icbc.pdf')
    if (!leido.ok) throw new Error(leido.motivo)
    const piezas = textos(leido.paginas)
    expect(piezas.filter((texto) => texto === 'LIBRERIA DEL PUERTO')).toHaveLength(1)
    expect(piezas.filter((texto) => texto === 'STREAMING FICTICIO')).toHaveLength(1)
    expect(piezas.filter((texto) => texto === 'SALDO ACTUAL')).toHaveLength(1)
  })

  it('un PDF escaneado, sin texto, da su error (C178)', async () => {
    expect(await leer('sin-texto.pdf')).toEqual({ ok: false, motivo: 'sin_texto' })
  })

  it('un PDF con contraseña da su error (C178)', async () => {
    const conClave = async () => ({
      getDocument: () => ({
        promise: Promise.reject(Object.assign(new Error('No password given'), { name: 'PasswordException' })),
      }),
    })
    expect(await textoDelPdf(new Uint8Array([1, 2, 3]), conClave)).toEqual({ ok: false, motivo: 'contraseña' })
  })

  it('un archivo que no es PDF da su error (C178)', async () => {
    expect(await textoDelPdf(new TextEncoder().encode('esto no es un PDF'), pdfjsDeNode)).toEqual({
      ok: false,
      motivo: 'ilegible',
    })
  })
})

describe('descartar el texto repetido en el mismo lugar', () => {
  const pieza = (texto: string, x: number, y: number): Pieza => ({ texto, x, y })

  it('descarta un texto igual a uno anterior a menos de un punto', () => {
    const piezas = [pieza('10.299,00', 416.4, 464), pieza('GOOGLE', 150, 464), pieza('10.299,00', 416.7, 464.4)]
    expect(descartarRepetidas(piezas)).toEqual(piezas.slice(0, 2))
  })

  it('deja dos compras iguales en filas distintas: son dos compras', () => {
    const piezas = [pieza('15.150,00', 416.4, 448), pieza('15.150,00', 416.4, 440)]
    expect(descartarRepetidas(piezas)).toEqual(piezas)
  })

  it('deja el mismo texto en otra columna de la misma fila', () => {
    const piezas = [pieza('1,99', 305.4, 408), pieza('1,99', 524.2, 408)]
    expect(descartarRepetidas(piezas)).toEqual(piezas)
  })
})
