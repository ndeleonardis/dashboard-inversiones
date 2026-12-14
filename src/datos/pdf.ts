// Saca el texto de un PDF en el navegador, con pdf.js (T4 del resumen de
// tarjeta). El archivo no sale del dispositivo (C180): pdf.js lo lee acá y a la
// base llegan solo las líneas y los totales.
//
// Dos trampas de los resúmenes reales deciden cómo se lee:
// - El texto se devuelve en el orden del archivo, no ordenado por posición:
//   hay bancos que ubican un monto en otra fila que la de su consumo.
// - Un texto igual a uno anterior en el mismo lugar (a menos de un punto) se
//   descarta: ICBC dibuja algunas líneas dos veces para que se vean en
//   negrita. Dos compras iguales están en filas distintas y quedan las dos.
import urlDelWorker from 'pdfjs-dist/build/pdf.worker.min.mjs?url'
import type { Pieza } from '../dominio/resumenes/resumen.ts'

export type { Pieza }
export type MotivoDeError = 'contraseña' | 'sin_texto' | 'ilegible'
export type TextoDelPdf = { ok: true; paginas: Pieza[][] } | { ok: false; motivo: MotivoDeError }

// Lo que se usa de pdf.js. Así el test puede pasar la versión para Node.
type ItemDeTexto = { str: string; transform: number[] }
type PaginaDePdf = { getTextContent: () => Promise<{ items: object[] }> }
type DocumentoDePdf = { numPages: number; getPage: (numero: number) => Promise<PaginaDePdf>; destroy?: () => unknown }
type OpcionesDePdfjs = { data: Uint8Array; isEvalSupported: boolean; verbosity: number }
export type Pdfjs = { getDocument: (opciones: OpcionesDePdfjs) => { promise: Promise<DocumentoDePdf> } }

/**
 * pdf.js pesa cerca de 1 MB: se carga recién cuando se sube un resumen. Su
 * worker es un archivo propio del sitio, y sin eval respeta la política de
 * seguridad de Nginx (default-src 'self').
 */
async function pdfjsDelNavegador(): Promise<Pdfjs> {
  const pdfjs = await import('pdfjs-dist')
  pdfjs.GlobalWorkerOptions.workerSrc = urlDelWorker
  return pdfjs as unknown as Pdfjs
}

const MISMO_LUGAR = 1

/** Saca los textos iguales a uno anterior dibujado en el mismo lugar. */
export function descartarRepetidas(piezas: Pieza[]): Pieza[] {
  const quedan: Pieza[] = []
  for (const pieza of piezas) {
    const repetida = quedan.some(
      (anterior) =>
        anterior.texto === pieza.texto &&
        Math.abs(anterior.x - pieza.x) <= MISMO_LUGAR &&
        Math.abs(anterior.y - pieza.y) <= MISMO_LUGAR,
    )
    if (!repetida) quedan.push(pieza)
  }
  return quedan
}

export async function textoDelPdf(
  datos: Uint8Array | ArrayBuffer,
  cargar: () => Promise<Pdfjs> = pdfjsDelNavegador,
): Promise<TextoDelPdf> {
  const pdfjs = await cargar()
  let documento: DocumentoDePdf
  try {
    // pdf.js se queda con el buffer que recibe: se le pasa una copia.
    const copia = new Uint8Array(datos instanceof Uint8Array ? datos : new Uint8Array(datos)).slice()
    documento = await pdfjs.getDocument({ data: copia, isEvalSupported: false, verbosity: 0 }).promise
  } catch (error) {
    const nombre = error instanceof Error ? error.name : ''
    return { ok: false, motivo: nombre === 'PasswordException' ? 'contraseña' : 'ilegible' }
  }

  try {
    const paginas: Pieza[][] = []
    for (let numero = 1; numero <= documento.numPages; numero++) {
      const contenido = await (await documento.getPage(numero)).getTextContent()
      const piezas = contenido.items
        .filter((item): item is ItemDeTexto => 'str' in item && typeof item.str === 'string' && item.str.trim() !== '')
        .map((item) => ({
          texto: item.str.replace(/\s+/g, ' ').trim(),
          x: item.transform[4] ?? 0,
          y: item.transform[5] ?? 0,
        }))
      paginas.push(descartarRepetidas(piezas))
    }
    if (paginas.every((piezas) => piezas.length === 0)) return { ok: false, motivo: 'sin_texto' }
    return { ok: true, paginas }
  } catch {
    return { ok: false, motivo: 'ilegible' }
  } finally {
    await documento.destroy?.()
  }
}
