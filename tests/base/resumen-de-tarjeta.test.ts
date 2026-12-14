import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { errorDe } from './ayudas.ts'
import { crearBase, type BaseDePrueba, type Consultor } from './crear-base.ts'

// Resumen de tarjeta T6: las tablas, guardar_resumen_tarjeta y lo que protege
// a los gastos que salen de un resumen. Datos inventados.

const ANA = 'ana@example.com'
const INTRUSO = 'intruso@example.com'

let base: BaseDePrueba
let ana: Consultor
let anaId: string
let beto: string
let supermercado: string
let otros: string
let cuentaDeAna: string
let instrumento: string

type Linea = {
  seccion: string
  fecha: string | null
  descripcion: string
  tarjeta: string | null
  cuota_numero: number | null
  cuota_de: number | null
  monto: string
  moneda: 'ARS' | 'USD'
}

function linea(monto: string, moneda: 'ARS' | 'USD' = 'ARS', cambios: Partial<Linea> = {}): Linea {
  return {
    seccion: 'consumos',
    fecha: '2026-11-10',
    descripcion: 'COMERCIO DE EJEMPLO',
    tarjeta: null,
    cuota_numero: null,
    cuota_de: null,
    monto,
    moneda,
    ...cambios,
  }
}

function resumen(cierre: string, lineas: Linea[], totales: Record<string, string>) {
  return { formato: 'formato_de_prueba', cierre, vencimiento: '2026-12-09', lineas, totales }
}

// Un resumen en pesos y en dólares: un consumo, una devolución y un impuesto.
const EN_DOS_MONEDAS = (cierre: string) =>
  resumen(
    cierre,
    [
      linea('1000.00', 'ARS', { seccion: 'saldo_anterior', fecha: null, descripcion: 'SALDO ANTERIOR' }),
      linea('-1000.00', 'ARS', { seccion: 'pagos', descripcion: 'SU PAGO' }),
      linea('100000.00', 'ARS', { tarjeta: 'terminada en 1111', cuota_numero: 2, cuota_de: 12 }),
      linea('-500.50', 'ARS', { seccion: 'ajustes', descripcion: 'DEVOLUCION DE EJEMPLO' }),
      linea('5500.50', 'ARS', { seccion: 'impuestos', fecha: '2026-11-26', descripcion: 'IMPUESTO DE SELLOS' }),
      linea('12.00', 'USD', { descripcion: 'SERVICIO DE EJEMPLO' }),
    ],
    { ARS: '105000.00', USD: '12.00' },
  )

async function crearTarjeta(persona: string, nombre = 'Visa de ejemplo'): Promise<string> {
  const [fila] = await base.admin.consultar<{ id: string }>(
    'insert into tarjeta (persona_id, nombre) values ($1, $2) returning id',
    [persona, nombre],
  )
  return fila!.id
}

function guardar(quien: Consultor, tarjeta: string, datos: unknown, categoria = supermercado) {
  return quien.consultar<{ id: string }>('select public.guardar_resumen_tarjeta($1, $2, $3::jsonb) as id', [
    tarjeta,
    categoria,
    JSON.stringify(datos),
  ])
}

async function guardado(tarjeta: string, datos: unknown): Promise<string> {
  const [fila] = await guardar(ana, tarjeta, datos)
  return fila!.id
}

function gastosDe(resumenId: string) {
  return base.admin.consultar<{ id: string; monto: string; moneda: string; fecha: string; persona_id: string | null }>(
    `select id, monto::text, moneda::text, fecha::text, persona_id from gasto
     where resumen_tarjeta_id = $1 order by moneda`,
    [resumenId],
  )
}

async function cuantos(tabla: string, resumenId: string): Promise<number> {
  const columna = tabla === 'resumen_tarjeta' ? 'id' : 'resumen_tarjeta_id'
  const [fila] = await base.admin.consultar<{ n: string }>(
    `select count(*) as n from ${tabla} where ${columna} = $1`,
    [resumenId],
  )
  return Number(fila!.n)
}

