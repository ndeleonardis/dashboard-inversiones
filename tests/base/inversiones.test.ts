// T1 (menú e Inversiones). Lo invertido por instrumento, sumado entre las
// cuentas que dejan los filtros (C127, C130, C135), con el precio promedio y
// el precio actual en la unidad que se muestra (C139, C140), y los totales por
// moneda (C131, C132). Sin precio, nada vale cero (regla 5).
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { guardarPrecios } from './ayudas.ts'
import { crearBase, type BaseDePrueba } from './crear-base.ts'

let base: BaseDePrueba
let banco: string
let contador = 0

const MIEMBRO = 'miembro@example.com'

beforeEach(async () => {
  base = await crearBase()
  await base.admin.consultar(`insert into persona (nombre, email) values ('Miembro', $1)`, [MIEMBRO])
  const [tipo] = await base.admin.consultar<{ id: string }>(`select id from tipo_cuenta where nombre = 'Banco'`)
  banco = tipo!.id
})

afterEach(async () => {
  await base.cerrar()
})

type Moneda = 'ARS' | 'USD'

async function persona(nombre: string): Promise<string> {
  const [fila] = await base.admin.consultar<{ id: string }>(`insert into persona (nombre) values ($1) returning id`, [nombre])
  return fila!.id
}

async function cuenta(personaId: string): Promise<string> {
  const [fila] = await base.admin.consultar<{ id: string }>(
    `insert into cuenta (persona_id, tipo_cuenta_id, entidad) values ($1, $2, 'Broker Ejemplo') returning id`,
    [personaId, banco],
  )
  return fila!.id
}

async function instrumento(tipo: 'CEDEAR' | 'FCI' | 'ON', moneda: Moneda = 'ARS'): Promise<string> {
  contador += 1
  const [fila] = await base.admin.consultar<{ id: string }>(
    `select public.guardar_instrumento($1, $2, 'Ejemplo', $3, p_vencimiento => $4, p_codigo_cafci => $5) as id`,
    [tipo, `TICK${contador}`, moneda, tipo === 'ON' ? '2030-06-30' : null, tipo === 'FCI' ? `${1000 + contador}` : null],
  )
  return fila!.id
}

async function operar(
  tipo: 'COMPRA' | 'VENTA',
  cuentaId: string,
  instrumentoId: string,
  cantidad: number | string,
  precio: number | string,
  { moneda = 'ARS' as Moneda, comision = 0, fecha = '2026-10-01' } = {},
) {
  await base.admin.consultar(
    `insert into operacion (cuenta_id, instrumento_id, tipo, fecha, cantidad, precio_unitario, comision, moneda)
     values ($1, $2, $3, $4, $5, $6, $7, $8)`,
    [cuentaId, instrumentoId, tipo, fecha, cantidad, precio, comision, moneda],
  )
}

async function cotizar(instrumentoId: string, valor: number | string, cada: number, moneda: Moneda = 'ARS') {
  await guardarPrecios(base.cargaPrecios, [
    { instrumento_id: instrumentoId, fecha: '2026-12-08', valor, cada, moneda, fuente: 'Prueba' },
  ])
}

type FilaDeInversion = {
  instrumento_id: string
  tipo: string
  moneda: string
  cantidad: string
  costo: string
  precio_promedio: string
  precio_actual: string | null
  fecha_valor: string | null
  valor: string | null
  rendimiento: string | null
  rendimiento_pct: string | null
  sin_codigo_cafci: boolean
}

async function inversiones(filtro: { persona?: string; cuenta?: string } = {}, quien = base.conSesion(MIEMBRO)) {
  return quien.consultar<FilaDeInversion>(
    `select instrumento_id, tipo, moneda::text, trim_scale(cantidad)::text as cantidad, trim_scale(costo)::text as costo,
            round(precio_promedio, 2)::text as precio_promedio, round(precio_actual, 4)::text as precio_actual,
            to_char(fecha_valor, 'YYYY-MM-DD') as fecha_valor, trim_scale(valor)::text as valor,
            trim_scale(rendimiento)::text as rendimiento, round(rendimiento_pct, 4)::text as rendimiento_pct, sin_codigo_cafci
     from public.inversiones($1, $2)`,
    [filtro.persona ?? null, filtro.cuenta ?? null],
  )
}

