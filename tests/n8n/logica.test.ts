// T4 (precio de los FCI). La lógica del flujo de las 23:30: de lo que contesta
// el servicio de cuotapartes a lo que se guarda y a lo que dice el mail. El
// flujo de n8n solo pasa datos de un nodo a otro: las decisiones están acá.
import { describe, expect, it } from 'vitest'
import {
  DIAS_PLANILLA_VIEJA,
  INICIO_DEL_HISTORICO,
  armarMail,
  armarMailDeFalla,
  armarPrecios,
  fondosAPedir,
  partirEnPedidos,
  pedidosDeHistorico,
} from '../../n8n/logica.js'

type Instrumento = {
  id: string
  tipo: string
  ticker: string
  moneda: 'ARS' | 'USD'
  codigo_cafci: string | null
  clave: string | null
  ultima_fecha: string | null
}

const fondo = (id: string, codigo: string | null, cambios: Partial<Instrumento> = {}): Instrumento => ({
  id,
  tipo: 'FCI',
  ticker: `FONDO${id}`,
  moneda: 'ARS',
  codigo_cafci: codigo,
  clave: codigo,
  ultima_fecha: '2026-11-30',
  ...cambios,
})

const ok = (codigo: string, fecha: string, valor: string, moneda = 'ARS') => ({
  codigo,
  estado: 'ok',
  fondo: 'Fondo',
  fecha,
  valor,
  cada: 1000,
  moneda,
})

describe('qué se pide', () => {
  it('solo los FCI con código CAFCI: un FCI sin código y los demás instrumentos no se piden', () => {
    const lista = [
      fondo('1', '1234'),
      fondo('2', null),
      { ...fondo('3', null), tipo: 'CEDEAR', ticker: 'EJEM', clave: 'EJEM' },
    ]
    expect(fondosAPedir(lista).map((f: Instrumento) => f.id)).toEqual(['1'])
  })

  it('250 códigos se piden en tres partes y ninguno queda afuera', () => {
    const codigos = Array.from({ length: 250 }, (_, i) => String(1000 + i))
    const partes = partirEnPedidos(codigos)
    expect(partes.map((p: string[]) => p.length)).toEqual([100, 100, 50])
    expect(partes.flat()).toEqual(codigos)
  })

  it('un código repetido se pide una sola vez', () => {
    expect(partirEnPedidos(['1', '2', '1'])).toEqual([['1', '2']])
  })

  it('C109, C110. un FCI sin ningún valor guardado pide el histórico desde el 19/10/2026', () => {
    const pedidos = pedidosDeHistorico([fondo('1', '1234', { ultima_fecha: null }), fondo('2', '5678', { ultima_fecha: '2026-12-02' })], '2026-12-03')
    expect(INICIO_DEL_HISTORICO).toBe('2026-10-19')
    expect(pedidos).toEqual([{ codigos: ['1234'], desde: '2026-10-19', hasta: '2026-12-03' }])
  })

  it('C110. un FCI con el valor de ayer no pide nada', () => {
    expect(pedidosDeHistorico([fondo('1', '1234', { ultima_fecha: '2026-12-02' })], '2026-12-03')).toEqual([])
  })

  it('C121. un hueco de días pide desde el día siguiente al último valor guardado', () => {
    const pedidos = pedidosDeHistorico([fondo('1', '1234', { ultima_fecha: '2026-11-30' })], '2026-12-03')
    expect(pedidos).toEqual([{ codigos: ['1234'], desde: '2026-12-01', hasta: '2026-12-03' }])
  })

  it('C121. un lunes pide desde el sábado: el servicio contesta sin valores y no se guarda ni se rellena nada', () => {
    // Lunes 30/11 a la noche. El último valor es el del viernes 27/11. Desde acá no se sabe que el sábado y el
    // domingo no se publican, así que se pide: no devuelve valores para esos días y no se rellena nada.
    const pedidos = pedidosDeHistorico([fondo('1', '1234', { ultima_fecha: '2026-11-27' })], '2026-11-30')
    expect(pedidos).toEqual([{ codigos: ['1234'], desde: '2026-11-28', hasta: '2026-11-30' }])
  })

  it('C121. fondos con distinto último valor se piden por separado, y los que coinciden juntos', () => {
    const lista = [
      fondo('1', '1111', { ultima_fecha: '2026-11-20' }),
      fondo('2', '2222', { ultima_fecha: '2026-11-20' }),
      fondo('3', '3333', { ultima_fecha: null }),
      fondo('4', '4444', { ultima_fecha: '2026-12-02' }),
    ]
    const pedidos = pedidosDeHistorico(lista, '2026-12-03')
    expect(pedidos).toEqual([
      { codigos: ['3333'], desde: '2026-10-19', hasta: '2026-12-03' },
      { codigos: ['1111', '2222'], desde: '2026-11-21', hasta: '2026-12-03' },
    ])
  })

  it('un histórico de más de 400 días se pide por tramos que no se pisan ni dejan huecos', () => {
    const pedidos = pedidosDeHistorico([fondo('1', '1234', { ultima_fecha: null })], '2028-03-01', '2026-10-19')
    expect(pedidos.length).toBeGreaterThan(1)
    expect(pedidos[0]!.desde).toBe('2026-10-19')
    expect(pedidos.at(-1)!.hasta).toBe('2028-03-01')
    for (let i = 1; i < pedidos.length; i++) {
      const anterior = Date.parse(pedidos[i - 1]!.hasta)
      expect(Date.parse(pedidos[i]!.desde) - anterior).toBe(86_400_000)
    }
    for (const p of pedidos) expect((Date.parse(p.hasta) - Date.parse(p.desde)) / 86_400_000).toBeLessThanOrEqual(399)
  })

  it('más de 100 fondos sin histórico se piden por partes', () => {
    const lista = Array.from({ length: 130 }, (_, i) => fondo(String(i), String(2000 + i), { ultima_fecha: null }))
    const pedidos = pedidosDeHistorico(lista, '2026-12-03')
    expect(pedidos.map((p: { codigos: string[] }) => p.codigos.length)).toEqual([100, 30])
  })
})

