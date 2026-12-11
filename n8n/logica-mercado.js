// La lógica del flujo que trae los precios de mercado cuando alguien abre la
// app: las acciones, los CEDEARs y las ONs argentinas de PPI, y las acciones y
// los ETF de USA y la cripto de Alpaca. Son funciones puras: reciben lo que
// contestaron la base, PPI y Alpaca y devuelven lo que hay que pedir, guardar o
// avisar. El flujo de
// n8n solo pasa datos de un nodo a otro y llama a estas funciones. `npm run
// flujo` pega este archivo en sus nodos de código, sin las palabras `export`:
// no puede importar nada ni usar nada que n8n no tenga en ese nodo.
//
// Nada de ningún grupo acá: los tickers y las monedas vienen de
// instrumentos_a_cotizar() (regla 6), y las claves de PPI y de Alpaca son
// credenciales de n8n (regla 7).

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

/** Las acciones, los CEDEARs y las ONs del mercado argentino. Lo de USA y la cripto va a Alpaca. */
export function instrumentosDeMercado(instrumentos) {
  return instrumentos.filter((i) => i.tipo in TIPOS_PPI && i.mercado === 'ARG' && i.clave)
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
 * - `mercado` es con el que se pidió: si cambió mientras tanto, la base lo saltea.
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
      // Con qué mercado se pidió: si cambió mientras tanto, la base lo saltea.
      mercado: instrumento.mercado,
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
      `El pedido de precios de mercado se cortó en el paso "${nodo}".`,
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

// ---------------------------------------------------------------------------
// Alpaca: las acciones y los ETF de USA, y la cripto (cambio del 2026-12-11).

/** De quién viene el precio de USA y de la cripto. */
export const FUENTE_ALPACA = 'Alpaca'

const NUEVA_YORK = 'America/New_York'
/** La rueda de USA, en hora de Nueva York: de 9:30 a 16:00. */
const APERTURA = '09:30'
const CIERRE = '16:00'
/** Con 15 minutos de demora, la barra del día está terminada recién a las 16:15. */
const BARRA_TERMINADA = '16:15'
const TIPOS_USA = ['ACCION', 'ETF']

/** Las acciones y los ETF del mercado de USA. Un ETF argentino no va a ninguna fuente. */
export function instrumentosDeUsa(instrumentos) {
  return instrumentos.filter((i) => TIPOS_USA.includes(i.tipo) && i.mercado === 'USA' && i.clave)
}

/** La cripto, que se pide como par contra el dólar (C172). */
export function instrumentosCripto(instrumentos) {
  return instrumentos.filter((i) => i.mercado === 'CRIPTO' && i.clave)
}

/** Los tickers de USA, para un único pedido a Alpaca. */
export function simbolosDeUsa(instrumentos) {
  return [...new Set(instrumentos.map((i) => i.ticker))].sort().join(',')
}

const parDe = (ticker) => `${ticker}/USD`

/** Los pares de la cripto, para un único pedido a Alpaca (C172). */
export function paresDeCripto(instrumentos) {
  return [...new Set(instrumentos.map((i) => parDe(i.ticker)))].sort().join(',')
}

/**
 * Un momento de Alpaca como Date, o null. Alpaca da hasta 9 decimales en los
 * segundos: se dejan 3, los que entiende Date en cualquier versión.
 */
function momento(texto) {
  if (typeof texto !== 'string') return null
  const fecha = new Date(texto.replace(/(\.\d{3})\d+/, '$1'))
  return Number.isNaN(fecha.getTime()) ? null : fecha
}

/** Día, hora y si es día hábil, en Nueva York. */
function enNuevaYork(fecha) {
  const partes = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', {
      timeZone: NUEVA_YORK,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
      weekday: 'short',
    })
      .formatToParts(fecha)
      .map((p) => [p.type, p.value]),
  )
  return {
    dia: `${partes.year}-${partes.month}-${partes.day}`,
    hora: `${partes.hour}:${partes.minute}`,
    habil: partes.weekday !== 'Sat' && partes.weekday !== 'Sun',
  }
}

const positivo = (valor) => typeof valor === 'number' && Number.isFinite(valor) && valor > 0 && positivoAlGuardar(valor)

/**
 * El precio de una acción o un ETF de USA en un snapshot de Alpaca, o null
 * (C167, C168). Si la barra del día ya terminó, manda su cierre: es el cierre
 * oficial, mejor que la última operación de la rueda. Si no, en rueda es la
 * última operación, y fuera de rueda el cierre de la barra anterior. Lo que se
 * opera antes de la apertura o después del cierre no cuenta. La fecha es la del
 * día en Nueva York.
 */
