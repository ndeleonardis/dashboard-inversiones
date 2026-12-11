// El mercado de cada instrumento: Argentina, USA o Cripto (cambio del
// 2026-12-11, C161 a C166). Qué mercados admite cada tipo es un dato de la
// base, y la base rechaza lo que no corresponde.
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { errorDe, guardarPrecios } from './ayudas.ts'
import { crearBase, type BaseDePrueba } from './crear-base.ts'

const MIGRACION = '20261211120000_mercado.sql'
const ANA = 'ana@example.com'

let base: BaseDePrueba

beforeAll(async () => {
  base = await crearBase()
  await base.admin.consultar(`insert into persona (nombre, email) values ('Ana', $1)`, [ANA])
})

afterAll(async () => {
  await base.cerrar()
})

function crear(tipo: string, ticker: string, moneda: string, mercado?: string) {
  const vencimiento = tipo === 'ON' ? '2030-01-01' : null
  return base.admin.consultar<{ id: string; mercado: string }>(
    mercado === undefined
      ? `insert into instrumento (tipo, ticker, nombre, moneda, vencimiento)
         values ($1, $2, 'Ejemplo', $3, $4) returning id, mercado`
      : `insert into instrumento (tipo, ticker, nombre, moneda, vencimiento, mercado)
         values ($1, $2, 'Ejemplo', $3, $4, $5) returning id, mercado`,
    mercado === undefined ? [tipo, ticker, moneda, vencimiento] : [tipo, ticker, moneda, vencimiento, mercado],
  )
}

describe('catálogos de mercados', () => {
  it('vienen cargados: Argentina, USA y Cripto, y USA y Cripto van solo en dólares', async () => {
    const filas = await base.admin.consultar('select codigo, nombre, solo_dolares from mercado order by codigo')
    expect(filas).toEqual([
      { codigo: 'ARG', nombre: 'Argentina', solo_dolares: false },
      { codigo: 'CRIPTO', nombre: 'Cripto', solo_dolares: true },
      { codigo: 'USA', nombre: 'USA', solo_dolares: true },
    ])
  })

  it('cada tipo admite sus mercados, con uno solo por defecto', async () => {
    const filas = await base.admin.consultar(
      'select tipo, mercado, por_defecto from tipo_mercado order by tipo, mercado',
    )
    expect(filas).toEqual([
      { tipo: 'ACCION', mercado: 'ARG', por_defecto: true },
      { tipo: 'ACCION', mercado: 'USA', por_defecto: false },
      { tipo: 'CEDEAR', mercado: 'ARG', por_defecto: true },
      { tipo: 'CRIPTO', mercado: 'CRIPTO', por_defecto: true },
      { tipo: 'ETF', mercado: 'ARG', por_defecto: false },
      { tipo: 'ETF', mercado: 'USA', por_defecto: true },
      { tipo: 'FCI', mercado: 'ARG', por_defecto: true },
      { tipo: 'ON', mercado: 'ARG', por_defecto: true },
    ])
    const error = await errorDe(
      base.admin.consultar(`update tipo_mercado set por_defecto = true where tipo = 'ACCION' and mercado = 'USA'`),
    )
    expect(error.message).toContain('tipo_mercado_un_por_defecto')
  })

  it('un miembro los lee y no los escribe', async () => {
    const ana = base.conSesion(ANA)
    expect(await ana.consultar('select * from mercado')).toHaveLength(3)
    expect(await ana.consultar('select * from tipo_mercado')).toHaveLength(8)
    expect((await errorDe(ana.consultar(`insert into mercado (codigo, nombre) values ('BRA', 'Brasil')`))).code).toBe('42501')
    expect(
      (await errorDe(ana.consultar(`update tipo_mercado set por_defecto = false where tipo = 'ON'`))).code,
    ).toBe('42501')
  })
})

