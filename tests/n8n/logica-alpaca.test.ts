// T3 (precio de USA y cripto). La lógica de Alpaca y de las dos fuentes juntas:
// qué se le pide a cada una, qué precio se toma de la respuesta y qué se avisa
// si una falla. Diciembre de 2026: Nueva York está en UTC-5, la rueda va de
// 14:30 a 21:00 UTC, y el 11 es viernes.
import { describe, expect, it } from 'vitest'
import {
  FUENTE_ALPACA,
  armarMailDeFallaDeFuentes,
  armarPrecios,
  armarPreciosDeCripto,
  armarPreciosDeUsa,
  fallaDeFuente,
  instrumentosCripto,
  instrumentosDeMercado,
  instrumentosAPedir,
  instrumentosDeUsa,
  paresDeCripto,
  pedidoAAlpaca,
  precioDeCripto,
  precioDeUsa,
  simbolosDeUsa,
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

const instrumento = (id: string, tipo: string, ticker: string, moneda: 'ARS' | 'USD', mercado: string): Instrumento => ({
  id,
  tipo,
  ticker,
  moneda,
  codigo_cafci: null,
  clave: ticker,
  ultima_fecha: null,
  precio_cada: tipo === 'ON' ? 100 : 1,
  mercado,
})

const HOY = '2026-12-11'
const ggal = instrumento('a', 'ACCION', 'GGAL', 'ARS', 'ARG')
const crm = instrumento('u', 'ACCION', 'CRM', 'USD', 'USA')
const spy = instrumento('e', 'ETF', 'SPY', 'USD', 'USA')
const etfAr = instrumento('x', 'ETF', 'ETFAR', 'ARS', 'ARG')
const btc = instrumento('b', 'CRIPTO', 'BTC', 'USD', 'CRIPTO')
const eth = instrumento('h', 'CRIPTO', 'ETH', 'USD', 'CRIPTO')

const barra = (dia: string, c: number) => ({ t: `${dia}T05:00:00Z`, o: c, h: c, l: c, c, v: 1000 })
const operacion = (t: string, p: number) => ({ t, p, s: 10, x: 'V' })
/** Un snapshot de acción: última operación y barras del día y del anterior. */
const snapshot = (latestTrade: unknown, dailyBar: unknown, prevDailyBar: unknown) => ({ latestTrade, dailyBar, prevDailyBar })

describe('qué se le pide a cada fuente (C148 modificado)', () => {
  it('PPI pide solo lo argentino: ni una acción de USA, ni un ETF, ni una cripto', () => {
    expect(instrumentosDeMercado([ggal, crm, spy, etfAr, btc])).toEqual([ggal])
  })

  it('a Alpaca van las acciones y los ETF de USA, y un ETF argentino no va a ninguna', () => {
    expect(instrumentosDeUsa([ggal, crm, spy, etfAr, btc])).toEqual([crm, spy])
    expect(simbolosDeUsa([crm, spy])).toBe('CRM,SPY')
  })

  it('la cripto va sola, como par contra el dólar (C172)', () => {
    expect(instrumentosCripto([ggal, crm, btc, eth])).toEqual([btc, eth])
    expect(paresDeCripto([btc, eth])).toBe('BTC/USD,ETH/USD')
  })
})

describe('lo que arma el flujo antes de pedir', () => {
  it('se pide lo de las tres fuentes, y nada de lo que no tiene fuente', () => {
    const fci = { ...instrumento('f', 'FCI', 'FONDO', 'ARS', 'ARG'), codigo_cafci: '1', clave: '1' }
    expect(instrumentosAPedir([ggal, crm, fci, etfAr, btc])).toEqual([ggal, crm, btc])
  })

  it('el pedido a Alpaca dice qué símbolos y pares pedir, y si hay algo para PPI', () => {
    expect(pedidoAAlpaca([ggal, crm, spy, btc])).toEqual({ simbolos: 'CRM,SPY', pares: 'BTC/USD', hayArgentina: true })
    expect(pedidoAAlpaca([btc])).toEqual({ simbolos: '', pares: 'BTC/USD', hayArgentina: false })
  })
})

describe('precioDeUsa (C167, C168)', () => {
  const ayer = barra('2026-12-09', 100)
  const hoy = barra('2026-12-10', 102)

  it('en rueda es la última operación, con su día de Nueva York (C167)', () => {
    const s = snapshot(operacion('2026-12-10T17:45:00.123456789Z', 101.5), hoy, ayer)
    expect(precioDeUsa(s, '2026-12-10T18:00:00Z')).toEqual({ valor: 101.5, fecha: '2026-12-10' })
  })

  it('antes de la apertura es el cierre de la rueda anterior, aunque haya operaciones previas (C168)', () => {
    const s = snapshot(operacion('2026-12-10T12:55:00Z', 99), barra('2026-12-10', 99), ayer)
    expect(precioDeUsa(s, '2026-12-10T13:00:00Z')).toEqual({ valor: 100, fecha: '2026-12-09' })
  })

  it('después del cierre es el cierre del día, no la operación de after-market (C168)', () => {
    const s = snapshot(operacion('2026-12-10T21:50:00Z', 105), hoy, ayer)
    expect(precioDeUsa(s, '2026-12-10T22:00:00Z')).toEqual({ valor: 102, fecha: '2026-12-10' })
  })

  it('el sábado es el cierre del viernes, con la fecha del viernes (C168)', () => {
    const s = snapshot(operacion('2026-12-11T23:00:00Z', 111), barra('2026-12-11', 110), barra('2026-12-10', 102))
    expect(precioDeUsa(s, '2026-12-12T18:00:00Z')).toEqual({ valor: 110, fecha: '2026-12-11' })
  })

  it('a las 22:30 de Argentina del viernes la fecha es ese viernes en Nueva York', () => {
    const s = snapshot(operacion('2026-12-11T20:59:00Z', 109), barra('2026-12-11', 110), barra('2026-12-10', 102))
    expect(precioDeUsa(s, '2026-12-12T01:30:00Z')).toEqual({ valor: 110, fecha: '2026-12-11' })
  })

  it('en un feriado de USA (Thanksgiving, jueves 26/11) es el cierre de la última rueda (C168)', () => {
    const s = snapshot(operacion('2026-11-25T20:59:00Z', 99), barra('2026-11-25', 100), barra('2026-11-24', 98))
    expect(precioDeUsa(s, '2026-11-26T18:00:00Z')).toEqual({ valor: 100, fecha: '2026-11-25' })
  })

  it('sin precio, o con cero, no hay precio (regla 5)', () => {
    expect(precioDeUsa(snapshot(null, null, null), '2026-12-10T18:00:00Z')).toBeNull()
    expect(precioDeUsa(snapshot(operacion('2026-12-10T17:45:00Z', 0), null, null), '2026-12-10T18:00:00Z')).toBeNull()
    expect(precioDeUsa(null, '2026-12-10T18:00:00Z')).toBeNull()
  })
})

describe('precioDeCripto (C173)', () => {
  it('es la última operación, con el día argentino en que se operó', () => {
    // 02:30 UTC del 11 son las 23:30 del 10 en Argentina.
    expect(precioDeCripto({ latestTrade: operacion('2026-12-11T02:30:00.5Z', 97000.12) })).toEqual({
      valor: 97000.12,
      fecha: '2026-12-10',
    })
  })

  it('sin operación o con precio cero no hay precio (regla 5)', () => {
    expect(precioDeCripto({ latestTrade: null })).toBeNull()
    expect(precioDeCripto({ latestTrade: operacion('2026-12-11T02:30:00Z', 0) })).toBeNull()
    expect(precioDeCripto(undefined)).toBeNull()
  })
})

describe('armarPreciosDeUsa (C167, C169)', () => {
  const respuesta = {
    CRM: snapshot(operacion('2026-12-11T17:00:00Z', 250.25), barra('2026-12-11', 251), barra('2026-12-10', 249)),
  }

  it('guarda en dólares, cada 1, con Alpaca como fuente y el ticker como clave', () => {
    const { precios, problemas } = armarPreciosDeUsa([crm], respuesta, '2026-12-11T18:00:00Z', HOY)
    expect(FUENTE_ALPACA).toBe('Alpaca')
    expect(precios).toEqual([
      { instrumento_id: 'u', fecha: '2026-12-11', valor: '250.25', cada: 1, moneda: 'USD', fuente: 'Alpaca', clave: 'CRM', mercado: 'USA' },
    ])
    expect(problemas).toEqual([])
  })

  it('un ticker que no vino o sin precio pasa a problemas, y los demás se guardan (C169)', () => {
    const crmx = instrumento('z', 'ACCION', 'CRMX', 'USD', 'USA')
    const { precios, problemas } = armarPreciosDeUsa(
      [crm, crmx, spy],
      { ...respuesta, SPY: snapshot(null, null, null) },
      '2026-12-11T18:00:00Z',
      HOY,
    )
    expect(precios.map((p: { clave: string }) => p.clave)).toEqual(['CRM'])
    expect(problemas).toEqual([
      { instrumento: 'CRMX', motivo: 'Alpaca no encontró el ticker CRMX' },
      { instrumento: 'SPY', motivo: 'Alpaca no devolvió un precio para SPY' },
    ])
  })

  it('un instrumento de USA en pesos nunca recibe precio (regla 2)', () => {
    const enPesos = { ...crm, moneda: 'ARS' as const }
    const { precios, problemas } = armarPreciosDeUsa([enPesos], respuesta, '2026-12-11T18:00:00Z', HOY)
    expect(precios).toEqual([])
    expect(problemas[0]!.motivo).toBe('CRM está cargada en pesos y Alpaca la cotiza en dólares')
  })

  it('un precio con fecha posterior a hoy no se guarda', () => {
    const { precios, problemas } = armarPreciosDeUsa([crm], respuesta, '2026-12-11T18:00:00Z', '2026-12-10')
    expect(precios).toEqual([])
    expect(problemas[0]!.motivo).toBe('Alpaca devolvió el precio de CRM con fecha 11/12/2026, posterior a hoy')
  })
})

describe('armarPreciosDeCripto (C172, C174)', () => {
  const respuesta = { snapshots: { 'BTC/USD': { latestTrade: operacion('2026-12-11T12:00:00Z', 97000.5) } } }

  it('guarda el par en dólares, con el ticker como clave (C172)', () => {
    const { precios, problemas } = armarPreciosDeCripto([btc], respuesta, HOY)
    expect(precios).toEqual([
      { instrumento_id: 'b', fecha: '2026-12-11', valor: '97000.5', cada: 1, moneda: 'USD', fuente: 'Alpaca', clave: 'BTC', mercado: 'CRIPTO' },
    ])
    expect(problemas).toEqual([])
  })

  it('un par que Alpaca no tiene pasa a problemas y no frena a los demás (C174)', () => {
    const xyz = instrumento('y', 'CRIPTO', 'XYZ', 'USD', 'CRIPTO')
    const { precios, problemas } = armarPreciosDeCripto([btc, xyz], respuesta, HOY)
    expect(precios).toHaveLength(1)
    expect(problemas).toEqual([{ instrumento: 'XYZ', motivo: 'Alpaca no tiene el par XYZ/USD' }])
  })
})

describe('fallaDeFuente', () => {
  it('una respuesta 200 no es falla', () => {
    expect(fallaDeFuente('Alpaca', 'al pedido de la cripto', { statusCode: 200, body: {} })).toBeNull()
  })

  it('otro código o un error del nodo es falla, y dice la fuente (C156 modificado)', () => {
    expect(fallaDeFuente('Alpaca', 'al pedido de las acciones y los ETF de USA', { statusCode: 401, body: {} })).toBe(
      'Alpaca no respondió al pedido de las acciones y los ETF de USA (código 401)',
    )
    expect(fallaDeFuente('PPI', 'al ingreso', { error: { message: 'Credentials not found' } })).toBe(
      'PPI no respondió al ingreso: Credentials not found',
    )
    expect(fallaDeFuente('PPI', 'al ingreso', undefined)).toBe('PPI no respondió al ingreso')
  })
})

describe('armarPrecios: las fuentes son independientes (C155 y C156 modificados)', () => {
  const especie = (ticker: string) => [{ ticker, currency: 'Pesos', type: 'ACCIONES' }]
  const ppiBien = {
    login: { statusCode: 200, body: { accessToken: 'x' } },
    respuestas: [{ instrumento_id: 'a', busqueda: especie('GGAL'), actual: { price: 7000, date: '2026-12-11T16:00:00Z' } }],
  }
  const usaBien = {
    statusCode: 200,
    body: { CRM: snapshot(operacion('2026-12-11T17:00:00Z', 250), barra('2026-12-11', 251), barra('2026-12-10', 249)) },
  }
  const criptoBien = { statusCode: 200, body: { snapshots: { 'BTC/USD': { latestTrade: operacion('2026-12-11T12:00:00Z', 97000) } } } }
  const base = { instrumentos: [ggal, crm, btc], ahora: '2026-12-11T18:00:00Z', hoy: HOY }

  it('con todo bien junta los precios de las tres respuestas, sin mails', () => {
    const r = armarPrecios({ ...base, ppi: ppiBien, usa: usaBien, cripto: criptoBien })
    expect(r.precios.map((p: { clave: string; fuente: string }) => `${p.fuente}:${p.clave}`)).toEqual([
      'PPI:GGAL',
      'Alpaca:CRM',
      'Alpaca:BTC',
    ])
    expect(r.fallas).toEqual([])
    expect(r.mail).toBeNull()
    expect(r.mailDeFalla).toBeNull()
  })

  it('si Alpaca falla, PPI guarda igual, y el aviso es de falla, no de cada instrumento', () => {
    const r = armarPrecios({ ...base, ppi: ppiBien, usa: { statusCode: 401, body: {} }, cripto: criptoBien })
    expect(r.precios.map((p: { clave: string }) => p.clave)).toEqual(['GGAL', 'BTC'])
    expect(r.problemas).toEqual([])
    expect(r.fallas).toEqual(['Alpaca no respondió al pedido de las acciones y los ETF de USA (código 401)'])
    expect(r.mailDeFalla!.texto).toContain('Alpaca no respondió')
  })

  it('si PPI no deja entrar, Alpaca guarda igual', () => {
    const r = armarPrecios({ ...base, ppi: { login: { error: { message: 'Unauthorized' } }, respuestas: [] }, usa: usaBien, cripto: null })
    expect(r.precios.map((p: { clave: string }) => p.clave)).toEqual(['CRM'])
    expect(r.problemas).toEqual([])
    expect(r.fallas).toEqual(['PPI no respondió al ingreso: Unauthorized'])
  })

  it('una fuente que no se pidió (null) no es falla ni deja problemas', () => {
    const r = armarPrecios({ ...base, instrumentos: [ggal], ppi: ppiBien, usa: null, cripto: null })
    expect(r.fallas).toEqual([])
    expect(r.problemas).toEqual([])
    expect(r.precios).toHaveLength(1)
  })

  it('los problemas de cada fuente van al mismo mail, cada uno con su fuente (C156 modificado)', () => {
    const r = armarPrecios({
      ...base,
      instrumentos: [ggal, crm, btc],
      ppi: { ...ppiBien, respuestas: [] },
      usa: { statusCode: 200, body: {} },
      cripto: { statusCode: 200, body: { snapshots: {} } },
    })
    expect(r.mail!.texto).toContain('GGAL: PPI no devolvió un precio para GGAL')
    expect(r.mail!.texto).toContain('CRM: Alpaca no encontró el ticker CRM')
    expect(r.mail!.texto).toContain('BTC: Alpaca no tiene el par BTC/USD')
  })
})

describe('armarMailDeFallaDeFuentes (C156 modificado)', () => {
  it('sin fallas no hay mail', () => {
    expect(armarMailDeFallaDeFuentes([])).toBeNull()
  })

  it('nombra cada falla y dice que lo demás se guardó', () => {
    const mail = armarMailDeFallaDeFuentes(['Alpaca no respondió al pedido de la cripto (código 500)'])
    expect(mail!.asunto).toBe('LemonHouse: una fuente de precios no respondió')
    expect(mail!.texto).toContain('- Alpaca no respondió al pedido de la cripto (código 500)')
    expect(mail!.texto).toContain('Los precios de las demás fuentes se guardaron igual.')
    expect(mail!.texto).toContain('Este aviso llega una vez por día como mucho.')
  })
})
