// T2 (menú e Inversiones). Cada operación de la tenencia actual de una cuenta:
// las compras con lo invertido, su valor y su rendimiento (C141), las ventas
// sin valor ni rendimiento (C142), y nada de antes de la última vez que la
// cuenta quedó en cero (C143). Sin precio, nada vale cero (regla 5).
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { guardarPrecios } from './ayudas.ts'
import { crearBase, type BaseDePrueba } from './crear-base.ts'

let base: BaseDePrueba
let cuentaId: string
let personaId: string
let contador = 0

const MIEMBRO = 'miembro@example.com'

beforeEach(async () => {
  base = await crearBase()
  await base.admin.consultar(`insert into persona (nombre, email) values ('Miembro', $1)`, [MIEMBRO])
  const [tipo] = await base.admin.consultar<{ id: string }>(`select id from tipo_cuenta where nombre = 'Banco'`)
  const [persona] = await base.admin.consultar<{ id: string }>(`insert into persona (nombre) values ('Ana') returning id`)
  personaId = persona!.id
  const [cuenta] = await base.admin.consultar<{ id: string }>(
    `insert into cuenta (persona_id, tipo_cuenta_id, entidad) values ($1, $2, 'Broker Ejemplo') returning id`,
    [personaId, tipo!.id],
  )
  cuentaId = cuenta!.id
})

afterEach(async () => {
  await base.cerrar()
})

async function instrumento(tipo: 'CEDEAR' | 'ON' = 'CEDEAR'): Promise<string> {
  contador += 1
  const [fila] = await base.admin.consultar<{ id: string }>(
    `select public.guardar_instrumento($1, $2, 'Ejemplo', 'ARS', p_vencimiento => $3) as id`,
    [tipo, `TICK${contador}`, tipo === 'ON' ? '2030-06-30' : null],
  )
  return fila!.id
}

async function operar(
  tipo: 'COMPRA' | 'VENTA',
  instrumentoId: string,
  fecha: string,
  cantidad: number | string,
  precio: number | string,
  comision = 0,
) {
  await base.admin.consultar(
    `insert into operacion (cuenta_id, instrumento_id, tipo, fecha, cantidad, precio_unitario, comision, moneda)
     values ($1, $2, $3, $4, $5, $6, $7, 'ARS')`,
    [cuentaId, instrumentoId, tipo, fecha, cantidad, precio, comision],
  )
}

async function cotizar(instrumentoId: string, valor: number | string, cada: number) {
  await guardarPrecios(base.cargaPrecios, [
    { instrumento_id: instrumentoId, fecha: '2026-12-08', valor, cada, moneda: 'ARS', fuente: 'Prueba' },
  ])
}

type Fila = {
  cuenta_id: string
  persona_id: string
  tipo: string
  fecha: string
  cantidad: string
  precio_unitario: string
  comision: string
  moneda: string
  invertido: string | null
  valor: string | null
  rendimiento: string | null
  rendimiento_pct: string | null
}

async function vigentes(instrumentoId: string, quien = base.conSesion(MIEMBRO)) {
  return quien.consultar<Fila>(
    `select cuenta_id, persona_id, tipo, to_char(fecha, 'YYYY-MM-DD') as fecha, trim_scale(cantidad)::text as cantidad,
            trim_scale(precio_unitario)::text as precio_unitario, trim_scale(comision)::text as comision, moneda::text,
            trim_scale(invertido)::text as invertido, trim_scale(valor)::text as valor,
            trim_scale(rendimiento)::text as rendimiento, round(rendimiento_pct, 4)::text as rendimiento_pct
     from public.operacion_vigente where instrumento_id = $1 order by fecha, orden`,
    [instrumentoId],
  )
}