type FilaDeTotal = {
  moneda: string
  costo: string
  valor: string | null
  instrumentos_sin_precio: number
  rendimiento: string | null
  rendimiento_pct: string | null
}

async function totales(filtro: { persona?: string; cuenta?: string } = {}) {
  return base.conSesion(MIEMBRO).consultar<FilaDeTotal>(
    `select moneda::text, trim_scale(costo)::text as costo, trim_scale(valor)::text as valor,
            instrumentos_sin_precio::int, trim_scale(rendimiento)::text as rendimiento,
            round(rendimiento_pct, 4)::text as rendimiento_pct
     from public.totales_de_inversiones($1, $2) order by moneda`,
    [filtro.persona ?? null, filtro.cuenta ?? null],
  )
}

describe('una fila por instrumento, sumada entre cuentas (C127, C135)', () => {
  it('el mismo FCI en dos cuentas es una sola fila con la suma', async () => {
    const ana = await persona('Ana')
    const [c1, c2] = [await cuenta(ana), await cuenta(ana)]
    const fci = await instrumento('FCI')
    await operar('COMPRA', c1, fci, 1000, 1)
    await operar('COMPRA', c2, fci, 500, 2)

    const filas = await inversiones()
    expect(filas).toHaveLength(1)
    expect(filas[0]).toMatchObject({ instrumento_id: fci, tipo: 'FCI', moneda: 'ARS', cantidad: '1500', costo: '2000' })
  })

  it('el costo de cada cuenta es el de C12 (precio promedio), y la fila suma esos costos', async () => {
    const ana = await persona('Ana')
    const [c1, c2] = [await cuenta(ana), await cuenta(ana)]
    const cedear = await instrumento('CEDEAR')
    // c1: 10 a 100 y 10 a 200, vende 5: quedan 15 con costo 2.250 (ejemplo de C12).
    await operar('COMPRA', c1, cedear, 10, 100)
    await operar('COMPRA', c1, cedear, 10, 200)
    await operar('VENTA', c1, cedear, 5, 300, { fecha: '2026-10-02' })
    await operar('COMPRA', c2, cedear, 1, 50)

    const [fila] = await inversiones()
    expect(fila).toMatchObject({ cantidad: '16', costo: '2300' })
  })

  it('un instrumento vendido por completo no aparece', async () => {
    const ana = await persona('Ana')
    const c1 = await cuenta(ana)
    const cedear = await instrumento('CEDEAR')
    await operar('COMPRA', c1, cedear, 10, 100)
    await operar('VENTA', c1, cedear, 10, 120, { fecha: '2026-10-02' })

    expect(await inversiones()).toEqual([])
  })
})

