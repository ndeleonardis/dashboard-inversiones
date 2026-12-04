// La lógica del flujo de las 23:30 que copia los valores de los FCI. Son
// funciones puras: reciben lo que contestó la base y el servicio de cuotapartes
// y devuelven lo que hay que pedir, guardar o avisar. El flujo de n8n solo pasa
// datos de un nodo a otro y llama a estas funciones. `npm run flujo` pega este
// archivo en su nodo de código, sin las palabras `export`: no puede importar
// nada ni usar nada que n8n no tenga en ese nodo.
//
// Un FCI no tiene datos de ningún grupo acá: los códigos, los fondos y las
// monedas vienen de instrumentos_a_cotizar() (regla 6).

/** Desde cuándo guarda valores el servicio de cuotapartes. */
export const INICIO_DEL_HISTORICO = '2026-10-19'
/** De quién viene cada valor. */
export const FUENTE = 'CAFCI'
/** La CAFCI publica el valor cada 1.000 cuotapartes. */
export const CADA = 1000
/** Con más días que estos sin planilla nueva, el mail avisa (C113). */
export const DIAS_PLANILLA_VIEJA = 4
/** Cuántos códigos acepta el servicio en un pedido. */
export const CODIGOS_POR_PEDIDO = 100
/** Cuántos días acepta el servicio en un pedido de serie. */
export const DIAS_POR_PEDIDO = 400

const DIA = 86_400_000
const MONEDAS = { ARS: 'pesos', USD: 'dólares' }

const aDia = (fecha) => Date.parse(`${fecha}T00:00:00Z`)
const aTexto = (dia) => new Date(dia).toISOString().slice(0, 10)
const conBarras = (fecha) => fecha.split('-').reverse().join('/')

/** Los FCI con código CAFCI. Un FCI sin código no se pide ni se avisa: la app ya dice "Falta el código CAFCI" (C39). */
export function fondosAPedir(instrumentos) {
  return instrumentos.filter((i) => i.tipo === 'FCI' && i.clave)
}

/** Los códigos, sin repetir, en pedidos de hasta 100: ninguno queda sin pedir. */
export function partirEnPedidos(codigos, tamano = CODIGOS_POR_PEDIDO) {
  const unicos = [...new Set(codigos)]
  const partes = []
  for (let i = 0; i < unicos.length; i += tamano) partes.push(unicos.slice(i, i + tamano))
  return partes
}

/**
 * Los pedidos de serie (C109, C110, C121). Un FCI sin ningún valor guardado
 * pide desde el inicio del histórico. Uno con valores pero con días sin copiar
 * (el flujo no corrió, o el servicio estuvo caído) pide desde el día siguiente
 * a su último valor. Uno al día, con el valor de ayer o de hoy, no pide nada.
 * Los fondos que piden desde la misma fecha van juntos, por tramos que el
 * servicio acepte y por partes de hasta 100 códigos. Un día sin publicación
 * vuelve sin valores: no se guarda ni se rellena nada.
 */
export function pedidosDeHistorico(instrumentos, hoy, inicio = INICIO_DEL_HISTORICO) {
  const ayer = aTexto(aDia(hoy) - DIA)
  const desdeDe = (fondo) => (fondo.ultima_fecha === null ? inicio : aTexto(aDia(fondo.ultima_fecha) + DIA))
  const porDesde = new Map()
  for (const fondo of fondosAPedir(instrumentos)) {
    if (fondo.ultima_fecha !== null && fondo.ultima_fecha >= ayer) continue
    const desde = desdeDe(fondo)
    porDesde.set(desde, [...(porDesde.get(desde) ?? []), fondo.clave])
  }
  const pedidos = []
  for (const [desde, codigos] of [...porDesde].sort(([a], [b]) => a.localeCompare(b))) {
    for (let tramo = aDia(desde); tramo <= aDia(hoy); ) {
      const hasta = Math.min(tramo + (DIAS_POR_PEDIDO - 1) * DIA, aDia(hoy))
      for (const parte of partirEnPedidos(codigos)) {
        pedidos.push({ codigos: parte, desde: aTexto(tramo), hasta: aTexto(hasta) })
      }
      tramo = hasta + DIA
    }
  }
  return pedidos
}

const nombreDeMoneda = (moneda) => MONEDAS[moneda] ?? null

function motivoDeMoneda(codigo, recibida, esperada) {
  const recibidaEn = nombreDeMoneda(recibida)
  if (recibidaEn === null) return `El código ${codigo} viene con una moneda que no se reconoce`
  return `El código ${codigo} viene en ${recibidaEn} y el fondo está cargado en ${nombreDeMoneda(esperada)}`
}

function motivoDeEstado(codigo, estado) {
  if (estado === 'no_encontrado') return `El código ${codigo} no existe en la CAFCI`
  if (estado === 'sin_valor') return `La CAFCI no publica valor para el código ${codigo}`
  if (estado === 'invalido') return `El código ${codigo} no es un código válido`
  return `El servicio devolvió un estado que no se conoce (${estado}) para el código ${codigo}`
}