beforeAll(async () => {
  base = await crearBase()
  const [persona] = await base.admin.consultar<{ id: string }>(
    `insert into persona (nombre, email) values ('Ana', $1) returning id`,
    [ANA],
  )
  anaId = persona!.id
  ana = base.conSesion(ANA)
  const [sinEmail] = await base.admin.consultar<{ id: string }>(`insert into persona (nombre) values ('Beto') returning id`)
  beto = sinEmail!.id
  const categorias = await base.admin.consultar<{ id: string; nombre: string }>(
    `select id, nombre from tipo_gasto where nombre in ('Súper', 'Otros')`,
  )
  supermercado = categorias.find((c) => c.nombre === 'Súper')!.id
  otros = categorias.find((c) => c.nombre === 'Otros')!.id
  const [tipoCuenta] = await base.admin.consultar<{ id: string }>(`select id from tipo_cuenta where nombre = 'Banco'`)
  const [cuenta] = await base.admin.consultar<{ id: string }>(
    `insert into cuenta (persona_id, tipo_cuenta_id, entidad) values ($1, $2, 'Banco Ejemplo') returning id`,
    [anaId, tipoCuenta!.id],
  )
  cuentaDeAna = cuenta!.id
  const [fila] = await base.admin.consultar<{ id: string }>(
    `insert into instrumento (tipo, ticker, nombre, moneda) values ('CEDEAR', 'EJEM', 'Ejemplo', 'ARS') returning id`,
  )
  instrumento = fila!.id
})

afterAll(async () => {
  await base.cerrar()
})

describe('la tarjeta tiene dueño (C181)', () => {
  it('sin dueño la tarjeta no se guarda', async () => {
    const error = await errorDe(base.admin.consultar(`insert into tarjeta (nombre) values ('Visa de ejemplo')`))
    expect(error.code).toBe('23502')
  })

  it('el nombre no puede estar vacío', async () => {
    const error = await errorDe(base.admin.consultar(`insert into tarjeta (persona_id, nombre) values ($1, '  ')`, [anaId]))
    expect(error.code).toBe('23514')
  })

  it('una persona no tiene dos tarjetas con el mismo nombre, aunque cambien las mayúsculas', async () => {
    await crearTarjeta(beto, 'Master de ejemplo')
    const error = await errorDe(crearTarjeta(beto, 'MASTER DE EJEMPLO'))
    expect(error.code).toBe('23505')
    expect(error.message).toContain('tarjeta_nombre_unico')
  })

  it('una tarjeta no es una cuenta: una operación no puede apuntar a ella (regla 4)', async () => {
    const tarjeta = await crearTarjeta(anaId, 'Tarjeta sin operaciones')
    const error = await errorDe(
      base.admin.consultar(
        `insert into operacion (cuenta_id, instrumento_id, tipo, fecha, cantidad, precio_unitario, moneda)
         values ($1, $2, 'COMPRA', '2026-10-01', 1, 100, 'ARS')`,
        [tarjeta, instrumento],
      ),
    )
    expect(error.code).toBe('23503')
    expect(cuentaDeAna).not.toBe(tarjeta)
  })
})

