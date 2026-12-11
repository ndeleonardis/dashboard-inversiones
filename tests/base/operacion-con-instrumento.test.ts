import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { errorDe } from './ayudas.ts'
import { crearBase, type BaseDePrueba, type Consultor } from './crear-base.ts'

let base: BaseDePrueba
let ana: Consultor
let cuenta: string

beforeAll(async () => {
  base = await crearBase()
  const [persona] = await base.admin.consultar<{ id: string }>(
    `insert into persona (nombre, email) values ('Ana', 'ana@example.com') returning id`,
  )
  const [tipo] = await base.admin.consultar<{ id: string }>(`select id from tipo_cuenta where nombre = 'Banco'`)
  const [fila] = await base.admin.consultar<{ id: string }>(
    `insert into cuenta (persona_id, tipo_cuenta_id, entidad) values ($1, $2, 'Broker Ejemplo') returning id`,
    [persona!.id, tipo!.id],
  )
  cuenta = fila!.id
  ana = base.conSesion('ana@example.com')
})

afterAll(async () => {
  await base.cerrar()
})

type Guardar = {
  cuenta?: string | null
  operacion?: string
  cantidad?: number
  tipo: string
  ticker: string
  moneda?: 'ARS' | 'USD'
  vencimiento?: string
  codigo_cafci?: string
  ratio?: number
}

/** Llama a guardar_operacion_con_instrumento como lo hace la app. Devuelve el id de la operación. */
async function guardar(datos: Guardar, quien: Consultor = ana): Promise<string> {
  const [fila] = await quien.consultar<{ id: string }>(
    `select public.guardar_operacion_con_instrumento(
       p_cuenta_id => $1, p_tipo_operacion => $2, p_fecha => '2026-03-15', p_cantidad => $3, p_precio_unitario => 100,
       p_comision => 5, p_tipo => $4, p_ticker => $5, p_nombre => 'Ejemplo', p_moneda => $6, p_vencimiento => $7,
       p_codigo_cafci => $8, p_ratio => $9
     ) as id`,
    [
      datos.cuenta === undefined ? cuenta : datos.cuenta,
      datos.operacion ?? 'COMPRA',
      datos.cantidad ?? 10,
      datos.tipo,
      datos.ticker,
      datos.moneda ?? 'ARS',
      datos.vencimiento ?? null,
      datos.codigo_cafci ?? null,
      datos.ratio ?? null,
    ],
  )
  return fila!.id
}

const instrumentoConTicker = (ticker: string) =>
  base.admin.consultar<{ id: string; tipo: string; moneda: string; creado_por: string }>(
    `select id, tipo, moneda, creado_por from instrumento where ticker = $1`,
    [ticker],
  )

const operacion = (id: string) =>
  base.admin.consultar<Record<string, unknown>>(`select * from operacion where id = $1`, [id])

