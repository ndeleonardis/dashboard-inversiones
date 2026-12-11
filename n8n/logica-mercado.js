// La lógica del flujo que trae los precios de las acciones, los CEDEARs y las
// ONs cuando alguien abre la app. Son funciones puras: reciben lo que contestó
// la base y PPI y devuelven lo que hay que pedir, guardar o avisar. El flujo de
// n8n solo pasa datos de un nodo a otro y llama a estas funciones. `npm run
// flujo` pega este archivo en sus nodos de código, sin las palabras `export`:
// no puede importar nada ni usar nada que n8n no tenga en ese nodo.
//
// Nada de ningún grupo acá: los tickers y las monedas vienen de
// instrumentos_a_cotizar() (regla 6), y las claves de PPI son una credencial
// de n8n (regla 7).

/** De quién viene cada precio. */
export const FUENTE = 'PPI'
/** El plazo que se pide: a 24 horas, el normal de BYMA y el más líquido. */
export const LIQUIDACION = 'A-24HS'
/** Los tipos de LemonHouse que cotiza PPI, con el nombre que usa PPI. */
export const TIPOS_PPI = { ACCION: 'ACCIONES', CEDEAR: 'CEDEARS', ON: 'ON' }

const ZONA = 'America/Argentina/Buenos_Aires'
const MONEDAS = { ARS: 'pesos', USD: 'dólares' }
const DECIMALES = 8

const conBarras = (fecha) => fecha.split('-').reverse().join('/')
const sinTildes = (texto) => texto.normalize('NFD').replace(/[̀-ͯ]/g, '')

/** Las acciones, los CEDEARs y las ONs. FCI, ETF y cripto tienen otra fuente o van en otro cambio. */
export function instrumentosDeMercado(instrumentos) {
  return instrumentos.filter((i) => i.tipo in TIPOS_PPI && i.clave)
}

/** Lo que se le pide a PPI por un instrumento: su ticker exacto, el tipo y el plazo (C151). */
export function consultaDePpi(instrumento) {
  return { ticker: instrumento.ticker, type: TIPOS_PPI[instrumento.tipo], settlement: LIQUIDACION }
}

/**
 * La moneda de una especie según PPI, o null si no se reconoce. Nunca se
 * adivina: un precio sin moneda segura no se guarda (regla 2). Los textos que
 * usa PPI se confirman con datos reales.
 */
export function monedaDePpi(texto) {
  if (typeof texto !== 'string') return null
  const limpio = sinTildes(texto).trim().toLowerCase()
  if (limpio === 'ars' || limpio.startsWith('peso')) return 'ARS'
  if (limpio === 'usd' || limpio.startsWith('dolar') || limpio.startsWith('u$s')) return 'USD'
  return null
}

/**
 * El día argentino de la fecha y hora de un precio (C153), o null si no se
 * entiende. Con zona, se pasa a la hora argentina con la zona explícita, así no
 * depende de la del contenedor. Sin zona, ya es hora argentina.
 */
export function fechaDelPrecio(fechaYHora) {
  if (typeof fechaYHora !== 'string') return null
  const conZona = /(Z|[+-]\d{2}:?\d{2})$/.test(fechaYHora)
  if (!conZona) return /^\d{4}-\d{2}-\d{2}/.test(fechaYHora) ? fechaYHora.slice(0, 10) : null
  const momento = new Date(fechaYHora)
  if (Number.isNaN(momento.getTime())) return null
  return momento.toLocaleDateString('en-CA', { timeZone: ZONA })
}

/** El precio como texto, con hasta 8 decimales: la base rechaza más. */
function comoTexto(numero) {
  const texto = String(numero)
  const decimales = texto.includes('.') ? texto.split('.')[1].length : 0
  if (!texto.includes('e') && decimales <= DECIMALES) return texto
  return numero.toFixed(DECIMALES).replace(/\.?0+$/, '')
}

/** Un precio que sigue siendo mayor que cero después de redondearlo para la base. */
const positivoAlGuardar = (numero) => Number(comoTexto(numero)) > 0

const mayusculas = (texto) => (typeof texto === 'string' ? texto.trim().toUpperCase() : null)

/**
 * La especie exacta que pidió el instrumento, entre lo que devolvió la
 * búsqueda. PPI escribe el tipo a veces en mayúsculas ("ACCIONES") y a veces no
 * ("Acciones"), así que se compara sin distinguirlas.
 */
function especieDe(instrumento, busqueda) {
  const tipo = TIPOS_PPI[instrumento.tipo]
  const lista = Array.isArray(busqueda) ? busqueda : []
  return lista.find((e) => mayusculas(e?.ticker) === instrumento.ticker && mayusculas(e?.type) === tipo) ?? null
}