describe('guardar un resumen (C176, C181, C187)', () => {
  it('un resumen en pesos y en dólares deja dos gastos con el total exacto y la fecha de vencimiento', async () => {
    const tarjeta = await crearTarjeta(anaId, 'Visa en dos monedas')
    const id = await guardado(tarjeta, EN_DOS_MONEDAS('2026-11-26'))

    expect(await gastosDe(id)).toEqual([
      expect.objectContaining({ monto: '105000.00', moneda: 'ARS', fecha: '2026-12-09', persona_id: null }),
      expect.objectContaining({ monto: '12.00', moneda: 'USD', fecha: '2026-12-09', persona_id: null }),
    ])
    const [gasto] = await base.admin.consultar<{ tipo_gasto_id: string; creado_por: string; descripcion: string }>(
      `select tipo_gasto_id, creado_por, descripcion from gasto where resumen_tarjeta_id = $1 and moneda = 'ARS'`,
      [id],
    )
    expect(gasto).toEqual({ tipo_gasto_id: supermercado, creado_por: ANA, descripcion: 'Resumen de Visa en dos monedas' })
  })

  it('guarda el resumen, los totales y cada línea en orden, con signo, cuota y tarjeta', async () => {
    const tarjeta = await crearTarjeta(anaId, 'Visa con detalle')
    const id = await guardado(tarjeta, EN_DOS_MONEDAS('2026-11-26'))

    const [cabecera] = await base.admin.consultar(
      `select tarjeta_id, formato, fecha_cierre::text, fecha_vencimiento::text, creado_por from resumen_tarjeta where id = $1`,
      [id],
    )
    expect(cabecera).toEqual({
      tarjeta_id: tarjeta,
      formato: 'formato_de_prueba',
      fecha_cierre: '2026-11-26',
      fecha_vencimiento: '2026-12-09',
      creado_por: ANA,
    })
    const totales = await base.admin.consultar(
      `select moneda::text, total::text from resumen_tarjeta_total where resumen_tarjeta_id = $1 order by moneda`,
      [id],
    )
    expect(totales).toEqual([
      { moneda: 'ARS', total: '105000.00' },
      { moneda: 'USD', total: '12.00' },
    ])
    const lineas = await base.admin.consultar(
      `select orden, seccion, fecha::text, descripcion, tarjeta, cuota_numero, cuota_de, monto::text, moneda::text
       from resumen_tarjeta_linea where resumen_tarjeta_id = $1 order by orden`,
      [id],
    )
    expect(lineas).toHaveLength(6)
    expect(lineas[0]).toEqual(
      expect.objectContaining({ orden: 1, seccion: 'saldo_anterior', fecha: null, monto: '1000.00', moneda: 'ARS' }),
    )
    expect(lineas[2]).toEqual(
      expect.objectContaining({ orden: 3, tarjeta: 'terminada en 1111', cuota_numero: 2, cuota_de: 12, monto: '100000.00' }),
    )
    expect(lineas[3]).toEqual(expect.objectContaining({ seccion: 'ajustes', monto: '-500.50' }))
  })

  it('un total en cero o a favor no crea gasto, pero el resumen queda guardado', async () => {
    const tarjeta = await crearTarjeta(anaId, 'Visa sin consumos en dólares')
    const datos = resumen(
      '2026-11-26',
      [linea('2000.00'), linea('-3.00', 'USD', { seccion: 'ajustes', descripcion: 'AJUSTE A FAVOR' })],
      { ARS: '2000.00', USD: '-3.00' },
    )
    const id = await guardado(tarjeta, datos)
    expect((await gastosDe(id)).map((g) => g.moneda)).toEqual(['ARS'])
    expect(await cuantos('resumen_tarjeta_total', id)).toBe(2)
  })

  it('un resumen que no deja ningún gasto también se guarda', async () => {
    const tarjeta = await crearTarjeta(anaId, 'Visa en cero')
    const id = await guardado(tarjeta, resumen('2026-11-26', [], { ARS: '0.00', USD: '0.00' }))
    expect(await gastosDe(id)).toEqual([])
    expect(await cuantos('resumen_tarjeta', id)).toBe(1)
  })
  it('el Resumen del mes cuenta el resumen en el mes del vencimiento, no en el del cierre (C187)', async () => {
    const tarjeta = await crearTarjeta(anaId, 'Visa que vence en marzo')
    await guardado(tarjeta, { ...EN_DOS_MONEDAS('2027-02-26'), vencimiento: '2027-03-10' })
    const gastosDelMes = async (mes: string) =>
      (await ana.consultar<{ moneda: string; gastos: string }>('select moneda::text, gastos::text from public.resumen_mes($1)', [mes]))
        .map((fila) => [fila.moneda, Number(fila.gastos)])
    expect(await gastosDelMes('2027-03-01')).toEqual(expect.arrayContaining([['ARS', 105000], ['USD', 12]]))
    expect(await gastosDelMes('2027-02-01')).toEqual(expect.arrayContaining([['ARS', 0], ['USD', 0]]))
  })
})