describe('el mercado del instrumento (C162, C163)', () => {
  it('sin mercado, toma el de su tipo (C162)', async () => {
    expect((await crear('CEDEAR', 'MKCED', 'ARS'))[0]!.mercado).toBe('ARG')
    expect((await crear('ON', 'MKON', 'USD'))[0]!.mercado).toBe('ARG')
    expect((await crear('FCI', 'MKFCI', 'ARS'))[0]!.mercado).toBe('ARG')
    expect((await crear('CRIPTO', 'MKBTC', 'USD'))[0]!.mercado).toBe('CRIPTO')
    expect((await crear('ACCION', 'MKACC', 'ARS'))[0]!.mercado).toBe('ARG')
    expect((await crear('ETF', 'MKETF', 'USD'))[0]!.mercado).toBe('USA')
  })

  it('una acción y un ETF pueden ir en USA o en Argentina', async () => {
    expect((await crear('ACCION', 'MKUSA', 'USD', 'USA'))[0]!.mercado).toBe('USA')
    expect((await crear('ETF', 'MKETFA', 'ARS', 'ARG'))[0]!.mercado).toBe('ARG')
  })

  it.each([
    ['CEDEAR', 'USA'],
    ['ON', 'USA'],
    ['FCI', 'CRIPTO'],
    ['CRIPTO', 'ARG'],
    ['ACCION', 'CRIPTO'],
  ])('un %s en %s se rechaza (C163)', async (tipo, mercado) => {
    const error = await errorDe(crear(tipo, `MKX${tipo}${mercado}`, 'USD', mercado))
    expect(error.message).toContain('instrumento_tipo_mercado_fk')
  })

  it('una acción de USA en pesos se rechaza (C163, regla 2)', async () => {
    const error = await errorDe(crear('ACCION', 'MKUSAP', 'ARS', 'USA'))
    expect(error.message).toContain('instrumento_solo_dolares')
  })

  it('una cripto en pesos se rechaza (C163, regla 2)', async () => {
    const error = await errorDe(crear('CRIPTO', 'MKETH', 'ARS'))
    expect(error.message).toContain('instrumento_solo_dolares')
  })

  it('el control de la base y solo_dolares dicen lo mismo para cada mercado', async () => {
    const mercados = await base.admin.consultar<{ codigo: string; solo_dolares: boolean }>(
      'select codigo, solo_dolares from mercado',
    )
    for (const { codigo, solo_dolares } of mercados) {
      const [par] = await base.admin.consultar<{ tipo: string }>('select tipo from tipo_mercado where mercado = $1 limit 1', [
        codigo,
      ])
      const enPesos = crear(par!.tipo, `MKCHK${codigo}`, 'ARS', codigo)
      if (solo_dolares) {
        expect((await errorDe(enPesos)).message, codigo).toContain('instrumento_solo_dolares')
      } else {
        await expect(enPesos, codigo).resolves.toHaveLength(1)
      }
    }
  })
})

describe('corregir el mercado (C164)', () => {
  it('se puede con operaciones, y borra sus precios', async () => {
    const [persona] = await base.admin.consultar<{ id: string }>(`select id from persona where email = $1`, [ANA])
    const [tipoCuenta] = await base.admin.consultar<{ id: string }>(`select id from tipo_cuenta limit 1`)
    const [cuenta] = await base.admin.consultar<{ id: string }>(
      `insert into cuenta (persona_id, tipo_cuenta_id, entidad) values ($1, $2, 'Broker Ejemplo') returning id`,
      [persona!.id, tipoCuenta!.id],
    )
    const [accion] = await crear('ACCION', 'MKCRM', 'USD')
    await base.admin.consultar(
      `insert into operacion (cuenta_id, instrumento_id, tipo, fecha, cantidad, precio_unitario, moneda)
       values ($1, $2, 'COMPRA', '2026-11-01', 2, 250, 'USD')`,
      [cuenta!.id, accion!.id],
    )
    await guardarPrecios(base.cargaPrecios, [
      { instrumento_id: accion!.id, fecha: '2026-12-01', valor: 260, cada: 1, moneda: 'USD', fuente: 'PPI' },
    ])

    const [editado] = await base
      .conSesion(ANA)
      .consultar<{ mercado: string }>(`update instrumento set mercado = 'USA' where id = $1 returning mercado`, [accion!.id])
    expect(editado?.mercado).toBe('USA')
    const precios = await base.admin.consultar('select * from precio where instrumento_id = $1', [accion!.id])
    expect(precios).toEqual([])
  })
})