describe('cada compra de la tenencia (C141)', () => {
  it('el ejemplo de C141: dos compras con su invertido, su valor y su rendimiento, de la más vieja a la más nueva', async () => {
    const crm = await instrumento()
    await operar('COMPRA', crm, '2026-06-12', 5, 80)
    await operar('COMPRA', crm, '2026-05-10', 10, 100)
    await cotizar(crm, 90, 1)

    expect(await vigentes(crm)).toEqual([
      expect.objectContaining({
        cuenta_id: cuentaId,
        persona_id: personaId,
        tipo: 'COMPRA',
        fecha: '2026-05-10',
        cantidad: '10',
        precio_unitario: '100',
        moneda: 'ARS',
        invertido: '1000',
        valor: '900',
        rendimiento: '-100',
        rendimiento_pct: '-0.1000',
      }),
      expect.objectContaining({
        fecha: '2026-06-12',
        cantidad: '5',
        precio_unitario: '80',
        invertido: '400',
        valor: '450',
        rendimiento: '50',
        rendimiento_pct: '0.1250',
      }),
    ])
  })

  it('lo invertido incluye la comisión, como en C12', async () => {
    const crm = await instrumento()
    await operar('COMPRA', crm, '2026-05-10', 10, 100, 12.5)

    const [fila] = await vigentes(crm)
    expect(fila).toMatchObject({ comision: '12.5', invertido: '1012.5' })
  })

  it('la ON calcula cada 100 de valor nominal (C36)', async () => {
    const on = await instrumento('ON')
    await operar('COMPRA', on, '2026-05-10', 1000, 100)
    await cotizar(on, '102.5', 100)

    const [fila] = await vigentes(on)
    expect(fila).toMatchObject({ invertido: '1000', valor: '1025', rendimiento: '25' })
  })

  it('dos compras del mismo día salen en el orden en que se cargaron', async () => {
    const crm = await instrumento()
    await operar('COMPRA', crm, '2026-05-10', 1, 100)
    await operar('COMPRA', crm, '2026-05-10', 2, 100)

    expect((await vigentes(crm)).map((f) => f.cantidad)).toEqual(['1', '2'])
  })

  it('sin precio, el valor y el rendimiento son null, nunca 0 (C37)', async () => {
    const crm = await instrumento()
    await operar('COMPRA', crm, '2026-05-10', 10, 100)

    const [fila] = await vigentes(crm)
    expect(fila).toMatchObject({ invertido: '1000', valor: null, rendimiento: null, rendimiento_pct: null })
  })
})

describe('ventas (C142)', () => {
  it('la venta aparece en su lugar, sin invertido, valor ni rendimiento, y las compras siguen completas', async () => {
    const crm = await instrumento()
    await operar('COMPRA', crm, '2026-05-10', 10, 100)
    await operar('VENTA', crm, '2026-06-01', 8, 110)
    await operar('COMPRA', crm, '2026-06-12', 5, 80)
    await cotizar(crm, 90, 1)

    expect(await vigentes(crm)).toEqual([
      expect.objectContaining({ tipo: 'COMPRA', cantidad: '10', invertido: '1000', valor: '900' }),
      expect.objectContaining({ tipo: 'VENTA', cantidad: '8', precio_unitario: '110', invertido: null, valor: null, rendimiento: null }),
      expect.objectContaining({ tipo: 'COMPRA', cantidad: '5', invertido: '400', valor: '450' }),
    ])
  })
})

describe('solo la tenencia actual (C143)', () => {
  it('si la cuenta vendió todo y volvió a comprar, solo quedan las operaciones desde la recompra', async () => {
    const crm = await instrumento()
    await operar('COMPRA', crm, '2026-03-01', 10, 50)
    await operar('VENTA', crm, '2026-04-01', 10, 60)
    await operar('COMPRA', crm, '2026-05-10', 3, 100)
    await operar('VENTA', crm, '2026-05-20', 1, 100)

    expect((await vigentes(crm)).map((f) => [f.tipo, f.fecha])).toEqual([
      ['COMPRA', '2026-05-10'],
      ['VENTA', '2026-05-20'],
    ])
  })

  it('si la cuenta vendió todo, no queda ninguna operación vigente', async () => {
    const crm = await instrumento()
    await operar('COMPRA', crm, '2026-03-01', 10, 50)
    await operar('VENTA', crm, '2026-04-01', 10, 60)

    expect(await vigentes(crm)).toEqual([])
  })

  it('el corte es por cuenta: otra cuenta en cero no corta esta', async () => {
    const crm = await instrumento()
    await operar('COMPRA', crm, '2026-03-01', 10, 50)
    const [tipo] = await base.admin.consultar<{ id: string }>(`select id from tipo_cuenta where nombre = 'Banco'`)
    const [otra] = await base.admin.consultar<{ id: string }>(
      `insert into cuenta (persona_id, tipo_cuenta_id, entidad) values ($1, $2, 'Otro') returning id`,
      [personaId, tipo!.id],
    )
    await base.admin.consultar(
      `insert into operacion (cuenta_id, instrumento_id, tipo, fecha, cantidad, precio_unitario, moneda)
       values ($1, $2, 'COMPRA', '2026-03-02', 1, 50, 'ARS'), ($1, $2, 'VENTA', '2026-03-03', 1, 50, 'ARS')`,
      [otra!.id, crm],
    )

    expect(await vigentes(crm)).toEqual([expect.objectContaining({ cuenta_id: cuentaId, fecha: '2026-03-01' })])
  })
})

describe('permisos', () => {
  it('alguien que no fue invitado no ve nada', async () => {
    const crm = await instrumento()
    await operar('COMPRA', crm, '2026-05-10', 10, 100)

    expect(await vigentes(crm, base.conSesion('intruso@example.com'))).toEqual([])
  })
})