describe('compra con un instrumento nuevo (cambio instrumento-en-la-operacion)', () => {
  it('guarda el instrumento y la operación, los dos con la autoría de quien cargó (C83, C85)', async () => {
    const id = await guardar({ tipo: 'CEDEAR', ticker: 'nuevouno' })
    const [instrumento] = await instrumentoConTicker('NUEVOUNO')
    expect(instrumento).toMatchObject({ tipo: 'CEDEAR', creado_por: 'ana@example.com' })
    const [fila] = await operacion(id)
    expect(fila).toMatchObject({
      cuenta_id: cuenta,
      instrumento_id: instrumento!.id,
      tipo: 'COMPRA',
      creado_por: 'ana@example.com',
    })
    expect({ cantidad: Number(fila?.cantidad), precio: Number(fila?.precio_unitario), comision: Number(fila?.comision) }).toEqual({
      cantidad: 10,
      precio: 100,
      comision: 5,
    })
  })

  it('la operación queda en la moneda del instrumento (regla 2)', async () => {
    const id = await guardar({ tipo: 'CEDEAR', ticker: 'NUEVODOSD', moneda: 'USD' })
    expect(await operacion(id)).toMatchObject([{ moneda: 'USD' }])
    expect(await instrumentoConTicker('NUEVODOSD')).toMatchObject([{ moneda: 'USD' }])
  })

  it('si la operación no se puede guardar, el instrumento no queda (C83)', async () => {
    const error = await errorDe(guardar({ tipo: 'CEDEAR', ticker: 'SINOPERACION', cantidad: 0 }))
    expect(error.constraint).toBe('operacion_cantidad_positiva')
    expect(await instrumentoConTicker('SINOPERACION')).toEqual([])
  })

  it('sin cuenta no se guarda nada (regla 4)', async () => {
    const error = await errorDe(guardar({ tipo: 'CEDEAR', ticker: 'SINCUENTA', cuenta: null }))
    expect(error.code).toBe('23502')
    expect(error.column).toBe('cuenta_id')
    expect(await instrumentoConTicker('SINCUENTA')).toEqual([])
  })

  it('una venta de un instrumento nuevo se rechaza y no deja el instrumento (C14)', async () => {
    const error = await errorDe(guardar({ tipo: 'CEDEAR', ticker: 'SINPOSICION', operacion: 'VENTA' }))
    expect(error.code).toBe('LH001')
    expect(await instrumentoConTicker('SINPOSICION')).toEqual([])
  })

  it('con un ticker y una moneda que ya existen no se guarda nada (C84)', async () => {
    await guardar({ tipo: 'CEDEAR', ticker: 'REPETIDO' })
    // Otro tipo con el mismo ticker y la misma moneda. No un ETF: en pesos y sin
    // mercado arranca en USA, que no admite pesos (C163).
    const error = await errorDe(guardar({ tipo: 'ACCION', ticker: 'REPETIDO' }))
    expect(error.constraint).toBe('instrumento_ticker_moneda_unico')
    const [{ cuantas } = { cuantas: -1 }] = await base.admin.consultar<{ cuantas: number }>(
      `select count(*)::int as cuantas from operacion o join instrumento i on i.id = o.instrumento_id where i.ticker = 'REPETIDO'`,
    )
    expect(cuantas).toBe(1)
  })

  it('una ON sin vencimiento no guarda nada (C81)', async () => {
    const error = await errorDe(guardar({ tipo: 'ON', ticker: 'ONSINFECHA', moneda: 'USD' }))
    expect(error.constraint).toBe('instrumento_on_con_vencimiento')
    await guardar({ tipo: 'ON', ticker: 'ONCONFECHA', moneda: 'USD', vencimiento: '2028-03-01' })
    expect(await instrumentoConTicker('ONCONFECHA')).toHaveLength(1)
  })

  it('guarda los datos propios, y si no valen no guarda nada (C82)', async () => {
    await guardar({ tipo: 'FCI', ticker: 'FCINUEVO', codigo_cafci: '1234' })
    const [fci] = await instrumentoConTicker('FCINUEVO')
    expect(
      await base.admin.consultar(`select codigo_cafci from instrumento_fci where instrumento_id = $1`, [fci!.id]),
    ).toEqual([{ codigo_cafci: '1234' }])

    const error = await errorDe(guardar({ tipo: 'CEDEAR', ticker: 'RATIOCERO', ratio: 0 }))
    expect(error.constraint).toBe('instrumento_cedear_ratio_positivo')
    expect(await instrumentoConTicker('RATIOCERO')).toEqual([])
  })

  it('ni el anónimo ni alguien sin invitación pueden guardar', async () => {
    const anonimo = await errorDe(guardar({ tipo: 'ETF', ticker: 'ANONIMO' }, base.anonimo))
    expect(anonimo.code).toBe('42501')
    const intruso = await errorDe(guardar({ tipo: 'ETF', ticker: 'INTRUSO' }, base.conSesion('intruso@example.com')))
    expect(intruso.code).toBe('42501')
    expect(await instrumentoConTicker('INTRUSO')).toEqual([])
  })
})