export function precioDeUsa(snapshot, ahora) {
  const ahoraNY = enNuevaYork(momento(ahora) ?? new Date(ahora))

  const delDia = snapshot?.dailyBar
  const momentoDeLaBarra = momento(delDia?.t)
  const diaDeLaBarra = momentoDeLaBarra ? enNuevaYork(momentoDeLaBarra).dia : null
  const terminada = diaDeLaBarra !== null && (diaDeLaBarra < ahoraNY.dia || ahoraNY.hora >= BARRA_TERMINADA)

  const operada = snapshot?.latestTrade
  const cuando = momento(operada?.t)
  if (cuando && positivo(operada.p)) {
    const enNY = enNuevaYork(cuando)
    const enRueda = enNY.habil && enNY.hora >= APERTURA && enNY.hora < CIERRE
    if (enRueda && !(terminada && diaDeLaBarra >= enNY.dia)) return { valor: operada.p, fecha: enNY.dia }
  }

  const barra = terminada ? delDia : snapshot?.prevDailyBar
  const dia = momento(barra?.t)
  if (dia === null || !positivo(barra.c)) return null
  return { valor: barra.c, fecha: enNuevaYork(dia).dia }
}

/** El precio de una cripto: la última operación, con el día argentino en que se operó (C173). */
export function precioDeCripto(snapshot) {
  const operada = snapshot?.latestTrade
  const cuando = momento(operada?.t)
  if (cuando === null || !positivo(operada.p)) return null
  return { valor: operada.p, fecha: cuando.toLocaleDateString('en-CA', { timeZone: ZONA }) }
}

/** Un precio de Alpaca para guardar, o el motivo por el que no se guarda. */
function precioDeAlpaca(instrumento, precio, hoy) {
  const { ticker } = instrumento
  if (instrumento.moneda !== 'USD') return { motivo: `${ticker} está cargada en pesos y Alpaca la cotiza en dólares` }
  if (precio.fecha > hoy) {
    return { motivo: `Alpaca devolvió el precio de ${ticker} con fecha ${conBarras(precio.fecha)}, posterior a hoy` }
  }
  return {
    precio: {
      instrumento_id: instrumento.id,
      fecha: precio.fecha,
      valor: comoTexto(precio.valor),
      cada: instrumento.precio_cada,
      moneda: 'USD',
      fuente: FUENTE_ALPACA,
      clave: instrumento.clave,
      mercado: instrumento.mercado,
    },
  }
}

/** Lo que se pide en un pedido: lo argentino a PPI, y lo de USA y la cripto a Alpaca. */
export function instrumentosAPedir(instrumentos) {
  const fuentes = [instrumentosDeMercado, instrumentosDeUsa, instrumentosCripto].map((elegir) => new Set(elegir(instrumentos)))
  return instrumentos.filter((i) => fuentes.some((fuente) => fuente.has(i)))
}

/**
 * Lo que el flujo le pide a Alpaca, en un pedido para USA y otro para la
 * cripto. Un texto vacío es que no hay nada que pedir. `hayArgentina` dice si
 * hay algo para PPI.
 */
export function pedidoAAlpaca(instrumentos) {
  return {
    simbolos: simbolosDeUsa(instrumentosDeUsa(instrumentos)),
    pares: paresDeCripto(instrumentosCripto(instrumentos)),
    hayArgentina: instrumentosDeMercado(instrumentos).length > 0,
  }
}

/** Junta precios y problemas con la misma forma que armarPreciosDeMercado. */
function armarDeAlpaca(instrumentos, buscar, sinRespuesta, hoy) {
  const precios = []
  const problemas = []
  for (const instrumento of instrumentos) {
    const { ticker } = instrumento
    const resultado = buscar(instrumento)
    if (resultado === undefined) {
      problemas.push({ instrumento: ticker, motivo: sinRespuesta(ticker) })
      continue
    }
    if (resultado === null) {
      problemas.push({ instrumento: ticker, motivo: `Alpaca no devolvió un precio para ${ticker}` })
      continue
    }
    const { precio, motivo } = precioDeAlpaca(instrumento, resultado, hoy)
    if (precio) precios.push(precio)
    else problemas.push({ instrumento: ticker, motivo })
  }
  return { precios, problemas }
}

