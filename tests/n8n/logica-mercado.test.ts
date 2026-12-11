// T3 (precio de acciones, CEDEARs y ONs). La lógica del flujo que corre al
// abrir la app: de lo que contesta PPI a lo que se guarda y a lo que dice el
// mail. El flujo de n8n solo pasa datos de un nodo a otro: las decisiones
// están acá.
import { describe, expect, it } from 'vitest'
import {
  FUENTE,
  LIQUIDACION,
  armarMailDeFallaDeMercado,
  armarMailDeMercado,
  armarPreciosDeMercado,
  consultaDePpi,
  fechaDelPrecio,
  instrumentosDeMercado,
  leerReserva,
  monedaDePpi,
  respuestaDePpi,
} from '../../n8n/logica-mercado.js'

type Instrumento = {
  id: string
  tipo: string
  ticker: string
  moneda: 'ARS' | 'USD'
  codigo_cafci: string | null
  clave: string | null
  ultima_fecha: string | null
  precio_cada: number
  mercado: string
}

const instrumento = (id: string, tipo: string, ticker: string, moneda: 'ARS' | 'USD', cambios: Partial<Instrumento> = {}): Instrumento => ({
  id,
  tipo,
  ticker,
  moneda,
  codigo_cafci: null,
  clave: ticker,
  ultima_fecha: null,
  precio_cada: tipo === 'ON' ? 100 : 1,
  // El mercado por defecto de cada tipo (cambio del 2026-12-11).
  mercado: tipo === 'ETF' ? 'USA' : tipo === 'CRIPTO' ? 'CRIPTO' : 'ARG',
  ...cambios,
})

const HOY = '2026-12-10'
const accion = instrumento('a', 'ACCION', 'GGAL', 'ARS')
const cedear = instrumento('c', 'CEDEAR', 'AAPLD', 'USD')
const on = instrumento('o', 'ON', 'YCA6O', 'ARS')

/** Lo que devuelve SearchInstrument: la especie con su moneda. */
const especie = (ticker: string, type: string, currency: string) => [{ ticker, description: 'Ejemplo', currency, type, market: 'BYMA' }]
/** Lo que devuelve Current: el último precio con su fecha y hora. */
const actual = (price: number, date = '2026-12-10T16:59:00.000Z') => ({ date, price, volume: 100, openingPrice: price, max: price, min: price })

const respuesta = (i: Instrumento, busqueda: unknown, precio: unknown) => ({ instrumento_id: i.id, busqueda, actual: precio })

describe('instrumentosDeMercado', () => {
  it('pide solo acciones, CEDEARs y ONs: ni FCI, ni ETF, ni cripto', () => {
    const fci = instrumento('f', 'FCI', 'FONDO', 'ARS', { codigo_cafci: '1', clave: '1' })
    const etf = instrumento('e', 'ETF', 'SPY', 'USD')
    const cripto = instrumento('b', 'CRIPTO', 'BTC', 'USD')
    expect(instrumentosDeMercado([accion, fci, cedear, etf, cripto, on])).toEqual([accion, cedear, on])
  })
})

describe('consultaDePpi', () => {
  it('pide el ticker exacto, con el tipo de PPI y liquidación a 24 horas (C151)', () => {
    expect(LIQUIDACION).toBe('A-24HS')
    expect(consultaDePpi(accion)).toEqual({ ticker: 'GGAL', type: 'ACCIONES', settlement: 'A-24HS' })
    expect(consultaDePpi(cedear)).toEqual({ ticker: 'AAPLD', type: 'CEDEARS', settlement: 'A-24HS' })
    expect(consultaDePpi(on)).toEqual({ ticker: 'YCA6O', type: 'ON', settlement: 'A-24HS' })
  })
})

describe('monedaDePpi', () => {
  it('reconoce pesos y dólares, y no adivina lo demás (regla 2)', () => {
    expect(monedaDePpi('Pesos')).toBe('ARS')
    expect(monedaDePpi('ARS')).toBe('ARS')
    expect(monedaDePpi('Dólares')).toBe('USD')
    expect(monedaDePpi('Dolares MEP')).toBe('USD')
    expect(monedaDePpi('USD')).toBe('USD')
    expect(monedaDePpi('Euros')).toBeNull()
    expect(monedaDePpi('')).toBeNull()
    expect(monedaDePpi(null)).toBeNull()
    expect(monedaDePpi(undefined)).toBeNull()
  })
})