/**
 * De lo que contestó el servicio a los precios que se guardan y los fondos con
 * problemas. `ultimos` son los resultados de /v1/ultimo y `series` las de
 * /v1/serie, ya juntas de todos los pedidos.
 *
 * - La fecha de cada precio es la del valor, nunca la de la corrida (C105, C106).
 * - Un valor solo entra si es `ok` y está en la moneda del instrumento (C107).
 *   Una moneda desconocida no se adivina, y un estado que no es `ok` nunca se
 *   vuelve un valor (regla 5).
 * - Un fondo con problema no frena a los demás (C112), y se nombra una sola vez.
 * - Un instrumento y una fecha salen una sola vez (C108).
 */
export function armarPrecios(instrumentos, ultimos, series) {
  const precios = new Map()
  const problemas = []

  for (const fondo of fondosAPedir(instrumentos)) {
    const codigo = fondo.clave
    const delUltimo = ultimos.find((r) => r.codigo === codigo)
    const dela = series.find((s) => s.codigo === codigo)
    let problema = null

    const guardar = (fecha, valor, moneda) => {
      if (moneda !== fondo.moneda) {
        problema ??= motivoDeMoneda(codigo, moneda, fondo.moneda)
        return
      }
      precios.set(`${fondo.id}|${fecha}`, {
        instrumento_id: fondo.id,
        fecha,
        valor,
        cada: CADA,
        moneda: fondo.moneda,
        fuente: FUENTE,
        clave: codigo,
      })
    }

    if (dela) {
      if (dela.estado === 'ok') for (const v of dela.valores ?? []) guardar(v.fecha, v.valor, v.moneda)
      else problema ??= motivoDeEstado(codigo, dela.estado)
    }
    if (delUltimo) {
      if (delUltimo.estado === 'ok') guardar(delUltimo.fecha, delUltimo.valor, delUltimo.moneda)
      else problema ??= motivoDeEstado(codigo, delUltimo.estado)
    }
    if (!delUltimo && !dela) problema = `El servicio no devolvió ningún valor para el código ${codigo}`

    if (problema !== null) problemas.push({ fondo: fondo.ticker, codigo, motivo: problema })
  }

  const ordenados = [...precios.values()].sort(
    (a, b) => a.instrumento_id.localeCompare(b.instrumento_id) || a.fecha.localeCompare(b.fecha),
  )
  return { precios: ordenados, problemas }
}

/**
 * El mail de una corrida que terminó, o null si no hay nada que avisar (C112).
 * Avisa por los fondos sin valor y, aunque todos hayan recibido, si la última
 * planilla del servicio tiene más de 4 días (C113).
 */
export function armarMail(problemas, estadoDelServicio, hoy) {
  const lineas = []
  const planilla = estadoDelServicio?.fecha_planilla ?? null
  let planillaVieja = false
  if (planilla === null) {
    planillaVieja = true
    lineas.push('El servicio de cuotapartes todavía no tiene ninguna planilla cargada.')
  } else {
    const dias = Math.round((aDia(hoy) - aDia(planilla)) / DIA)
    if (dias > DIAS_PLANILLA_VIEJA) {
      planillaVieja = true
      lineas.push(
        `La última planilla de la CAFCI que tiene el servicio es del ${conBarras(planilla)}, de hace ${dias} días. ` +
          'Puede ser que la carga haya dejado de correr.',
      )
    }
  }

  if (problemas.length === 0 && !planillaVieja) return null

  const partes = []
  if (problemas.length > 0) {
    partes.push(
      `${problemas.length === 1 ? 'Este fondo no recibió valor' : 'Estos fondos no recibieron valor'}:`,
      ...problemas.map((p) => `- ${p.fondo}: ${p.motivo}`),
      'Los demás fondos se guardaron igual.',
    )
  }
  if (lineas.length > 0) partes.push(...(partes.length > 0 ? [''] : []), ...lineas)

  const asunto =
    problemas.length > 0
      ? `LemonHouse: ${problemas.length} ${problemas.length === 1 ? 'fondo sin valor' : 'fondos sin valor'}`
      : 'LemonHouse: la planilla de la CAFCI está vieja'
  return { asunto, texto: partes.join('\n') }
}

/** El mail de una corrida que no pudo terminar (C111). */
export function armarMailDeFalla(nodo, mensaje) {
  return {
    asunto: 'LemonHouse: falló la corrida de precios',
    texto: [
      `La corrida de esta noche se cortó en el paso "${nodo}".`,
      `Motivo: ${mensaje}`,
      'Puede que esta corrida no haya guardado ningún valor. La app sigue mostrando los últimos valores con su fecha, y mañana a las 23:30 vuelve a intentar sola.',
    ].join('\n'),
  }
}