describe('qué se guarda', () => {
  it('C105. el último valor se guarda con la fecha del valor, no la de la corrida', () => {
    const { precios, problemas } = armarPrecios([fondo('1', '1234')], [ok('1234', '2026-12-02', '2345678.9')], [])
    expect(problemas).toEqual([])
    expect(precios).toEqual([
      {
        instrumento_id: '1',
        fecha: '2026-12-02',
        valor: '2345678.9',
        cada: 1000,
        moneda: 'ARS',
        fuente: 'CAFCI',
        clave: '1234',
      },
    ])
  })

  it('C106. un fin de semana el servicio repite la fecha del viernes y no se inventa una de hoy', () => {
    const { precios } = armarPrecios([fondo('1', '1234')], [ok('1234', '2026-11-27', '2345678.9')], [])
    expect(precios.map((p: { fecha: string }) => p.fecha)).toEqual(['2026-11-27'])
  })

  it('C108. dos corridas con lo mismo dan la misma lista, sin repetidos', () => {
    const lista = [fondo('1', '1234')]
    const ultimo = [ok('1234', '2026-12-02', '10')]
    const serie = [
      {
        codigo: '1234',
        estado: 'ok',
        valores: [
          { fecha: '2026-12-01', valor: '9', moneda: 'ARS' },
          { fecha: '2026-12-02', valor: '10', moneda: 'ARS' },
        ],
      },
    ]
    const una = armarPrecios(lista, ultimo, serie)
    expect(una.precios.map((p: { fecha: string }) => p.fecha)).toEqual(['2026-12-01', '2026-12-02'])
    expect(armarPrecios(lista, ultimo, serie)).toEqual(una)
  })

  it('C109. el histórico guarda cada día con valor, con la fecha de cada uno y sin rellenar huecos', () => {
    const serie = [
      {
        codigo: '1234',
        estado: 'ok',
        valores: [
          { fecha: '2026-10-19', valor: '100', moneda: 'ARS' },
          { fecha: '2026-10-21', valor: '101', moneda: 'ARS' },
        ],
      },
    ]
    const { precios } = armarPrecios([fondo('1', '1234', { ultima_fecha: null })], [], serie)
    expect(precios.map((p: { fecha: string }) => p.fecha)).toEqual(['2026-10-19', '2026-10-21'])
  })

  it('C107. un valor en otra moneda no entra, y el problema nombra el fondo, su código y las monedas', () => {
    const { precios, problemas } = armarPrecios(
      [fondo('1', '1234'), fondo('2', '5678')],
      [ok('1234', '2026-12-02', '10', 'USD'), ok('5678', '2026-12-02', '20')],
      [],
    )
    expect(precios.map((p: { instrumento_id: string }) => p.instrumento_id)).toEqual(['2'])
    expect(problemas).toHaveLength(1)
    expect(problemas[0]).toMatchObject({ fondo: 'FONDO1', codigo: '1234' })
    expect(problemas[0]!.motivo).toBe('El código 1234 viene en dólares y el fondo está cargado en pesos')
  })

  it('C107. una moneda desconocida no se adivina: no entra y avisa', () => {
    const { precios, problemas } = armarPrecios([fondo('1', '1234')], [ok('1234', '2026-12-02', '10', 'desconocida')], [])
    expect(precios).toEqual([])
    expect(problemas[0]!.motivo).toBe('El código 1234 viene con una moneda que no se reconoce')
  })

  it('C107. en un histórico, el día en otra moneda no entra y los demás sí, con un solo aviso', () => {
    const serie = [
      {
        codigo: '1234',
        estado: 'ok',
        valores: [
          { fecha: '2026-10-19', valor: '100', moneda: 'ARS' },
          { fecha: '2026-10-20', valor: '1', moneda: 'USD' },
          { fecha: '2026-10-21', valor: '2', moneda: 'USD' },
        ],
      },
    ]
    const { precios, problemas } = armarPrecios([fondo('1', '1234', { ultima_fecha: null })], [], serie)
    expect(precios.map((p: { fecha: string }) => p.fecha)).toEqual(['2026-10-19'])
    expect(problemas).toHaveLength(1)
  })

  it('un dólar contra un peso nunca se mezcla: el mismo código en dos fondos se valida con la moneda de cada uno', () => {
    const lista = [fondo('1', '1234'), fondo('2', '1234', { moneda: 'USD', ticker: 'FONDOUSD' })]
    const { precios, problemas } = armarPrecios(lista, [ok('1234', '2026-12-02', '10', 'ARS')], [])
    expect(precios.map((p: { instrumento_id: string }) => p.instrumento_id)).toEqual(['1'])
    expect(problemas.map((p: { fondo: string }) => p.fondo)).toEqual(['FONDOUSD'])
  })

  it('regla 5. lo que no es ok nunca se convierte en un valor, y los demás fondos se guardan igual', () => {
    const lista = [fondo('1', '1111'), fondo('2', '2222'), fondo('3', '3333'), fondo('4', '4444')]
    const ultimo = [
      { codigo: '1111', estado: 'no_encontrado' },
      { codigo: '2222', estado: 'sin_valor' },
      { codigo: '3333', estado: 'invalido' },
      ok('4444', '2026-12-02', '10'),
    ]
    const { precios, problemas } = armarPrecios(lista, ultimo, [])
    expect(precios.map((p: { instrumento_id: string }) => p.instrumento_id)).toEqual(['4'])
    expect(problemas.map((p: { motivo: string }) => p.motivo)).toEqual([
      'El código 1111 no existe en la CAFCI',
      'La CAFCI no publica valor para el código 2222',
      'El código 3333 no es un código válido',
    ])
  })

  it('un código que el servicio no devolvió se nombra: ningún fondo queda sin pedir en silencio', () => {
    const { problemas } = armarPrecios([fondo('1', '1234')], [], [])
    expect(problemas[0]!.motivo).toBe('El servicio no devolvió ningún valor para el código 1234')
  })

  it('un fondo con histórico no avisa dos veces por lo mismo', () => {
    const { problemas } = armarPrecios(
      [fondo('1', '1234', { ultima_fecha: null })],
      [{ codigo: '1234', estado: 'no_encontrado' }],
      [{ codigo: '1234', estado: 'no_encontrado', valores: [] }],
    )
    expect(problemas).toHaveLength(1)
  })
})