/** Snapshots por clave: Alpaca los da sueltos (acciones) o dentro de `snapshots` (cripto). */
const snapshotsDe = (cuerpo) => (cuerpo && typeof cuerpo === 'object' ? (cuerpo.snapshots ?? cuerpo) : {})

/** De lo que contestó Alpaca por las acciones y los ETF de USA, a precios y problemas (C167, C169). */
export function armarPreciosDeUsa(instrumentos, cuerpo, ahora, hoy) {
  const snapshots = snapshotsDe(cuerpo)
  return armarDeAlpaca(
    instrumentosDeUsa(instrumentos),
    (i) => (i.ticker in snapshots ? precioDeUsa(snapshots[i.ticker], ahora) : undefined),
    (ticker) => `Alpaca no encontró el ticker ${ticker}`,
    hoy,
  )
}

/** De lo que contestó Alpaca por la cripto, a precios y problemas (C172, C174). */
export function armarPreciosDeCripto(instrumentos, cuerpo, hoy) {
  const snapshots = snapshotsDe(cuerpo)
  return armarDeAlpaca(
    instrumentosCripto(instrumentos),
    (i) => (parDe(i.ticker) in snapshots ? precioDeCripto(snapshots[parDe(i.ticker)]) : undefined),
    (ticker) => `Alpaca no tiene el par ${parDe(ticker)}`,
    hoy,
  )
}

/**
 * Si una fuente no respondió, la falla en palabras; si respondió, null. La
 * respuesta es la de un nodo HTTP con el código de estado, o la de un nodo que
 * siguió de largo con su error (C155 modificado).
 */
export function fallaDeFuente(fuente, que, respuesta) {
  if (respuesta?.statusCode === 200) return null
  const base = `${fuente} no respondió ${que}`
  if (typeof respuesta?.statusCode === 'number') return `${base} (código ${respuesta.statusCode})`
  const mensaje = respuesta?.error?.message
  return typeof mensaje === 'string' && mensaje ? `${base}: ${mensaje}` : base
}

/**
 * Todo lo que se guarda y se avisa en un pedido. Cada fuente es `null` si no
 * se le pidió nada. Una fuente que no respondió es una falla: no frena a las
 * demás y no suma un problema por cada instrumento (C155 y C156 modificados).
 *
 * - `ppi`: `{ login, respuestas }`, con las respuestas de respuestaDePpi.
 * - `usa` y `cripto`: la respuesta del nodo HTTP de Alpaca.
 */
export function armarPrecios({ instrumentos, ppi, usa, cripto, ahora, hoy }) {
  const precios = []
  const problemas = []
  const fallas = []
  const sumar = (resultado) => {
    precios.push(...resultado.precios)
    problemas.push(...resultado.problemas)
  }

  if (ppi) {
    const falla = fallaDeFuente('PPI', 'al ingreso', ppi.login)
    if (falla) fallas.push(falla)
    else sumar(armarPreciosDeMercado(instrumentos, ppi.respuestas, hoy))
  }
  if (usa) {
    const falla = fallaDeFuente(FUENTE_ALPACA, 'al pedido de las acciones y los ETF de USA', usa)
    if (falla) fallas.push(falla)
    else sumar(armarPreciosDeUsa(instrumentos, usa.body, ahora, hoy))
  }
  if (cripto) {
    const falla = fallaDeFuente(FUENTE_ALPACA, 'al pedido de la cripto', cripto)
    if (falla) fallas.push(falla)
    else sumar(armarPreciosDeCripto(instrumentos, cripto.body, hoy))
  }

  return { precios, problemas, fallas, mail: armarMailDeMercado(problemas), mailDeFalla: armarMailDeFallaDeFuentes(fallas) }
}

/** El mail de un pedido en el que alguna fuente no respondió, o null (C156 modificado). */
export function armarMailDeFallaDeFuentes(fallas) {
  if (fallas.length === 0) return null
  return {
    asunto: 'LemonHouse: una fuente de precios no respondió',
    texto: [
      'En el pedido de precios de mercado:',
      ...fallas.map((f) => `- ${f}`),
      'Los precios de las demás fuentes se guardaron igual.',
      'La app sigue mostrando los últimos precios con su fecha, y vuelve a pedir a los 20 minutos, la primera vez que alguien abra la app después.',
      '',
      'Este aviso llega una vez por día como mucho.',
    ].join('\n'),
  }
}