describe('precio promedio, precio actual y rendimiento (C139, C140)', () => {
  it('el ejemplo de C139: 10 a $ 100 y 5 a $ 80, con precio $ 90', async () => {
    const ana = await persona('Ana')
    const c1 = await cuenta(ana)
    const crm = await instrumento('CEDEAR')
    await operar('COMPRA', c1, crm, 10, 100)
    await operar('COMPRA', c1, crm, 5, 80, { fecha: '2026-10-05' })
    await cotizar(crm, 90, 1)

    const [fila] = await inversiones()
    expect(fila).toMatchObject({
      cantidad: '15',
      precio_promedio: '93.33',
      costo: '1400',
      precio_actual: '90.0000',
      fecha_valor: '2026-12-08',
      valor: '1350',
      rendimiento: '-50',
      rendimiento_pct: '-0.0357',
    })
  })

  it('el precio promedio incluye las comisiones', async () => {
    const ana = await persona('Ana')
    const crm = await instrumento('CEDEAR')
    await operar('COMPRA', await cuenta(ana), crm, 10, 100, { comision: 10 })

    const [fila] = await inversiones()
    expect(fila).toMatchObject({ costo: '1010', precio_promedio: '101.00' })
  })

  it('el FCI muestra el valor de una cuotaparte, no el publicado cada 1.000 (C35)', async () => {
    const ana = await persona('Ana')
    const fci = await instrumento('FCI')
    await operar('COMPRA', await cuenta(ana), fci, '5785.9', '1.09')
    await cotizar(fci, 1102, 1000)

    const [fila] = await inversiones()
    expect(fila).toMatchObject({ precio_promedio: '1.09', precio_actual: '1.1020' })
  })

  it('la ON muestra los precios cada 100 de valor nominal (C36)', async () => {
    const ana = await persona('Ana')
    const on = await instrumento('ON')
    await operar('COMPRA', await cuenta(ana), on, 1000, 100)
    await cotizar(on, '102.5', 100)

    const [fila] = await inversiones()
    expect(fila).toMatchObject({ costo: '1000', precio_promedio: '100.00', precio_actual: '102.5000', valor: '1025' })
  })

  it('sin precio, el precio actual, el valor y el rendimiento son null, nunca 0 (C37)', async () => {
    const ana = await persona('Ana')
    const crm = await instrumento('CEDEAR')
    await operar('COMPRA', await cuenta(ana), crm, 10, 100)

    const [fila] = await inversiones()
    expect(fila).toMatchObject({ costo: '1000', precio_actual: null, fecha_valor: null, valor: null, rendimiento: null })
  })

  it('un FCI sin código CAFCI lo dice (C39)', async () => {
    const ana = await persona('Ana')
    contador += 1
    const [fci] = await base.admin.consultar<{ id: string }>(
      `select public.guardar_instrumento('FCI', $1, 'Ejemplo', 'ARS') as id`,
      [`TICK${contador}`],
    )
    await operar('COMPRA', await cuenta(ana), fci!.id, 10, 1)

    const [fila] = await inversiones()
    expect(fila?.sin_codigo_cafci).toBe(true)
  })
})

describe('filtros (C130)', () => {
  async function dosPersonas() {
    const ana = await persona('Ana')
    const beto = await persona('Beto')
    const [cAna1, cAna2, cBeto] = [await cuenta(ana), await cuenta(ana), await cuenta(beto)]
    const fci = await instrumento('FCI')
    const crm = await instrumento('CEDEAR')
    await operar('COMPRA', cAna1, fci, 100, 1)
    await operar('COMPRA', cAna2, fci, 200, 1)
    await operar('COMPRA', cBeto, fci, 400, 1)
    await operar('COMPRA', cBeto, crm, 1, 10)
    return { ana, beto, cAna1, cAna2, cBeto, fci, crm }
  }

  it('por persona suma solo las cuentas de esa persona', async () => {
    const { ana, beto, fci, crm } = await dosPersonas()
    expect(await inversiones({ persona: ana })).toEqual([expect.objectContaining({ instrumento_id: fci, cantidad: '300' })])
    const deBeto = await inversiones({ persona: beto })
    expect(deBeto.map((f) => [f.instrumento_id, f.cantidad]).sort()).toEqual([[crm, '1'], [fci, '400']].sort())
  })

  it('por cuenta suma solo esa cuenta', async () => {
    const { cAna2, fci } = await dosPersonas()
    expect(await inversiones({ cuenta: cAna2 })).toEqual([expect.objectContaining({ instrumento_id: fci, cantidad: '200' })])
  })

  it('con persona y cuenta, vale la cuenta', async () => {
    const { ana, cBeto } = await dosPersonas()
    const filas = await inversiones({ persona: ana, cuenta: cBeto })
    expect(filas.map((f) => f.cantidad).sort()).toEqual(['1', '400'])
  })

  it('sin filtros suma todas las cuentas', async () => {
    const { fci } = await dosPersonas()
    const filas = await inversiones()
    expect(filas.find((f) => f.instrumento_id === fci)?.cantidad).toBe('700')
  })
})