describe('si no cuadra, no se guarda nada (C177)', () => {
  it('las líneas que no suman el total se rechazan con LH008 y no queda nada', async () => {
    const tarjeta = await crearTarjeta(anaId, 'Visa que no cuadra')
    const datos = resumen('2026-11-26', [linea('100.00'), linea('0.01')], { ARS: '100.00', USD: '0.00' })
    const error = await errorDe(guardar(ana, tarjeta, datos))
    expect(error.code).toBe('LH008')
    expect(error.message).toContain('ARS')
    const [fila] = await base.admin.consultar<{ n: string }>(
      'select count(*) as n from resumen_tarjeta where tarjeta_id = $1',
      [tarjeta],
    )
    expect(Number(fila!.n)).toBe(0)
  })

  it('una moneda con líneas y sin total tampoco cuadra', async () => {
    const tarjeta = await crearTarjeta(anaId, 'Visa sin total en dólares')
    const datos = resumen('2026-11-26', [linea('100.00'), linea('5.00', 'USD')], { ARS: '100.00' })
    expect((await errorDe(guardar(ana, tarjeta, datos))).code).toBe('LH008')
  })

  it('un monto con más de dos decimales se rechaza', async () => {
    const tarjeta = await crearTarjeta(anaId, 'Visa con tres decimales')
    const datos = resumen('2026-11-26', [linea('100.001')], { ARS: '100.001' })
    expect((await errorDe(guardar(ana, tarjeta, datos))).code).toBe('23514')
  })

  it('un vencimiento anterior al cierre se rechaza', async () => {
    const tarjeta = await crearTarjeta(anaId, 'Visa con fechas al revés')
    const datos = { ...resumen('2026-12-20', [linea('1.00')], { ARS: '1.00' }), vencimiento: '2026-12-09' }
    expect((await errorDe(guardar(ana, tarjeta, datos))).code).toBe('23514')
  })

  it('una sección desconocida se rechaza', async () => {
    const tarjeta = await crearTarjeta(anaId, 'Visa con sección rara')
    const datos = resumen('2026-11-26', [linea('1.00', 'ARS', { seccion: 'otra' })], { ARS: '1.00' })
    expect((await errorDe(guardar(ana, tarjeta, datos))).code).toBe('23514')
  })
})

describe('el mismo resumen dos veces (C179)', () => {
  it('la misma tarjeta con el mismo cierre da LH009 con el resumen que ya está', async () => {
    const tarjeta = await crearTarjeta(anaId, 'Visa repetida')
    const id = await guardado(tarjeta, EN_DOS_MONEDAS('2026-11-26'))
    const error = await errorDe(guardar(ana, tarjeta, EN_DOS_MONEDAS('2026-11-26')))
    expect(error.code).toBe('LH009')
    expect(error.detail).toBe(id)
    expect(await gastosDe(id)).toHaveLength(2)
  })

  it('otro cierre de la misma tarjeta sí se guarda', async () => {
    const tarjeta = await crearTarjeta(anaId, 'Visa de todos los meses')
    await guardado(tarjeta, EN_DOS_MONEDAS('2026-10-29'))
    await guardado(tarjeta, EN_DOS_MONEDAS('2026-11-26'))
  })
})