/**
 * De lo que contestó PPI a los precios que se guardan y los instrumentos con
 * problemas. Cada respuesta trae el `instrumento_id`, la `busqueda`
 * (SearchInstrument) y el `actual` (Current).
 *
 * - Solo entra la especie con el ticker exacto y el tipo pedido, en la moneda
 *   del instrumento (C151). Una moneda que no se reconoce no se adivina.
 * - La fecha es la del precio, nunca la de hoy (C153). Una fecha posterior a hoy
 *   se saltea, porque la base rechazaría la corrida entera.
 * - Un precio ausente, cero o negativo nunca entra (regla 5).
 * - `cada` es el del tipo: 100 para la ON (C152).
 * - Un instrumento con problema no frena a los demás.
 */
export function armarPreciosDeMercado(instrumentos, respuestas, hoy) {
  const precios = []
  const problemas = []

  for (const instrumento of instrumentosDeMercado(instrumentos)) {
    const { ticker } = instrumento
    const respuesta = respuestas.find((r) => r.instrumento_id === instrumento.id) ?? null
    const problema = (motivo) => problemas.push({ instrumento: ticker, motivo })

    const actual = respuesta?.actual ?? null
    const valor = actual?.price
    // Un precio que al redondear da cero haría que la base rechace el pedido entero.
    if (typeof valor !== 'number' || !Number.isFinite(valor) || valor <= 0 || !positivoAlGuardar(valor)) {
      problema(`PPI no devolvió un precio para ${ticker}`)
      continue
    }

    const especie = especieDe(instrumento, respuesta.busqueda)
    if (especie === null) {
      problema(`PPI no encontró la especie ${ticker}`)
      continue
    }

    const moneda = monedaDePpi(especie.currency)
    if (moneda === null) {
      problema(`PPI no dice en qué moneda está la especie ${ticker}`)
      continue
    }
    if (moneda !== instrumento.moneda) {
      problema(`PPI tiene la especie ${ticker} en ${MONEDAS[moneda]} y está cargada en ${MONEDAS[instrumento.moneda]}`)
      continue
    }

    const fecha = fechaDelPrecio(actual.date)
    if (fecha === null) {
      problema(`PPI devolvió el precio de ${ticker} sin una fecha válida`)
      continue
    }
    if (fecha > hoy) {
      problema(`PPI devolvió el precio de ${ticker} con fecha ${conBarras(fecha)}, posterior a hoy`)
      continue
    }

    precios.push({
      instrumento_id: instrumento.id,
      fecha,
      valor: comoTexto(valor),
      cada: instrumento.precio_cada,
      moneda,
      fuente: FUENTE,
      clave: instrumento.clave,
    })
  }

  return { precios, problemas }
}

/** El mail de un pedido con instrumentos sin precio, o null si no hay nada que avisar (C156). */
export function armarMailDeMercado(problemas) {
  if (problemas.length === 0) return null
  const uno = problemas.length === 1
  return {
    asunto: `LemonHouse: ${problemas.length} ${uno ? 'instrumento sin precio' : 'instrumentos sin precio'}`,
    texto: [
      `${uno ? 'Este instrumento no recibió precio' : 'Estos instrumentos no recibieron precio'}:`,
      ...problemas.map((p) => `- ${p.instrumento}: ${p.motivo}`),
      'Los demás se guardaron igual.',
      '',
      'Este aviso llega una vez por día como mucho.',
    ].join('\n'),
  }
}

/** El mail de un pedido que no pudo terminar (C156). */
export function armarMailDeFallaDeMercado(nodo, mensaje) {
  return {
    asunto: 'LemonHouse: falló el pedido de precios de mercado',
    texto: [
      `El pedido de precios de las acciones, los CEDEARs y las ONs se cortó en el paso "${nodo}".`,
      `Motivo: ${mensaje}`,
      'La app sigue mostrando los últimos precios con su fecha. El pedido que falló ocupa los 20 minutos, así que vuelve a intentar a los 20 minutos, la primera vez que alguien abra la app después.',
      'Este aviso llega una vez por día como mucho.',
    ].join('\n'),
  }
}

/**
 * Qué hacer con lo que contestó la base al reservar el pedido (C149, C158):
 * `pedir` si dio true, `reciente` si dio false (alguien pidió hace menos de 20
 * minutos) y `rechazado` ante cualquier otra cosa: sin sesión, quien no es del
 * grupo o una respuesta que no se entiende. Ante la duda, no se pide.
 */
export function leerReserva(respuesta) {
  if (respuesta?.statusCode !== 200) return 'rechazado'
  if (respuesta.body === true) return 'pedir'
  if (respuesta.body === false) return 'reciente'
  return 'rechazado'
}

/**
 * Junta lo que contestó PPI por un instrumento. Cada pedido llega con su código
 * de estado: lo que no es 200 cuenta como sin respuesta, y el instrumento queda
 * con su problema en vez de frenar a los demás.
 */
export function respuestaDePpi(instrumentoId, busqueda, actual) {
  const cuerpo = (r) => (r?.statusCode === 200 ? r.body : null)
  return { instrumento_id: instrumentoId, busqueda: cuerpo(busqueda), actual: cuerpo(actual) }
}