describe('totales por moneda (C131, C132, C24)', () => {
  it('un renglón por moneda, sin mezclar pesos con dólares', async () => {
    const ana = await persona('Ana')
    const c1 = await cuenta(ana)
    const enPesos = await instrumento('CEDEAR', 'ARS')
    const enDolares = await instrumento('CEDEAR', 'USD')
    await operar('COMPRA', c1, enPesos, 10, 100)
    await operar('COMPRA', c1, enDolares, 2, 50, { moneda: 'USD' })
    await cotizar(enPesos, 110, 1)
    await cotizar(enDolares, 40, 1, 'USD')

    expect(await totales()).toEqual([
      { moneda: 'ARS', costo: '1000', valor: '1100', instrumentos_sin_precio: 0, rendimiento: '100', rendimiento_pct: '0.1000' },
      { moneda: 'USD', costo: '100', valor: '80', instrumentos_sin_precio: 0, rendimiento: '-20', rendimiento_pct: '-0.2000' },
    ])
  })

  it('una moneda sin nada invertido no trae renglón', async () => {
    const ana = await persona('Ana')
    await operar('COMPRA', await cuenta(ana), await instrumento('CEDEAR', 'ARS'), 10, 100)

    expect((await totales()).map((t) => t.moneda)).toEqual(['ARS'])
  })

  it('con un instrumento sin precio, el valor es parcial, dice cuántos faltan y no hay rendimiento', async () => {
    const ana = await persona('Ana')
    const [c1, c2] = [await cuenta(ana), await cuenta(ana)]
    const conPrecio = await instrumento('CEDEAR')
    const sinPrecio = await instrumento('CEDEAR')
    await operar('COMPRA', c1, conPrecio, 10, 100)
    await operar('COMPRA', c1, sinPrecio, 10, 100)
    // El mismo instrumento sin precio en otra cuenta no se cuenta dos veces.
    await operar('COMPRA', c2, sinPrecio, 5, 100)
    await cotizar(conPrecio, 120, 1)

    expect(await totales()).toEqual([
      { moneda: 'ARS', costo: '2500', valor: '1200', instrumentos_sin_precio: 1, rendimiento: null, rendimiento_pct: null },
    ])
  })

  it('sin ningún precio, el valor es null y no 0', async () => {
    const ana = await persona('Ana')
    await operar('COMPRA', await cuenta(ana), await instrumento('CEDEAR'), 10, 100)

    expect(await totales()).toEqual([
      { moneda: 'ARS', costo: '1000', valor: null, instrumentos_sin_precio: 1, rendimiento: null, rendimiento_pct: null },
    ])
  })

  it('los totales respetan los filtros', async () => {
    const ana = await persona('Ana')
    const beto = await persona('Beto')
    const crm = await instrumento('CEDEAR')
    await operar('COMPRA', await cuenta(ana), crm, 10, 100)
    await operar('COMPRA', await cuenta(beto), crm, 1, 100)

    expect((await totales({ persona: beto }))[0]?.costo).toBe('100')
  })
})

describe('permisos', () => {
  it('alguien que no fue invitado no ve nada', async () => {
    const ana = await persona('Ana')
    await operar('COMPRA', await cuenta(ana), await instrumento('CEDEAR'), 10, 100)

    expect(await inversiones({}, base.conSesion('intruso@example.com'))).toEqual([])
  })

  it('sin sesión no se puede llamar', async () => {
    await expect(base.anonimo.consultar('select * from public.inversiones()')).rejects.toThrow()
    await expect(base.anonimo.consultar('select * from public.totales_de_inversiones()')).rejects.toThrow()
  })
})