describe('el gasto de un resumen (C188, C189)', () => {
  it('no se puede cambiar el monto, la moneda ni la fecha', async () => {
    const tarjeta = await crearTarjeta(anaId, 'Visa protegida')
    const [gasto] = await gastosDe(await guardado(tarjeta, EN_DOS_MONEDAS('2026-11-26')))
    for (const cambio of [`monto = 1`, `moneda = 'USD'`, `fecha = '2026-12-10'`]) {
      const error = await errorDe(ana.consultar(`update gasto set ${cambio} where id = $1`, [gasto!.id]))
      expect(error.code, cambio).toBe('LH010')
    }
  })

  it('la categoría, la persona y la descripción sí se cambian', async () => {
    const tarjeta = await crearTarjeta(anaId, 'Visa editable')
    const [gasto] = await gastosDe(await guardado(tarjeta, EN_DOS_MONEDAS('2026-11-26')))
    await ana.consultar(`update gasto set tipo_gasto_id = $2, persona_id = $3, descripcion = 'Tarjeta' where id = $1`, [
      gasto!.id,
      otros,
      anaId,
    ])
    const [fila] = await base.admin.consultar(`select tipo_gasto_id, persona_id from gasto where id = $1`, [gasto!.id])
    expect(fila).toEqual({ tipo_gasto_id: otros, persona_id: anaId })
  })

  it('no se puede desenganchar del resumen ni enganchar un gasto suelto', async () => {
    const tarjeta = await crearTarjeta(anaId, 'Visa enganchada')
    const id = await guardado(tarjeta, EN_DOS_MONEDAS('2026-11-26'))
    const [gasto] = await gastosDe(id)
    const desenganchar = await errorDe(ana.consultar('update gasto set resumen_tarjeta_id = null where id = $1', [gasto!.id]))
    expect(desenganchar.code).toBe('LH010')

    const otroId = await guardado(await crearTarjeta(anaId, 'Visa sin dólares'), resumen('2026-11-26', [], { ARS: '0.00' }))
    const enganchar = await errorDe(
      ana.consultar(
        `insert into gasto (tipo_gasto_id, fecha, monto, moneda, resumen_tarjeta_id) values ($1, '2026-12-09', 5, 'USD', $2)`,
        [supermercado, otroId],
      ),
    )
    expect(enganchar.code).toBe('LH010')
  })

  it('no se borra suelto: se borra el resumen entero', async () => {
    const tarjeta = await crearTarjeta(anaId, 'Visa que no se borra suelta')
    const [gasto] = await gastosDe(await guardado(tarjeta, EN_DOS_MONEDAS('2026-11-26')))
    const error = await errorDe(ana.consultar('delete from gasto where id = $1', [gasto!.id]))
    expect(error.code).toBe('LH010')
  })

  it('borrar el resumen borra sus líneas, sus totales y sus gastos', async () => {
    const tarjeta = await crearTarjeta(anaId, 'Visa para borrar')
    const id = await guardado(tarjeta, EN_DOS_MONEDAS('2026-11-26'))
    await ana.consultar('delete from resumen_tarjeta where id = $1', [id])
    for (const tabla of ['resumen_tarjeta', 'resumen_tarjeta_linea', 'resumen_tarjeta_total', 'gasto']) {
      expect(await cuantos(tabla, id), tabla).toBe(0)
    }
  })

  it('una tarjeta con resúmenes no se borra', async () => {
    const tarjeta = await crearTarjeta(anaId, 'Visa con historia')
    await guardado(tarjeta, EN_DOS_MONEDAS('2026-11-26'))
    const error = await errorDe(ana.consultar('delete from tarjeta where id = $1', [tarjeta]))
    expect(error.code).toBe('23503')
  })

  it('un gasto cargado a mano se sigue editando y borrando como siempre', async () => {
    const [gasto] = await ana.consultar<{ id: string }>(
      `insert into gasto (tipo_gasto_id, fecha, monto, moneda) values ($1, '2026-12-01', 10, 'ARS') returning id`,
      [supermercado],
    )
    await ana.consultar('update gasto set monto = 20 where id = $1', [gasto!.id])
    await ana.consultar('delete from gasto where id = $1', [gasto!.id])
  })
})

describe('acceso', () => {
  it('alguien que no es miembro no ve tarjetas, resúmenes, líneas ni totales', async () => {
    const tarjeta = await crearTarjeta(anaId, 'Visa privada')
    await guardado(tarjeta, EN_DOS_MONEDAS('2026-11-26'))
    const intruso = base.conSesion(INTRUSO)
    for (const tabla of ['tarjeta', 'resumen_tarjeta', 'resumen_tarjeta_linea', 'resumen_tarjeta_total']) {
      const [fila] = await intruso.consultar<{ n: string }>(`select count(*) as n from ${tabla}`)
      expect(Number(fila!.n), tabla).toBe(0)
    }
  })

  it('alguien que no es miembro no puede guardar un resumen', async () => {
    const tarjeta = await crearTarjeta(anaId, 'Visa ajena')
    const error = await errorDe(guardar(base.conSesion(INTRUSO), tarjeta, EN_DOS_MONEDAS('2026-11-26')))
    expect(error.code).toBe('42501')
    expect(await base.admin.consultar('select 1 from resumen_tarjeta where tarjeta_id = $1', [tarjeta])).toEqual([])
  })
})