describe('fechaDelPrecio (C153)', () => {
  it('es el día argentino de la fecha y hora del precio', () => {
    expect(fechaDelPrecio('2026-12-10T16:59:00.000Z')).toBe('2026-12-10')
  })

  it('22:30 de Argentina sigue siendo ese día, aunque en UTC ya sea el siguiente', () => {
    expect(fechaDelPrecio('2026-12-11T01:30:00.000Z')).toBe('2026-12-10')
  })

  it('una fecha y hora sin zona se toma como hora argentina', () => {
    expect(fechaDelPrecio('2026-12-10T23:59:00')).toBe('2026-12-10')
  })

  it('sin fecha, o con una que no se entiende, no hay fecha', () => {
    expect(fechaDelPrecio(null)).toBeNull()
    expect(fechaDelPrecio('cualquier cosa')).toBeNull()
  })
})

describe('armarPreciosDeMercado', () => {
  it('guarda el precio con la fecha del último operado, el ticker como clave y cada 1 (C148, C151)', () => {
    const { precios, problemas } = armarPreciosDeMercado(
      [accion, cedear],
      [respuesta(accion, especie('GGAL', 'ACCIONES', 'Pesos'), actual(6250.5)), respuesta(cedear, especie('AAPLD', 'CEDEARS', 'Dolares MEP'), actual(12.34))],
      HOY,
    )
    expect(problemas).toEqual([])
    expect(precios).toEqual([
      { instrumento_id: 'a', fecha: '2026-12-10', valor: '6250.5', cada: 1, moneda: 'ARS', fuente: FUENTE, clave: 'GGAL', mercado: 'ARG' },
      { instrumento_id: 'c', fecha: '2026-12-10', valor: '12.34', cada: 1, moneda: 'USD', fuente: FUENTE, clave: 'AAPLD', mercado: 'ARG' },
    ])
    expect(FUENTE).toBe('PPI')
  })

  it('el tipo y el ticker de la búsqueda se comparan sin distinguir mayúsculas, porque PPI los escribe de las dos formas', () => {
    const { precios } = armarPreciosDeMercado([accion], [respuesta(accion, especie('ggal', 'Acciones', 'Pesos'), actual(6250))], HOY)
    expect(precios.map((p) => p.clave)).toEqual(['GGAL'])
  })

  it('una ON va cada 100 de valor nominal (C152)', () => {
    const { precios } = armarPreciosDeMercado([on], [respuesta(on, especie('YCA6O', 'ON', 'Pesos'), actual(150000))], HOY)
    expect(precios[0]).toMatchObject({ cada: 100, valor: '150000' })
  })

  it('el precio del viernes consultado el domingo se guarda con la fecha del viernes (C153)', () => {
    const { precios } = armarPreciosDeMercado(
      [accion],
      [respuesta(accion, especie('GGAL', 'ACCIONES', 'Pesos'), actual(6200, '2026-12-11T20:00:00.000Z'))],
      '2026-12-13',
    )
    expect(precios[0]!.fecha).toBe('2026-12-11')
  })

  it('una especie en otra moneda no se guarda y el problema lo dice en palabras (C151)', () => {
    const { precios, problemas } = armarPreciosDeMercado(
      [cedear, accion],
      [respuesta(cedear, especie('AAPLD', 'CEDEARS', 'Pesos'), actual(15000)), respuesta(accion, especie('GGAL', 'ACCIONES', 'Pesos'), actual(6250))],
      HOY,
    )
    expect(precios.map((p) => p.clave)).toEqual(['GGAL'])
    expect(problemas).toEqual([{ instrumento: 'AAPLD', motivo: 'PPI tiene la especie AAPLD en pesos y está cargada en dólares' }])
  })

  it('una moneda que no se reconoce no se adivina (C151)', () => {
    const { precios, problemas } = armarPreciosDeMercado([cedear], [respuesta(cedear, especie('AAPLD', 'CEDEARS', 'Euros'), actual(10))], HOY)
    expect(precios).toEqual([])
    expect(problemas[0]!.motivo).toBe('PPI no dice en qué moneda está la especie AAPLD')
  })

  it('una especie que PPI no encuentra con ese ticker exacto y ese tipo no se guarda (C151, C156)', () => {
    const vacia = armarPreciosDeMercado([on], [respuesta(on, [], actual(100))], HOY)
    expect(vacia.precios).toEqual([])
    expect(vacia.problemas[0]!.motivo).toBe('PPI no encontró la especie YCA6O')
    // Otra especie parecida (AAPL en vez de AAPLD) no cuenta.
    const parecida = armarPreciosDeMercado([cedear], [respuesta(cedear, especie('AAPL', 'CEDEARS', 'Pesos'), actual(15000))], HOY)
    expect(parecida.problemas[0]!.motivo).toBe('PPI no encontró la especie AAPLD')
    // El mismo ticker de otro tipo tampoco.
    const otroTipo = armarPreciosDeMercado([accion], [respuesta(accion, especie('GGAL', 'CEDEARS', 'Pesos'), actual(1))], HOY)
    expect(otroTipo.problemas[0]!.motivo).toBe('PPI no encontró la especie GGAL')
  })

  it('un precio ausente, cero o negativo nunca se guarda (regla 5)', () => {
    for (const precio of [null, actual(0), actual(-5), { date: '2026-12-10T16:00:00Z' }, actual(Number.NaN)]) {
      const { precios, problemas } = armarPreciosDeMercado([accion], [respuesta(accion, especie('GGAL', 'ACCIONES', 'Pesos'), precio)], HOY)
      expect(precios).toEqual([])
      expect(problemas[0]!.motivo).toBe('PPI no devolvió un precio para GGAL')
    }
  })

  it('un precio sin fecha, o con fecha posterior a hoy, no se guarda', () => {
    const sinFecha = armarPreciosDeMercado([accion], [respuesta(accion, especie('GGAL', 'ACCIONES', 'Pesos'), { price: 10 })], HOY)
    expect(sinFecha.precios).toEqual([])
    expect(sinFecha.problemas[0]!.motivo).toBe('PPI devolvió el precio de GGAL sin una fecha válida')
    // La base rechazaría la corrida entera: se saltea solo ese.
    const futura = armarPreciosDeMercado([accion], [respuesta(accion, especie('GGAL', 'ACCIONES', 'Pesos'), actual(10, '2026-12-12T15:00:00Z'))], HOY)
    expect(futura.precios).toEqual([])
    expect(futura.problemas[0]!.motivo).toBe('PPI devolvió el precio de GGAL con fecha 12/12/2026, posterior a hoy')
  })

  it('un instrumento sin respuesta tiene su problema, y los demás se guardan', () => {
    const { precios, problemas } = armarPreciosDeMercado([accion, cedear], [respuesta(cedear, especie('AAPLD', 'CEDEARS', 'Dolares'), actual(12))], HOY)
    expect(precios.map((p) => p.clave)).toEqual(['AAPLD'])
    expect(problemas).toEqual([{ instrumento: 'GGAL', motivo: 'PPI no devolvió un precio para GGAL' }])
  })

  it('un precio que al redondear a 8 decimales da cero no se guarda, así no frena a los demás (revisión de código)', () => {
    const { precios, problemas } = armarPreciosDeMercado(
      [cedear, accion],
      [respuesta(cedear, especie('AAPLD', 'CEDEARS', 'USD'), actual(4e-9)), respuesta(accion, especie('GGAL', 'ACCIONES', 'Pesos'), actual(6250))],
      HOY,
    )
    expect(precios.map((p) => p.clave)).toEqual(['GGAL'])
    expect(problemas).toEqual([{ instrumento: 'AAPLD', motivo: 'PPI no devolvió un precio para AAPLD' }])
  })

  it('más de 8 decimales se redondean, porque la base los rechaza', () => {
    const { precios } = armarPreciosDeMercado([cedear], [respuesta(cedear, especie('AAPLD', 'CEDEARS', 'USD'), actual(0.123456789))], HOY)
    expect(precios[0]!.valor).toBe('0.12345679')
  })

  it('dos corridas con lo mismo dan lo mismo (C154)', () => {
    const entrada = [respuesta(accion, especie('GGAL', 'ACCIONES', 'Pesos'), actual(6250))]
    expect(armarPreciosDeMercado([accion], entrada, HOY)).toEqual(armarPreciosDeMercado([accion], entrada, HOY))
  })
})