describe('qué dice el mail', () => {
  const planilla = (fecha: string | null) => ({ fecha_planilla: fecha, cargada_en: null, aviso: null })

  it('C112. sin problemas y con planilla al día no hay mail', () => {
    expect(armarMail([], planilla('2026-12-02'), '2026-12-03')).toBeNull()
  })

  it('C112. lista cada fondo con su motivo en palabras', () => {
    const mail = armarMail(
      [
        { fondo: 'FONDO1', codigo: '1234', motivo: 'El código 1234 no existe en la CAFCI' },
        { fondo: 'FONDO2', codigo: '5678', motivo: 'La CAFCI no publica valor para el código 5678' },
      ],
      planilla('2026-12-02'),
      '2026-12-03',
    )
    expect(mail?.asunto).toBe('LemonHouse: 2 fondos sin valor')
    expect(mail?.texto).toContain('FONDO1: El código 1234 no existe en la CAFCI')
    expect(mail?.texto).toContain('FONDO2: La CAFCI no publica valor para el código 5678')
  })

  it('con un solo fondo el asunto va en singular', () => {
    const mail = armarMail([{ fondo: 'F', codigo: '1', motivo: 'm' }], planilla('2026-12-02'), '2026-12-03')
    expect(mail?.asunto).toBe('LemonHouse: 1 fondo sin valor')
  })

  it('C113. una planilla de más de 4 días avisa aunque todos los fondos hayan recibido valor', () => {
    expect(DIAS_PLANILLA_VIEJA).toBe(4)
    const mail = armarMail([], planilla('2026-11-28'), '2026-12-03')
    expect(mail?.asunto).toBe('LemonHouse: la planilla de la CAFCI está vieja')
    expect(mail?.texto).toContain('28/11/2026')
    expect(mail?.texto).toContain('5 días')
  })

  it('C113. 4 días justos no avisa, y 5 sí', () => {
    expect(armarMail([], planilla('2026-11-29'), '2026-12-03')).toBeNull()
    expect(armarMail([], planilla('2026-11-28'), '2026-12-03')).not.toBeNull()
  })

  it('C113. un servicio sin ninguna planilla avisa', () => {
    expect(armarMail([], planilla(null), '2026-12-03')?.texto).toContain('ninguna planilla')
  })

  it('con problemas y planilla vieja, el mail dice las dos cosas', () => {
    const mail = armarMail([{ fondo: 'F', codigo: '1', motivo: 'm' }], planilla('2026-11-20'), '2026-12-03')
    expect(mail?.texto).toContain('F: m')
    expect(mail?.texto).toContain('20/11/2026')
  })

  it('C111. el mail de una corrida que falló dice qué paso falló y por qué', () => {
    const mail = armarMailDeFalla('Pedir los últimos valores', 'connect ECONNREFUSED')
    expect(mail.asunto).toBe('LemonHouse: falló la corrida de precios')
    expect(mail.texto).toContain('Pedir los últimos valores')
    expect(mail.texto).toContain('connect ECONNREFUSED')
    expect(mail.texto).toContain('últimos valores')
  })
})
