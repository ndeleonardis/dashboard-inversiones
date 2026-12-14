// Arma los PDFs de prueba de los resúmenes de tarjeta (T2 del resumen de
// tarjeta). El repo es público (regla 3): los resúmenes reales no se
// versionan, así que estos copian el orden de secciones y los títulos de cada
// banco con titulares, comercios y montos inventados.
//
//   node scripts/resumenes-de-prueba.mjs
//
// Escribe en tests/fixtures/resumenes/. Reproducen las dos trampas de los
// reales: Santander ubica cada monto en otra fila que la de su consumo, e ICBC
// dibuja algunas líneas dos veces, una apenas corrida de la otra.
import { mkdirSync, writeFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib'

export const CARPETA = 'tests/fixtures/resumenes'
const A4 = [595, 842]
const FECHA_FIJA = new Date(Date.UTC(2026, 0, 1))

/** Un documento con metadatos fijos, así cada corrida da los mismos bytes. */
async function documento() {
  const pdf = await PDFDocument.create()
  pdf.setCreationDate(FECHA_FIJA)
  pdf.setModificationDate(FECHA_FIJA)
  pdf.setProducer('LemonHouse, resúmenes de prueba')
  pdf.setCreator('LemonHouse')
  const fuente = await pdf.embedFont(StandardFonts.Helvetica)
  const pagina = () => {
    const nueva = pdf.addPage(A4)
    /** Escribe cada texto como una pieza aparte, en el orden en que se llama. */
    return (texto, x, y, size = 9) => nueva.drawText(texto, { x, y, size, font: fuente, color: rgb(0, 0, 0) })
  }
  return { pdf, pagina }
}

const guardar = (pdf) => pdf.save({ useObjectStreams: false })

// Santander: los montos van en el orden del archivo justo después de su
// consumo, pero dibujados en la fila de abajo. Leídos por posición, cada
// consumo se lleva el monto de otro.
async function santander() {
  const { pdf, pagina } = await documento()
  let escribir = pagina()
  const pie = (numero) => {
    escribir('Copia fiel de carácter informativo', 40, 21)
    escribir(`${numero} de 3`, 525, 21)
  }

  escribir('Resumen Visa', 40, 748, 12)
  escribir('N° 000123456', 476, 753)
  escribir('Ana Ejemplo', 40, 712)
  escribir('Calle Falsa 123, CP1000', 40, 697)
  escribir('Ciudad Ejemplo', 40, 683)
  escribir('Cuenta Nº 0000000001', 427, 712)
  escribir('Total a pagar', 42, 635, 12)
  escribir('En pesos', 50, 600)
  escribir('$ 105.000,00', 50, 578)
  escribir('En dólares', 230, 600)
  escribir('U$S 12,00', 230, 578)
  escribir('Mínimo a pagar', 410, 600)
  escribir('$ 11.000,00', 410, 578)
  escribir('Período de consumos', 114, 483)
  const columnas = [
    ['Cierre', 'anterior', '29/10/26'],
    ['Vencimiento', 'anterior', '13/11/26'],
    ['Cierre', 'actual', '26/11/26'],
    ['Vencimiento', 'actual', '09/12/26'],
    ['Próximo', 'cierre', '30/12/26'],
    ['Próximo', 'vencimiento', '08/01/27'],
  ]
  columnas.forEach(([titulo, cual, fecha], indice) => {
    const x = 60 + indice * 80
    escribir(titulo, x, 443)
    escribir(cual, x, 427)
    escribir(fecha, x, 411)
  })
  escribir('Próximas cuotas a vencer', 42, 143)
  escribir('Diciembre 2026', 50, 105)
  escribir('$55.300,50', 50, 90)
  pie(1)

  escribir = pagina()
  escribir('Tarjetas incluidas en el resumen', 42, 757)
  escribir('Terminada en 3013', 83, 707)
  escribir('Terminada en 4521', 233, 707)
  escribir('Total consumido', 42, 660)
  escribir('$ 103.750,75', 42, 645)
  escribir('U$S 12,00', 42, 630)

  let y = 600
  const fila = () => {
    y -= 26
    return y
  }
  const encabezado = (conCuota) => {
    const alto = fila()
    escribir('Fecha', 45, alto)
    escribir('Descripción', 103, alto)
    if (conCuota) {
      escribir('Cuota', 253, alto)
      escribir('Comprobante', 299, alto)
    }
    escribir('Monto en pesos', 380, alto)
    escribir('Monto en dólares', 469, alto)
  }
  /** Un consumo: el monto sigue al consumo en el archivo, pero se dibuja una fila más abajo. */
  const linea = ({ fecha, descripcion, cuota, comprobante, pesos, dolares }) => {
    const alto = fila()
    if (fecha) escribir(fecha, 45, alto)
    escribir(descripcion, 103, alto)
    if (cuota) escribir(cuota, 250, alto)
    if (comprobante) escribir(comprobante, 299, alto)
    if (pesos) escribir(pesos, 400, alto - 26)
    if (dolares) escribir(dolares, 505, alto - 26)
  }
  const subtotal = (pesos, dolares) => {
    const alto = fila()
    escribir('Subtotal', 103, alto)
    escribir(pesos, 398, alto)
    escribir(dolares, 508, alto)
  }

  escribir('Pago anterior y devoluciones', 40, fila(), 11)
  encabezado(false)
  linea({ fecha: '13/11/26', descripcion: 'Saldo anterior', pesos: '$ 96.120,00' })
  linea({ descripcion: 'Su pago en pesos', pesos: '-$ 96.120,00' })
  const saldo = fila()
  escribir('Saldo del resumen anterior', 53, saldo)
  escribir('$ 0,00', 428, saldo)
  escribir('U$S 0,00', 509, saldo)

  escribir('Movimientos', 42, fila(), 11)
  escribir('Visa crédito terminada en 3013', 42, fila())
  encabezado(true)
  linea({ fecha: '02/06/26', descripcion: 'Libreria del Puerto', cuota: '6 de 6', comprobante: '000319', pesos: '$ 40.000,00' })
  linea({ fecha: '01/10/26', descripcion: 'Club Atletico Ficticio', cuota: '2 de 12', comprobante: '000907', pesos: '$ 55.300,50' })
  linea({ fecha: '20/11/26', descripcion: 'Servicio Nube Ejemplo', comprobante: '000455', dolares: 'U$S 12,00' })
  subtotal('$ 95.300,50', 'U$S 12,00')
  escribir('Visa crédito terminada en 4521', 42, fila())
  encabezado(true)
  linea({ fecha: '15/11/26', descripcion: 'Panaderia La Espiga', comprobante: '000812', pesos: '$ 8.450,25' })
  subtotal('$ 8.450,25', 'U$S 0,00')
  pie(2)

  escribir = pagina()
  y = 780
  escribir('Impuestos, intereses y percepciones', 42, fila(), 11)
  encabezado(false)
  linea({ fecha: '26/11/26', descripcion: 'Impuesto de sellos $', pesos: '$ 1.249,25' })
  y -= 40
  escribir('Total a pagar', 54, fila())
  escribir('$ 105.000,00', 400, y)
  escribir('U$S 12,00', 509, y)
  escribir('Mínimo a pagar', 54, fila())
  escribir('$ 11.000,00', 405, y)
  pie(3)
  return guardar(pdf)
}

// ICBC: cada fila en su lugar, pero algunas se dibujan dos veces, corridas 0,3
// puntos, para que se vean en negrita. Leídas tal cual, esas líneas se cuentan
// dos veces y el resumen no cuadra.
async function icbc() {
  const { pdf, pagina } = await documento()
  const escribir = pagina()
  const fila = (piezas, { dos = false } = {}) => {
    for (const [texto, x, y] of piezas) escribir(texto, x, y, 7)
    if (dos) for (const [texto, x, y] of piezas) escribir(texto, x + 0.3, y, 7)
  }

  fila([
    ['VISA PLATINUM', 388, 766],
    ['1 / 1', 530, 766],
  ])
  for (const [titulo, y] of [
    ['TITULAR DE CUENTA', 700],
    ['VENCIMIENTO ACTUAL', 669],
    ['CIERRE ACTUAL', 657.8],
    ['SALDO ACTUAL $', 646.4],
    ['U$S', 635.1],
    ['PAGO MINIMO', 623.7],
  ]) {
    escribir(titulo, 388, y, 7)
  }
  fila([
    ['EJEMPLO ANA', 455, 700.5],
    ['10 Dic 26', 535, 670],
    ['26 Nov 26', 531.6, 658],
    ['60.349,52', 525.8, 646],
    ['3,00', 550.3, 634],
    ['6.100,00', 530.3, 623],
  ])
  fila([
    ['VTO. ANTERIOR', 28.4, 581.2],
    ['SALDO ANTERIOR', 167.1, 581.2],
    ['$ 512.034,07', 250, 580.5],
    ['2,50', 362.2, 580.5],
  ])
  fila([
    ['FECHA', 61, 546.1],
    ['COMPROBANTE', 93.6, 546.1],
    ['DETALLE DE TRANSACCION', 179.3, 546.1],
    ['PESOS', 420, 546.1],
    ['DOLARES', 485.3, 546.1],
  ])
  fila(
    [
      ['SALDO ANTERIOR', 150, 530],
      ['512.034,07', 412.2, 530],
      ['2,50', 524.2, 530],
    ],
    { dos: true },
  )
  fila([
    ['11.11.26', 55, 522],
    ['SU PAGO EN PESOS', 150, 522],
    ['512.034,07-', 412.2, 522],
    ['0,00', 524.2, 522],
  ])
  fila([
    ['11.11.26', 55, 514],
    ['SU PAGO EN USD', 150, 514],
    ['0,00', 437.4, 514],
    ['2,50-', 524.2, 514],
  ])
  escribir('_'.repeat(80), 45, 511.5, 7)
  fila([
    ['08.06.26', 55, 504],
    ['264711*', 100, 504],
    ['LIBRERIA DEL PUERTO', 150, 504],
    ['C.06/09', 267.6, 504],
    ['30.000,00', 416.4, 504],
  ], { dos: true })
  fila([
    ['14.06.26', 55, 496],
    ['568345*', 100, 496],
    ['FERRETERIA EJEMPLO', 150, 496],
    ['C.06/12', 267.6, 496],
    ['12.500,50', 416.4, 496],
  ])
  fila([
    ['07.11.26', 55, 488],
    ['363833*', 100, 488],
    ['STREAMING FICTICIO', 150, 488],
    ['9.999,00', 420.6, 488],
  ], { dos: true })
  fila([
    ['26.11.26', 55, 480],
    ['819351', 100, 480],
    ['NUBE EJEMPLO USD', 150, 480],
    ['3,00', 305.4, 480],
    ['3,00', 524.2, 480],
  ])
  fila([
    ['TARJETA', 55, 467],
    ['1111', 88.6, 467],
    ['Total Consumos de ANA EJEMPLO', 109.6, 467],
    ['52.499,50', 416.4, 467],
    ['3,00', 524.2, 467],
  ])
  fila([
    ['20.11.26', 55, 459],
    ['999712*', 100, 459],
    ['KIOSCO LA ESQUINA', 150, 459],
    ['4.500,25', 420.6, 459],
  ])
  fila([
    ['TARJETA', 55, 446],
    ['2222', 88.6, 446],
    ['Total Consumos de LUIS EJEMPLO', 109.6, 446],
    ['4.500,25', 420.6, 446],
    ['0,00', 524.2, 446],
  ])
  escribir('_'.repeat(80), 45, 443.5, 7)
  fila([
    ['26.11.26', 55, 437],
    ['IIBB PERCEP-CABA 2,00%(', 150, 437],
    ['9999,00)', 259.2, 437],
    ['199,98', 429, 437],
    ['0,00', 524.2, 437],
  ])
  fila([
    ['26.11.26', 55, 429],
    ['IVA RG 4240 21%(', 150, 429],
    ['9999,00)', 229.8, 429],
    ['2.099,79', 420.6, 429],
    ['0,00', 524.2, 429],
  ])
  fila([
    ['26.11.26', 55, 421],
    ['DB.RG 5617', 150, 421],
    ['30% (', 200.4, 421],
    ['3500,00 )', 238.2, 421],
    ['1.050,00', 420.6, 421],
    ['0,00', 524.2, 421],
  ])
  escribir('_'.repeat(80), 45, 418.5, 7)
  fila(
    [
      ['SALDO ACTUAL', 300, 406],
      ['$ 60.349,52', 403.5, 406],
      ['U$D', 507.2, 406],
      ['3,00', 524, 406],
    ],
    { dos: true },
  )
  fila(
    [
      ['PAGO MINIMO', 300, 393],
      ['$ 6.100,00', 407.7, 393],
      ['U$D', 507.2, 393],
      ['0,00', 524, 393],
    ],
    { dos: true },
  )
  fila([
    ['DEBITAREMOS DE SU C.A.00000000000001 LA SUMA DE', 85, 376],
    ['$', 295, 376],
    ['60349,52 + U$S', 324.4, 376],
    ['3,00', 412.6, 376],
  ])
  return guardar(pdf)
}

// Mercado Pago: fechas sin año, y el total de arriba con los centavos aparte
// (en el real van en superíndice), así que leído tal cual pierde la coma.
async function mercadoPago() {
  const { pdf, pagina } = await documento()
  let escribir = pagina()
  escribir('Tarjeta de crédito', 485, 777)
  escribir('¡Hola, Ana!', 32, 796, 14)
  escribir('Este es tu resumen de diciembre', 32, 775)
  escribir('Total a pagar', 48, 730)
  escribir('$ 88.016', 48, 704, 20)
  escribir('40', 137, 710, 9)
  escribir('US$ 5', 48, 676, 14)
  escribir('00', 105, 681, 7)
  escribir('El mínimo a pagar es', 48, 652)
  escribir('$ 9.000', 142, 652)
  escribir('00', 181, 654, 6)
  escribir('Fecha de cierre', 319, 730)
  escribir('5 de diciembre', 319, 710)
  escribir('Fecha de vencimiento', 319, 670)
  escribir('10 de diciembre', 319, 652)
  escribir('Consolidado', 32, 574, 12)
  const consolidado = [
    ['Saldo del periodo anterior', '$ 0,00', null],
    ['Consumos', '$ 85.000,00', 'US$ 5,00'],
    ['Financiaciones', '$ 0,00', 'US$ 0,00'],
    ['Impuestos e intereses', '$ 3.016,40', null],
    ['Pagos anticipados', '$ 0,00', 'US$ 0,00'],
    ['Ajustes y devoluciones', '$ 0,00', 'US$ 0,00'],
    ['Total a pagar', '$ 88.016,40', 'US$ 5,00'],
  ]
  consolidado.forEach(([titulo, pesos, dolares], indice) => {
    const y = 535 - indice * 31
    escribir(titulo, 66, y)
    escribir(pesos, 380, y)
    if (dolares) escribir(dolares, 505, y)
  })

  escribir = pagina()
  let y = 820
  const fila = () => {
    y -= 24
    return y
  }
  const encabezado = (conCuota) => {
    const alto = fila()
    escribir('Fecha', 40, alto)
    escribir('Descripción', 82, alto)
    if (conCuota) {
      escribir('Cuota', 294, alto)
      escribir('Operación', 345, alto)
    }
    escribir('Pesos', 451, alto)
    escribir('Dólares', 527, alto)
  }
  const linea = ({ fecha, descripcion, cuota, operacion, monto, enDolares = false }) => {
    const alto = fila()
    escribir(fecha, 40, alto)
    escribir(descripcion, 82, alto)
    if (cuota) escribir(cuota, 294, alto)
    if (operacion) escribir(operacion, 350, alto)
    escribir(monto, enDolares ? 510 : 432, alto)
  }
  const subtotal = (pesos, dolares) => {
    const alto = fila()
    escribir('Subtotal', 40, alto)
    escribir(pesos, 449, alto)
    escribir(dolares, 520, alto)
  }

  escribir('DETALLE DE MOVIMIENTOS', 32, fila(), 12)
  escribir('Composición del saldo del periodo anterior', 50, fila(), 11)
  encabezado(false)
  linea({ fecha: '5/nov', descripcion: 'Total a pagar del periodo anterior', monto: '$ 70.250,10' })
  linea({ fecha: '6/nov', descripcion: 'Pago de tarjeta', monto: '-$ 70.250,10' })
  subtotal('$ 0,00', 'US$ 0,00')
  escribir('Consumos', 50, fila(), 11)
  escribir('Con tarjeta virtual', 32, fila())
  encabezado(true)
  linea({ fecha: '21/jun', descripcion: 'MERPAGO*LIBRERIA', cuota: '6 de 6', operacion: '279614', monto: '$ 7.500,00' })
  linea({ fecha: '19/jul', descripcion: 'MERPAGO*JUGUETERIA', cuota: '5 de 6', operacion: '654646', monto: '$ 12.500,00' })
  linea({ fecha: '22/nov', descripcion: 'MERPAGO*ESTACION', operacion: '986938', monto: '$ 45.000,00' })
  linea({ fecha: '3/dic', descripcion: 'MERPAGO*MERCADO', operacion: '206607', monto: '$ 20.000,00' })
  linea({ fecha: '4/dic', descripcion: 'APP DE EJEMPLO', operacion: '555123', monto: 'US$ 5,00', enDolares: true })
  subtotal('$ 85.000,00', 'US$ 5,00')
  escribir('Impuestos e intereses', 50, fila(), 11)
  escribir('1', 167, y + 5, 6)
  encabezado(false)
  linea({ fecha: '5/dic', descripcion: 'Impuesto al sello Córdoba', monto: '$ 3.016,40' })
  escribir('1 Los impuestos por consumos en moneda extranjera incluyen a todos los consumos.', 32, fila(), 6)
  subtotal('$ 3.016,40', 'US$ 0,00')

  escribir = pagina()
  escribir('DETALLE DE MOVIMIENTOS', 32, 798, 12)
  escribir('Pagos anticipados', 50, 758, 11)
  escribir('No realizaste pagos anticipados', 241, 713)
  escribir('Ajustes y devoluciones', 50, 664, 11)
  escribir('No tenés ajustes ni reembolsos', 242, 618)
  escribir('Total a pagar', 40, 562)
  escribir('$ 88.016,40', 428, 562)
  escribir('US$ 5,00', 520, 562)
  escribir('Este resumen pertenece a Ana Ejemplo, CUIL 20000000001, DNI 00000000 y domicilio en Calle Falsa 123.', 32, 71, 6)
  return guardar(pdf)
}

// Un resumen escaneado: una imagen de la página, sin texto.
async function sinTexto() {
  const { pdf } = await documento()
  const pagina = pdf.addPage(A4)
  for (let fila = 0; fila < 30; fila++) {
    pagina.drawRectangle({ x: 40, y: 780 - fila * 24, width: 300 + (fila % 5) * 40, height: 8, color: rgb(0.2, 0.2, 0.2) })
  }
  return guardar(pdf)
}

// El resumen de un banco que la app no conoce.
async function otroBanco() {
  const { pdf, pagina } = await documento()
  const escribir = pagina()
  escribir('Banco Inventado', 40, 780, 14)
  escribir('Resumen de tarjeta de crédito', 40, 760)
  escribir('Vence el 10/12/26', 40, 740)
  escribir('12/11/26', 40, 700)
  escribir('Comercio de Ejemplo', 100, 700)
  escribir('$ 1.000,00', 400, 700)
  escribir('Total del resumen', 40, 670)
  escribir('$ 1.000,00', 400, 670)
  return guardar(pdf)
}

/** Los PDFs de prueba, por nombre de archivo. */
export async function armarResumenes() {
  return {
    'santander.pdf': await santander(),
    'icbc.pdf': await icbc(),
    'mercado-pago.pdf': await mercadoPago(),
    'sin-texto.pdf': await sinTexto(),
    'otro-banco.pdf': await otroBanco(),
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  mkdirSync(CARPETA, { recursive: true })
  for (const [nombre, bytes] of Object.entries(await armarResumenes())) {
    writeFileSync(`${CARPETA}/${nombre}`, bytes)
    console.log(`${CARPETA}/${nombre}`)
  }
}
