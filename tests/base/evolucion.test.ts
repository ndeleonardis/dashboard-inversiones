// T6 (precio de los FCI). El gráfico de la posición y el rinde del fondo salen
// de la base, con las mismas cuentas que el costo y el valor actual.
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { errorDe, guardarPrecios } from './ayudas.ts'
import { crearBase, type BaseDePrueba } from './crear-base.ts'

const ANA = 'ana@example.com'

let base: BaseDePrueba
let banco: string
let contador = 0

beforeAll(async () => {
  base = await crearBase()
  await base.admin.consultar(`insert into persona (nombre, email) values ('Ana', $1)`, [ANA])
  const [tipo] = await base.admin.consultar<{ id: string }>(`select id from tipo_cuenta where nombre = 'Banco'`)
  banco = tipo!.id
})

afterAll(async () => {
  await base.cerrar()
})

type Moneda = 'ARS' | 'USD'
type Escenario = { cuenta: string; instrumento: string; moneda: Moneda }

async function escenario(moneda: Moneda = 'ARS', instrumento?: string): Promise<Escenario> {
  contador += 1
  const [persona] = await base.admin.consultar<{ id: string }>(`insert into persona (nombre) values ($1) returning id`, [
    `Persona ${contador}`,
  ])
  const [cuenta] = await base.admin.consultar<{ id: string }>(
    `insert into cuenta (persona_id, tipo_cuenta_id, entidad) values ($1, $2, 'Broker Ejemplo') returning id`,
    [persona!.id, banco],
  )
  const id =
    instrumento ??
    (
      await base.admin.consultar<{ id: string }>(
        `select public.guardar_instrumento('FCI', $1, 'Fondo Ejemplo', $2, p_codigo_cafci => $3) as id`,
        [`FONDO${contador}`, moneda, String(1000 + contador)],
      )
    )[0]!.id
  return { cuenta: cuenta!.id, instrumento: id, moneda }
}

async function operar(e: Escenario, tipo: 'COMPRA' | 'VENTA', fecha: string, cantidad: number, precio: number, comision = 0) {
  await base.admin.consultar(
    `insert into operacion (cuenta_id, instrumento_id, tipo, fecha, cantidad, precio_unitario, comision, moneda)
     values ($1, $2, $3, $4, $5, $6, $7, $8)`,
    [e.cuenta, e.instrumento, tipo, fecha, cantidad, precio, comision, e.moneda],
  )
}

/** Valores publicados cada 1.000 cuotapartes. */
async function cotizar(e: Escenario, valores: Record<string, number | string>) {
  await guardarPrecios(
    base.cargaPrecios,
    Object.entries(valores).map(([fecha, valor]) => ({
      instrumento_id: e.instrumento,
      fecha,
      valor,
      cada: 1000,
      moneda: e.moneda,
      fuente: 'CAFCI',
    })),
  )
}

type Punto = { fecha: string; valor: string; invertido: string }

async function evolucion(e: Escenario, sesion = base.admin): Promise<{ fecha: string; valor: number; invertido: number }[]> {
  const filas = await sesion.consultar<Punto>(
    `select to_char(fecha, 'YYYY-MM-DD') as fecha, valor::text, invertido::text
     from public.evolucion_de_la_posicion($1, $2)`,
    [e.cuenta, e.instrumento],
  )
  return filas.map((f) => ({ fecha: f.fecha, valor: Number(f.valor), invertido: Number(f.invertido) }))
}