describe('armarMailDeMercado (C156)', () => {
  it('sin problemas no hay mail', () => {
    expect(armarMailDeMercado([])).toBeNull()
  })

  it('con problemas nombra cada instrumento con su motivo', () => {
    const mail = armarMailDeMercado([
      { instrumento: 'YCA6O', motivo: 'PPI no encontró la especie YCA6O' },
      { instrumento: 'AAPLD', motivo: 'PPI tiene la especie AAPLD en pesos y está cargada en dólares' },
    ])
    expect(mail!.asunto).toBe('LemonHouse: 2 instrumentos sin precio')
    expect(mail!.texto).toContain('- YCA6O: PPI no encontró la especie YCA6O')
    expect(mail!.texto).toContain('- AAPLD: PPI tiene la especie AAPLD en pesos y está cargada en dólares')
    expect(mail!.texto).toContain('Los demás se guardaron igual.')
  })

  it('con uno solo habla en singular', () => {
    expect(armarMailDeMercado([{ instrumento: 'GGAL', motivo: 'x' }])!.asunto).toBe('LemonHouse: 1 instrumento sin precio')
  })
})

describe('armarMailDeFallaDeMercado (C156)', () => {
  it('dice en qué paso se cortó y por qué', () => {
    const mail = armarMailDeFallaDeMercado('Entrar a PPI', 'Unauthorized')
    expect(mail.asunto).toBe('LemonHouse: falló el pedido de precios de mercado')
    expect(mail.texto).toContain('se cortó en el paso "Entrar a PPI"')
    expect(mail.texto).toContain('Motivo: Unauthorized')
    expect(mail.texto).toContain('La app sigue mostrando los últimos precios con su fecha')
    // El pedido que falló ya ocupó los 20 minutos: no se reintenta en la próxima apertura (revisión de código).
    expect(mail.texto).toContain('vuelve a intentar a los 20 minutos')
    expect(mail.texto).not.toContain('la próxima vez que alguien la abra')
  })
})