describe('la migración sobre lo ya cargado (C165)', () => {
  it('cada instrumento toma el mercado de su tipo, y un ETF en pesos queda en Argentina', async () => {
    const vieja = await crearBase({ antesDe: MIGRACION })
    try {
      await vieja.admin.consultar(
        `insert into instrumento (tipo, ticker, nombre, moneda, vencimiento) values
          ('ACCION', 'CRM', 'Ejemplo', 'USD', null),
          ('CEDEAR', 'EJM', 'Ejemplo', 'ARS', null),
          ('ON', 'ONEJ', 'Ejemplo', 'USD', '2030-01-01'),
          ('FCI', 'FCIEJ', 'Ejemplo', 'ARS', null),
          ('ETF', 'SPY', 'Ejemplo', 'USD', null),
          ('ETF', 'ETFAR', 'Ejemplo', 'ARS', null),
          ('CRIPTO', 'BTC', 'Ejemplo', 'USD', null)`,
      )
      await vieja.aplicarPendientes()
      const filas = await vieja.admin.consultar('select ticker, mercado from instrumento order by ticker')
      expect(filas).toEqual([
        { ticker: 'BTC', mercado: 'CRIPTO' },
        { ticker: 'CRM', mercado: 'ARG' },
        { ticker: 'EJM', mercado: 'ARG' },
        { ticker: 'ETFAR', mercado: 'ARG' },
        { ticker: 'FCIEJ', mercado: 'ARG' },
        { ticker: 'ONEJ', mercado: 'ARG' },
        { ticker: 'SPY', mercado: 'USA' },
      ])
    } finally {
      await vieja.cerrar()
    }
  })

  it('con una cripto en pesos se corta y dice cuál es', async () => {
    const vieja = await crearBase({ antesDe: MIGRACION })
    try {
      await vieja.admin.consultar(
        `insert into instrumento (tipo, ticker, nombre, moneda) values
          ('CRIPTO', 'BTC', 'Ejemplo', 'USD'), ('CRIPTO', 'ETH', 'Ejemplo', 'ARS')`,
      )
      const error = await errorDe(vieja.aplicarPendientes())
      expect(error.message).toContain('ETH')
      expect(error.message).not.toContain('BTC')
    } finally {
      await vieja.cerrar()
    }
  })
})