describe('evolución de la posición', () => {
  it('C114. una fila por día con valor: la tenencia a su valor de cuotaparte y lo invertido a costo', async () => {
    const e = await escenario()
    await operar(e, 'COMPRA', '2026-10-20', 1000, 2000)
    await cotizar(e, { '2026-10-20': 2_000_000, '2026-10-21': 2_010_000 })
    expect(await evolucion(e)).toEqual([
      { fecha: '2026-10-20', valor: 2_000_000, invertido: 2_000_000 },
      { fecha: '2026-10-21', valor: 2_010_000, invertido: 2_000_000 },
    ])
  })

  it('C114. arranca en la primera compra: los valores anteriores no cuentan', async () => {
    const e = await escenario()
    await operar(e, 'COMPRA', '2026-10-22', 500, 2000)
    await cotizar(e, { '2026-10-19': 1_990_000, '2026-10-21': 1_995_000, '2026-10-22': 2_000_000, '2026-10-23': 2_005_000 })
    expect((await evolucion(e)).map((p) => p.fecha)).toEqual(['2026-10-22', '2026-10-23'])
  })

  it('C115. una compra sube las dos líneas ese día y la distancia entre ellas no cambia', async () => {
    const e = await escenario()
    await operar(e, 'COMPRA', '2026-10-20', 1000, 2000)
    await operar(e, 'COMPRA', '2026-10-22', 1000, 2020)
    await cotizar(e, { '2026-10-21': 2_010_000, '2026-10-22': 2_020_000, '2026-10-23': 2_030_000 })
    const [antes, ese, despues] = await evolucion(e)
    expect(antes).toEqual({ fecha: '2026-10-21', valor: 2_010_000, invertido: 2_000_000 })
    // 1.000 cuotapartes más, compradas al valor del día: suben las dos por igual.
    expect(ese).toEqual({ fecha: '2026-10-22', valor: 4_040_000, invertido: 4_020_000 })
    expect(despues).toEqual({ fecha: '2026-10-23', valor: 4_060_000, invertido: 4_020_000 })
    expect(ese!.valor - ese!.invertido).toBe(20_000)
  })

  it('C115. una venta baja las dos líneas ese día, sin leerse como pérdida', async () => {
    const e = await escenario()
    await operar(e, 'COMPRA', '2026-10-20', 1000, 2000)
    await operar(e, 'VENTA', '2026-10-22', 400, 2020)
    await cotizar(e, { '2026-10-21': 2_010_000, '2026-10-22': 2_020_000 })
    const [antes, ese] = await evolucion(e)
    expect(antes).toEqual({ fecha: '2026-10-21', valor: 2_010_000, invertido: 2_000_000 })
    expect(ese).toEqual({ fecha: '2026-10-22', valor: 1_212_000, invertido: 1_200_000 })
  })

  it('C122. tras vender todo, los días siguientes no tienen fila: no se dibuja una tenencia en cero', async () => {
    const e = await escenario()
    await operar(e, 'COMPRA', '2026-10-20', 1000, 2000)
    await operar(e, 'VENTA', '2026-10-22', 1000, 2020)
    await cotizar(e, { '2026-10-21': 2_010_000, '2026-10-22': 2_020_000, '2026-10-23': 2_030_000, '2026-10-26': 2_060_000 })
    expect((await evolucion(e)).map((p) => p.fecha)).toEqual(['2026-10-21'])
  })

  it('C122. si después se vuelve a comprar, la serie sigue desde esa compra', async () => {
    const e = await escenario()
    await operar(e, 'COMPRA', '2026-10-20', 1000, 2000)
    await operar(e, 'VENTA', '2026-10-22', 1000, 2020)
    await operar(e, 'COMPRA', '2026-10-26', 500, 2060)
    await cotizar(e, { '2026-10-21': 2_010_000, '2026-10-23': 2_030_000, '2026-10-26': 2_060_000, '2026-10-27': 2_070_000 })
    const puntos = await evolucion(e)
    expect(puntos.map((p) => p.fecha)).toEqual(['2026-10-21', '2026-10-26', '2026-10-27'])
    expect(puntos.every((p) => p.valor > 0 && p.invertido > 0)).toBe(true)
  })

  it('lo invertido incluye la comisión, como el costo de la posición (C12)', async () => {
    const e = await escenario()
    await operar(e, 'COMPRA', '2026-10-20', 1000, 2000, 500)
    await cotizar(e, { '2026-10-20': 2_000_000 })
    expect((await evolucion(e))[0]?.invertido).toBe(2_000_500)
  })

  it('C116. un día sin valor no tiene fila ni cero: va del último día con valor al siguiente', async () => {
    const e = await escenario()
    await operar(e, 'COMPRA', '2026-10-20', 1000, 2000)
    // 24 y 25 de octubre son fin de semana: no hay valor.
    await cotizar(e, { '2026-10-23': 2_030_000, '2026-10-26': 2_060_000 })
    const puntos = await evolucion(e)
    expect(puntos.map((p) => p.fecha)).toEqual(['2026-10-23', '2026-10-26'])
    expect(puntos.every((p) => p.valor > 0)).toBe(true)
  })

  it('C117. con un solo día con valor devuelve una fila, y con ninguno, ninguna: la app decide qué decir', async () => {
    const e = await escenario()
    await operar(e, 'COMPRA', '2026-10-20', 1000, 2000)
    expect(await evolucion(e)).toEqual([])
    await cotizar(e, { '2026-10-20': 2_000_000 })
    expect(await evolucion(e)).toHaveLength(1)
  })

  it('un día sin valor entre la compra y el primer valor no se rellena', async () => {
    const e = await escenario()
    await operar(e, 'COMPRA', '2026-10-24', 1000, 2000)
    await cotizar(e, { '2026-10-26': 2_060_000, '2026-10-27': 2_070_000 })
    expect((await evolucion(e)).map((p) => p.fecha)).toEqual(['2026-10-26', '2026-10-27'])
  })

  it('regla 2. el mismo fondo operado en pesos y en dólares no mezcla monedas', async () => {
    const pesos = await escenario('ARS')
    const dolares = await escenario('USD')
    await operar(pesos, 'COMPRA', '2026-10-20', 1000, 2000)
    await operar(dolares, 'COMPRA', '2026-10-20', 1000, 1.5)
    await cotizar(pesos, { '2026-10-20': 2_000_000, '2026-10-21': 2_010_000 })
    await cotizar(dolares, { '2026-10-20': 1500, '2026-10-21': 1510 })
    expect((await evolucion(pesos)).map((p) => p.valor)).toEqual([2_000_000, 2_010_000])
    expect((await evolucion(dolares)).map((p) => p.valor)).toEqual([1500, 1510])
  })

  it('solo mira la cuenta que se pide', async () => {
    const e = await escenario()
    const otra = await escenario('ARS', e.instrumento)
    await operar(e, 'COMPRA', '2026-10-20', 1000, 2000)
    await operar(otra, 'COMPRA', '2026-10-20', 5000, 2000)
    await cotizar(e, { '2026-10-20': 2_000_000, '2026-10-21': 2_010_000 })
    expect((await evolucion(e)).map((p) => p.valor)).toEqual([2_000_000, 2_010_000])
    expect((await evolucion(otra)).map((p) => p.valor)).toEqual([10_000_000, 10_050_000])
  })
})