describe('leerReserva (C149, C158)', () => {
  it('pide solo si la base dijo true', () => {
    expect(leerReserva({ statusCode: 200, body: true })).toBe('pedir')
    expect(leerReserva({ statusCode: 200, body: false })).toBe('reciente')
  })

  it('cualquier otra cosa es rechazo: sin sesión, alguien de afuera o una respuesta rara', () => {
    expect(leerReserva({ statusCode: 401, body: { message: 'JWT expired' } })).toBe('rechazado')
    expect(leerReserva({ statusCode: 403, body: { code: '42501' } })).toBe('rechazado')
    expect(leerReserva({ statusCode: 200, body: 'true' })).toBe('rechazado')
    expect(leerReserva({ statusCode: 200, body: null })).toBe('rechazado')
    expect(leerReserva(null)).toBe('rechazado')
  })
})

describe('respuestaDePpi', () => {
  it('toma el cuerpo de lo que salió bien y deja null lo que falló', () => {
    const busqueda = { statusCode: 200, body: especie('GGAL', 'ACCIONES', 'Pesos') }
    const fallida = { statusCode: 500, body: { message: 'error' } }
    expect(respuestaDePpi('a', busqueda, fallida)).toEqual({ instrumento_id: 'a', busqueda: busqueda.body, actual: null })
    expect(respuestaDePpi('a', null, undefined)).toEqual({ instrumento_id: 'a', busqueda: null, actual: null })
  })

  it('un instrumento cuyo pedido falló queda con su problema y no frena a los demás', () => {
    const respuestas = [
      respuestaDePpi('a', { statusCode: 200, body: especie('GGAL', 'ACCIONES', 'Pesos') }, { statusCode: 500, body: {} }),
      respuestaDePpi('c', { statusCode: 200, body: especie('AAPLD', 'CEDEARS', 'Dolares') }, { statusCode: 200, body: actual(12) }),
    ]
    const { precios, problemas } = armarPreciosDeMercado([accion, cedear], respuestas, HOY)
    expect(precios.map((p) => p.clave)).toEqual(['AAPLD'])
    expect(problemas).toEqual([{ instrumento: 'GGAL', motivo: 'PPI no devolvió un precio para GGAL' }])
  })
})