describe('guardar con el mercado (C161, C162, C164)', () => {
  async function comprar(tipo: string, ticker: string, moneda: string, mercado: string | null) {
    const ana = base.conSesion(ANA)
    const [cuenta] = await base.admin.consultar<{ id: string }>(`select id from cuenta limit 1`)
    await ana.consultar(
      `select public.guardar_operacion_con_instrumento(
         p_cuenta_id => $1, p_tipo_operacion => 'COMPRA', p_fecha => '2026-12-01', p_cantidad => 1,
         p_precio_unitario => 10, p_tipo => $2, p_ticker => $3, p_nombre => 'Ejemplo', p_moneda => $4::moneda,
         p_mercado => $5)`,
      [cuenta!.id, tipo, ticker, moneda, mercado],
    )
    const [fila] = await base.admin.consultar<{ mercado: string }>('select mercado from instrumento where ticker = $1', [ticker])
    return fila?.mercado
  }

  it('una compra nueva sin mercado toma el de su tipo (C161, C162)', async () => {
    expect(await comprar('ACCION', 'GDACC', 'ARS', null)).toBe('ARG')
    expect(await comprar('ETF', 'GDETF', 'USD', null)).toBe('USA')
    expect(await comprar('CRIPTO', 'GDBTC', 'USD', null)).toBe('CRIPTO')
  })

  it('una compra nueva con USA crea la acción en USA (C161)', async () => {
    expect(await comprar('ACCION', 'GDUSA', 'USD', 'USA')).toBe('USA')
  })

  it('una compra nueva con un mercado que no va con el tipo no guarda nada (C163)', async () => {
    const error = await errorDe(comprar('CEDEAR', 'GDCED', 'USD', 'USA'))
    expect(error.message).toContain('instrumento_tipo_mercado_fk')
    expect(await base.admin.consultar(`select 1 from instrumento where ticker = 'GDCED'`)).toEqual([])
  })

  it('guardar_instrumento cambia el mercado al editar, y sin mercado lo deja como estaba (C164)', async () => {
    const ana = base.conSesion(ANA)
    const [{ id } = { id: '' }] = await ana.consultar<{ id: string }>(
      `select public.guardar_instrumento('ACCION', 'GDEDIT', 'Ejemplo', 'USD') as id`,
    )
    await ana.consultar(`select public.guardar_instrumento('ACCION', 'GDEDIT', 'Ejemplo', 'USD', p_id => $1, p_mercado => 'USA')`, [id])
    const mercado = async () =>
      (await base.admin.consultar<{ mercado: string }>('select mercado from instrumento where id = $1', [id]))[0]?.mercado
    expect(await mercado()).toBe('USA')
    await ana.consultar(`select public.guardar_instrumento('ACCION', 'GDEDIT', 'Otro nombre', 'USD', p_id => $1)`, [id])
    expect(await mercado()).toBe('USA')
  })
})

describe('revisión de código (cambio de USA y cripto)', () => {
  it('un precio pedido con el mercado viejo se saltea, aunque el ticker y la moneda sigan iguales', async () => {
    const [accion] = await crear('ACCION', 'RVCRM', 'USD')
    const precio = { instrumento_id: accion!.id, fecha: '2026-12-01', valor: 260, cada: 1, moneda: 'USD', clave: 'RVCRM' }
    // El pedido leyó el instrumento en Argentina; mientras tanto pasó a USA.
    await base.admin.consultar(`update instrumento set mercado = 'USA' where id = $1`, [accion!.id])
    const [viejo] = await base.cargaPrecios.consultar<{ guardados: number; salteados: number }>(
      'select * from public.guardar_precios($1::jsonb)',
      [JSON.stringify([{ ...precio, fuente: 'PPI', mercado: 'ARG' }])],
    )
    expect(viejo).toEqual({ guardados: 0, salteados: 1 })
    const [nuevo] = await base.cargaPrecios.consultar<{ guardados: number; salteados: number }>(
      'select * from public.guardar_precios($1::jsonb)',
      [JSON.stringify([{ ...precio, fuente: 'Alpaca', mercado: 'USA' }])],
    )
    expect(nuevo).toEqual({ guardados: 1, salteados: 0 })
  })

  it('si al cambiarle el tipo el mercado pasa solo al del tipo nuevo, sus precios se borran (C164)', async () => {
    const [etf] = await crear('ETF', 'RVETF', 'USD')
    await guardarPrecios(base.cargaPrecios, [
      { instrumento_id: etf!.id, fecha: '2026-12-01', valor: 500, cada: 1, moneda: 'USD', fuente: 'Alpaca' },
    ])
    await base.conSesion(ANA).consultar(`select public.guardar_instrumento('CEDEAR', 'RVETF', 'Ejemplo', 'USD', p_id => $1)`, [etf!.id])
    const [cambiado] = await base.admin.consultar<{ mercado: string }>('select mercado from instrumento where id = $1', [etf!.id])
    expect(cambiado?.mercado).toBe('ARG')
    expect(await base.admin.consultar('select * from precio where instrumento_id = $1', [etf!.id])).toEqual([])
  })
})