describe('rinde del fondo', () => {
  type Rinde = {
    rinde_30_dias: string | null
    desde_30_dias: string | null
    rinde_total: string | null
    desde_total: string | null
  }
  async function rinde(e: Escenario, sesion = base.admin) {
    const [fila] = await sesion.consultar<Rinde>(
      `select rinde_30_dias::text, to_char(desde_30_dias, 'YYYY-MM-DD') as desde_30_dias,
              rinde_total::text, to_char(desde_total, 'YYYY-MM-DD') as desde_total
       from public.rinde_del_fondo($1)`,
      [e.instrumento],
    )
    return fila
  }

  it('C118. mide cuánto cambió la cuotaparte, como fracción, desde el primer valor y desde hace 30 días', async () => {
    const e = await escenario()
    await cotizar(e, { '2026-10-19': 2_000_000, '2026-11-10': 2_020_000, '2026-11-18': 2_040_000 })
    const fila = await rinde(e)
    expect(Number(fila?.rinde_total)).toBeCloseTo(0.02, 10)
    expect(fila?.desde_total).toBe('2026-10-19')
    // Hace 30 días de la última fecha (18/11) es el 19/10: justo hay valor.
    expect(Number(fila?.rinde_30_dias)).toBeCloseTo(0.02, 10)
    expect(fila?.desde_30_dias).toBe('2026-10-19')
  })

  it('C118. no depende de las compras ni de las ventas', async () => {
    const e = await escenario()
    await cotizar(e, { '2026-10-19': 2_000_000, '2026-11-18': 2_040_000 })
    const antes = await rinde(e)
    await operar(e, 'COMPRA', '2026-10-25', 1000, 2000)
    await operar(e, 'VENTA', '2026-11-05', 500, 2100)
    expect(await rinde(e)).toEqual(antes)
  })

  it('C119. sin valor justo a 30 días, mide desde el último anterior a esa fecha', async () => {
    const e = await escenario()
    // Última: 20/11. Hace 30 días es el 21/10, que no tiene valor: se usa el del 20/10.
    await cotizar(e, { '2026-10-19': 2_000_000, '2026-10-20': 2_010_000, '2026-10-22': 2_015_000, '2026-11-20': 2_050_000 })
    const fila = await rinde(e)
    expect(fila?.desde_30_dias).toBe('2026-10-20')
    expect(Number(fila?.rinde_30_dias)).toBeCloseTo(2_050_000 / 2_010_000 - 1, 10)
    expect(fila?.desde_total).toBe('2026-10-19')
  })

  it('C119. sin ningún valor anterior a esa fecha no hay rinde de 30 días y queda el total', async () => {
    const e = await escenario()
    await cotizar(e, { '2026-11-03': 2_000_000, '2026-11-18': 2_040_000 })
    const fila = await rinde(e)
    expect(fila?.rinde_30_dias).toBeNull()
    expect(fila?.desde_30_dias).toBeNull()
    expect(Number(fila?.rinde_total)).toBeCloseTo(0.02, 10)
    expect(fila?.desde_total).toBe('2026-11-03')
  })

  it('con un solo valor no hay rinde: no se inventa un cero (regla 5)', async () => {
    const e = await escenario()
    await cotizar(e, { '2026-11-03': 2_000_000 })
    const fila = await rinde(e)
    expect(fila?.rinde_total).toBeNull()
    expect(fila?.rinde_30_dias).toBeNull()
  })

  it('un fondo sin valores no devuelve filas', async () => {
    const e = await escenario()
    expect(await rinde(e)).toBeUndefined()
  })

  it('un fondo que baja da un rinde negativo', async () => {
    const e = await escenario()
    await cotizar(e, { '2026-10-19': 2_000_000, '2026-10-20': 1_980_000 })
    expect(Number((await rinde(e))?.rinde_total)).toBeCloseTo(-0.01, 10)
  })
})

describe('quién puede ejecutarlas', () => {
  it('un miembro las ejecuta, el anónimo y carga_precios no', async () => {
    const e = await escenario()
    await operar(e, 'COMPRA', '2026-10-20', 1000, 2000)
    await cotizar(e, { '2026-10-20': 2_000_000, '2026-10-21': 2_010_000 })
    expect(await evolucion(e, base.conSesion(ANA))).toHaveLength(2)
    const consultas = [
      `select * from public.evolucion_de_la_posicion('${e.cuenta}', '${e.instrumento}')`,
      `select * from public.rinde_del_fondo('${e.instrumento}')`,
    ]
    for (const sql of consultas) {
      expect((await errorDe(base.anonimo.consultar(sql))).code).toBe('42501')
      expect((await errorDe(base.cargaPrecios.consultar(sql))).code).toBe('42501')
    }
  })

  it('alguien con sesión que no es miembro no ve nada', async () => {
    const e = await escenario()
    await operar(e, 'COMPRA', '2026-10-20', 1000, 2000)
    await cotizar(e, { '2026-10-20': 2_000_000, '2026-10-21': 2_010_000 })
    expect(await evolucion(e, base.conSesion('intruso@example.com'))).toEqual([])
  })
})
