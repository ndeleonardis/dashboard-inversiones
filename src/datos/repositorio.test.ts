import { createClient } from '@supabase/supabase-js'
import { describe, expect, expectTypeOf, it, vi } from 'vitest'
import { crearRepositorioFalso } from '../../tests/interfaz/repositorio-falso.ts'
import { MONEDAS } from '../dominio/moneda.ts'
import { resumenParaGuardar, type ResumenLeido } from '../dominio/resumenes/resumen.ts'
import { ErrorDeLaApp, idDelResumenYaCargado, traducirError } from './errores.ts'
import {
  crearRepositorioSupabase,
  type Fila,
  type FilaDeInversion,
  type OperacionVigente,
  type TotalDeInversiones,
} from './repositorio.ts'
import { Constants, type Database } from './tipos-base.ts'

const ID = '0b6c1f4e-7a52-4c3e-9d1a-2f8e5b7c9a10'
const NO_SE_ENCONTRO = 'No se encontró. Puede que alguien lo haya borrado'

// Un FCI de ejemplo que todavía no está cargado, para la compra con instrumento nuevo.
const FCI_NUEVO = {
  tipo: 'FCI',
  ticker: 'FCIEJ',
  nombre: 'Fondo Ejemplo',
  moneda: 'USD',
  vencimiento: null,
  codigo_cafci: '1234',
  ratio: null,
  subyacente: null,
  emisor: null,
  valor_nominal_residual: null,
  // Sin mercado: la base pone el de su tipo (C162).
  mercado: null,
} as const

// Un resumen de tarjeta inventado: un consumo en pesos, una devolución y uno en dólares.
const RESUMEN: ResumenLeido = {
  formato: 'icbc',
  cierre: '2026-11-26',
  vencimiento: '2026-12-09',
  lineas: [
    {
      seccion: 'consumos',
      fecha: '2026-11-10',
      descripcion: 'COMERCIO DE EJEMPLO',
      tarjeta: 'terminada en 1111',
      cuota: { numero: 2, de: 12 },
      centavos: 10000000n,
      moneda: 'ARS',
    },
    { seccion: 'ajustes', fecha: null, descripcion: 'DEVOLUCION', tarjeta: null, cuota: null, centavos: -5050n, moneda: 'ARS' },
    { seccion: 'consumos', fecha: '2026-11-12', descripcion: 'SERVICIO', tarjeta: null, cuota: null, centavos: 1200n, moneda: 'USD' },
  ],
  totales: { ARS: 9994950n, USD: 1200n },
}

type Pedido = { metodo: string; url: string }

// Un cliente de Supabase de verdad, con un fetch que contesta lo que contestaría
// la API. Anota cada pedido para ver qué se le mandó.
function conRespuesta(estado: number, cuerpo: unknown) {
  const pedidos: Pedido[] = []
  const enviados: unknown[] = []
  const fetchFalso: typeof fetch = async (entrada, opciones) => {
    pedidos.push({ metodo: opciones?.method ?? 'GET', url: String(entrada) })
    enviados.push(opciones?.body ? JSON.parse(String(opciones.body)) : null)
    return new Response(JSON.stringify(cuerpo), { status: estado, headers: { 'Content-Type': 'application/json' } })
  }
  const cliente = createClient<Database>('https://ejemplo.supabase.co', 'sb_publishable_prueba', {
    global: { fetch: fetchFalso },
    auth: { persistSession: false, autoRefreshToken: false },
  })
  return { repositorio: crearRepositorioSupabase(cliente), pedidos, enviados }
}

describe('repositorio con Supabase', () => {
  it('una edición que no encuentra la fila da "No se encontró", en lugar de pasar por buena', async () => {
    const { repositorio, pedidos } = conRespuesta(200, [])
    const error = await repositorio.editar('persona', ID, { nombre: 'Ana' }).catch((e: unknown) => e)
    expect(error).toBeInstanceOf(ErrorDeLaApp)
    expect(traducirError(error)).toEqual({ mensaje: NO_SE_ENCONTRO })
    expect(pedidos).toEqual([{ metodo: 'PATCH', url: expect.stringContaining(`/rest/v1/persona?id=eq.${ID}`) }])
  })

  it('un borrado que no encuentra la fila da el mismo error', async () => {
    const { repositorio, pedidos } = conRespuesta(200, [])
    const error = await repositorio.borrar('gasto', ID).catch((e: unknown) => e)
    expect(traducirError(error)).toEqual({ mensaje: NO_SE_ENCONTRO })
    expect(pedidos).toEqual([{ metodo: 'DELETE', url: expect.stringContaining(`/rest/v1/gasto?id=eq.${ID}`) }])
  })

  it('una edición que encuentra la fila devuelve cómo quedó', async () => {
    const guardada = { id: ID, nombre: 'Ana', email: null }
    const { repositorio } = conRespuesta(200, [guardada])
    await expect(repositorio.editar('persona', ID, { nombre: 'Ana' })).resolves.toEqual(guardada)
  })

  it('los gastos de un mes se piden con la fecha entre el primer día del mes y el del siguiente', async () => {
    const { repositorio, pedidos } = conRespuesta(200, [])
    await repositorio.listarDelMes('gasto', '2026-12-15')
    expect(pedidos).toEqual([{ metodo: 'GET', url: expect.stringContaining('/rest/v1/gasto?select=*&fecha=gte.2026-12-01&fecha=lt.2027-01-01') }])
  })

  it('una fila se pide por su id, y si no está vuelve vacía', async () => {
    const { repositorio, pedidos } = conRespuesta(200, [])
    await expect(repositorio.obtener('gasto', ID)).resolves.toBeNull()
    expect(pedidos).toEqual([{ metodo: 'GET', url: expect.stringContaining(`/rest/v1/gasto?select=*&id=eq.${ID}`) }])
  })

  it('un id que ni siquiera tiene forma de id también vuelve vacío', async () => {
    const { repositorio } = conRespuesta(400, {
      code: '22P02',
      details: null,
      hint: null,
      message: 'invalid input syntax for type uuid: "no-existe"',
    })
    await expect(repositorio.obtener('gasto', 'no-existe')).resolves.toBeNull()
  })

  it('un instrumento se guarda con sus datos propios en una sola llamada, sin mandar lo vacío (C10)', async () => {
    const { repositorio, pedidos, enviados } = conRespuesta(200, ID)
    const datos = {
      tipo: 'CEDEAR',
      ticker: 'EJM',
      nombre: 'Empresa Ejemplo',
      moneda: 'ARS',
      vencimiento: null,
      codigo_cafci: null,
      ratio: '20.5',
      subyacente: 'EJM',
      emisor: null,
      valor_nominal_residual: null,
      mercado: null,
    } as const
    await expect(repositorio.guardarInstrumento(datos, ID)).resolves.toBe(ID)
    expect(pedidos).toEqual([{ metodo: 'POST', url: expect.stringContaining('/rest/v1/rpc/guardar_instrumento') }])
    expect(enviados).toEqual([
      {
        p_id: ID,
        p_tipo: 'CEDEAR',
        p_ticker: 'EJM',
        p_nombre: 'Empresa Ejemplo',
        p_moneda: 'ARS',
        p_ratio: '20.5',
        p_subyacente: 'EJM',
      },
    ])
  })

  it('el mercado elegido viaja con el instrumento (C161, C164)', async () => {
    const { repositorio, enviados } = conRespuesta(200, ID)
    const accion = { ...FCI_NUEVO, tipo: 'ACCION', ticker: 'CRM', codigo_cafci: null, mercado: 'USA' }
    await repositorio.guardarInstrumento(accion, ID)
    await repositorio.guardarOperacionConInstrumento(
      { cuenta_id: ID, tipo: 'COMPRA', fecha: '2026-12-11', cantidad: '1', precio_unitario: '250', comision: '0' },
      accion,
    )
    expect(enviados.map((e) => (e as { p_mercado?: string }).p_mercado)).toEqual(['USA', 'USA'])
  })

  it('una compra con un instrumento nuevo va en una sola llamada, con los datos de los dos (C83)', async () => {
    const { repositorio, pedidos, enviados } = conRespuesta(200, ID)
    const operacion = { cuenta_id: ID, tipo: 'COMPRA', fecha: '2026-03-15', cantidad: '10', precio_unitario: '100.5', comision: '0' }
    await expect(repositorio.guardarOperacionConInstrumento(operacion, FCI_NUEVO)).resolves.toBe(ID)
    expect(pedidos).toEqual([
      { metodo: 'POST', url: expect.stringContaining('/rest/v1/rpc/guardar_operacion_con_instrumento') },
    ])
    expect(enviados).toEqual([
      {
        p_cuenta_id: ID,
        p_tipo_operacion: 'COMPRA',
        p_fecha: '2026-03-15',
        p_cantidad: '10',
        p_precio_unitario: '100.5',
        p_comision: '0',
        p_tipo: 'FCI',
        p_ticker: 'FCIEJ',
        p_nombre: 'Fondo Ejemplo',
        p_moneda: 'USD',
        p_codigo_cafci: '1234',
      },
    ])
  })

  it('el resumen del mes se pide para el grupo o para una persona (C25)', async () => {
    const { repositorio, pedidos, enviados } = conRespuesta(200, [])
    await repositorio.resumenMes('2026-10-01')
    await repositorio.resumenMes('2026-10-01', ID)
    expect(pedidos.map((p) => p.url)).toEqual([
      expect.stringContaining('/rest/v1/rpc/resumen_mes'),
      expect.stringContaining('/rest/v1/rpc/resumen_mes'),
    ])
    expect(enviados).toEqual([{ p_mes: '2026-10-01' }, { p_mes: '2026-10-01', p_persona: ID }])
  })

  it('los tipos de la base admiten null donde la base devuelve null (regla 5)', () => {
    type Funciones = Database['public']['Functions']
    expectTypeOf<Funciones['instrumentos_a_cotizar']['Returns'][number]['ultima_fecha']>().toEqualTypeOf<string | null>()
    expectTypeOf<Funciones['rinde_del_fondo']['Returns'][number]['rinde_30_dias']>().toEqualTypeOf<number | null>()
    expectTypeOf<Funciones['rinde_del_fondo']['Returns'][number]['desde_total']>().toEqualTypeOf<string | null>()
    expectTypeOf<FilaDeInversion['precio_actual']>().toEqualTypeOf<number | null>()
    expectTypeOf<FilaDeInversion['valor']>().toEqualTypeOf<number | null>()
    expectTypeOf<FilaDeInversion['costo']>().toEqualTypeOf<number>()
    expectTypeOf<TotalDeInversiones['valor']>().toEqualTypeOf<number | null>()
    // Una venta no tiene invertido ni valor (C142).
    expectTypeOf<OperacionVigente['invertido']>().toEqualTypeOf<number | null>()
    expectTypeOf<OperacionVigente['cantidad']>().toEqualTypeOf<number>()
  })

  it('la evolución de una posición y el rinde del fondo se piden con la cuenta y el instrumento (C114, C118)', async () => {
    const puntos = [{ fecha: '2026-10-20', valor: 2000000, invertido: 2000000 }]
    const evolucion = conRespuesta(200, puntos)
    expect(await evolucion.repositorio.evolucionDeLaPosicion(ID, ID)).toEqual(puntos)
    expect(evolucion.pedidos[0]?.url).toContain('/rest/v1/rpc/evolucion_de_la_posicion')
    expect(evolucion.enviados).toEqual([{ p_cuenta: ID, p_instrumento: ID }])

    const fila = { rinde_30_dias: 0.021, desde_30_dias: '2026-10-19', rinde_total: 0.03, desde_total: '2026-10-05' }
    const rinde = conRespuesta(200, [fila])
    expect(await rinde.repositorio.rindeDelFondo(ID)).toEqual(fila)
    expect(rinde.pedidos[0]?.url).toContain('/rest/v1/rpc/rinde_del_fondo')
    expect(rinde.enviados).toEqual([{ p_instrumento: ID }])
  })

  it('Inversiones y sus totales se piden con los filtros, sin mandar los vacíos (C127, C130, C131)', async () => {
    const { repositorio, pedidos, enviados } = conRespuesta(200, [])
    await repositorio.inversiones({})
    await repositorio.inversiones({ persona: ID })
    await repositorio.totalesDeInversiones({ cuenta: ID })
    await repositorio.totalesDeInversiones({ persona: '', cuenta: '' })
    expect(pedidos.map((p) => p.url)).toEqual([
      expect.stringContaining('/rest/v1/rpc/inversiones'),
      expect.stringContaining('/rest/v1/rpc/inversiones'),
      expect.stringContaining('/rest/v1/rpc/totales_de_inversiones'),
      expect.stringContaining('/rest/v1/rpc/totales_de_inversiones'),
    ])
    expect(enviados).toEqual([{}, { p_persona: ID }, { p_cuenta: ID }, {}])
  })

  it('las operaciones vigentes se piden de un solo instrumento, en el orden de la posición (C141)', async () => {
    const { repositorio, pedidos } = conRespuesta(200, [])
    await repositorio.operacionesVigentes(ID)
    expect(pedidos).toEqual([
      {
        metodo: 'GET',
        url: expect.stringContaining(`/rest/v1/operacion_vigente?select=*&instrumento_id=eq.${ID}&order=fecha.asc%2Corden.asc`),
      },
    ])
  })

  it('el repositorio falso responde Inversiones según el filtro, y las operaciones vigentes de un instrumento', async () => {
    const fila = {
      instrumento_id: ID,
      tipo: 'CEDEAR',
      moneda: 'ARS' as const,
      cantidad: 1,
      costo: 10,
      precio_promedio: 10,
      precio_actual: null,
      fecha_valor: null,
      valor: null,
      rendimiento: null,
      rendimiento_pct: null,
      sin_codigo_cafci: false,
    }
    const vigente = { id: ID, cuenta_id: ID, persona_id: ID, instrumento_id: ID, tipo: 'COMPRA', fecha: '2026-05-10', orden: 1 }
    const falso = crearRepositorioFalso({
      inversiones: { '|': [fila], [`${ID}|`]: [] },
      totales: { '|': [{ moneda: 'ARS', costo: 10, valor: null, instrumentos_sin_precio: 1, rendimiento: null, rendimiento_pct: null }] },
      operacion_vigente: [{ ...vigente, cantidad: 1, precio_unitario: 10, comision: 0, moneda: 'ARS', invertido: 10, valor: null, rendimiento: null, rendimiento_pct: null }],
    })
    expect(await falso.inversiones({})).toEqual([fila])
    expect(await falso.inversiones({ persona: ID })).toEqual([])
    expect(await falso.inversiones({ cuenta: ID })).toEqual([])
    expect(await falso.totalesDeInversiones({})).toHaveLength(1)
    expect(await falso.operacionesVigentes(ID)).toHaveLength(1)
    expect(await falso.operacionesVigentes('otro')).toEqual([])
  })

  it('un fondo sin valores no tiene rinde: devuelve null y no un cero (regla 5)', async () => {
    expect(await conRespuesta(200, []).repositorio.rindeDelFondo(ID)).toBeNull()
  })

  it('el repositorio falso responde lo que se le cargó para cada cuenta e instrumento', async () => {
    const punto = { fecha: '2026-10-20', valor: 10, invertido: 9 }
    const falso = crearRepositorioFalso({
      evolucion: { [`${ID}|${ID}`]: [punto] },
      rinde: { [ID]: { rinde_30_dias: null, desde_30_dias: null, rinde_total: 0.01, desde_total: '2026-10-19' } },
    })
    expect(await falso.evolucionDeLaPosicion(ID, ID)).toEqual([punto])
    expect(await falso.evolucionDeLaPosicion(ID, 'otro')).toEqual([])
    expect((await falso.rindeDelFondo(ID))?.rinde_total).toBe(0.01)
    expect(await falso.rindeDelFondo('otro')).toBeNull()
  })

  it('un error de la base llega entero, para que se traduzca a español', async () => {
    const { repositorio } = conRespuesta(409, {
      code: '23503',
      details: 'Key is still referenced from table "cuenta".',
      hint: null,
      message: 'update or delete on table "persona" violates foreign key constraint "cuenta_persona_fk" on table "cuenta"',
    })
    const error = await repositorio.borrar('persona', ID).catch((e: unknown) => e)
    expect(traducirError(error)).toEqual({ mensaje: 'No se puede borrar: esta persona tiene cuentas' })
  })

  it('la carga de un pesaje va en una sola llamada, con la fecha y todos los pesos (pesaje T8)', async () => {
    const { repositorio, pedidos, enviados } = conRespuesta(200, 2)
    const pesos = [
      { pesaje_integrante_id: ID, peso: '57.3', observaciones: null },
      { pesaje_integrante_id: ID, peso: '4.35', observaciones: 'Comió antes' },
    ]
    await expect(repositorio.guardarPesajes('2026-11-01', pesos)).resolves.toBe(2)
    expect(pedidos).toEqual([{ metodo: 'POST', url: expect.stringContaining('/rest/v1/rpc/guardar_pesajes') }])
    expect(enviados).toEqual([{ p_fecha: '2026-11-01', p_pesos: pesos }])
  })
})

describe('resumen de tarjeta con Supabase (T7)', () => {
  it('se guarda en una sola llamada, con la tarjeta, la categoría y los montos como texto exacto (C176)', async () => {
    const { repositorio, pedidos, enviados } = conRespuesta(200, ID)
    await expect(repositorio.guardarResumenDeTarjeta('tarjeta-1', 'categoria-1', RESUMEN)).resolves.toBe(ID)
    expect(pedidos).toEqual([{ metodo: 'POST', url: expect.stringContaining('/rest/v1/rpc/guardar_resumen_tarjeta') }])
    expect(enviados).toEqual([
      { p_tarjeta_id: 'tarjeta-1', p_tipo_gasto_id: 'categoria-1', p_resumen: resumenParaGuardar(RESUMEN) },
    ])
  })

  it('las líneas se piden de un solo resumen, en el orden del PDF (C183)', async () => {
    const { repositorio, pedidos } = conRespuesta(200, [])
    await repositorio.lineasDelResumen(ID)
    expect(pedidos[0]?.url).toContain('/rest/v1/resumen_tarjeta_linea?')
    expect(pedidos[0]?.url).toContain(`resumen_tarjeta_id=eq.${ID}`)
    expect(pedidos[0]?.url).toContain('order=orden')
  })
})

describe('repositorio falso', () => {
  it('guarda, lista, edita y borra en memoria, con la autoría completa', async () => {
    const repositorio = crearRepositorioFalso({ email: 'ana@example.com' })
    const ana = await repositorio.crear('persona', { nombre: 'Ana Ejemplo' })
    expect(ana).toMatchObject({ nombre: 'Ana Ejemplo', email: null, creado_por: 'ana@example.com', modificado_por: null })

    await repositorio.editar('persona', ana.id, { nombre: 'Ana E.' })
    expect(await repositorio.listar('persona')).toMatchObject([{ id: ana.id, nombre: 'Ana E.', modificado_por: 'ana@example.com' }])

    await repositorio.borrar('persona', ana.id)
    expect(await repositorio.listar('persona')).toEqual([])
  })

  it('una edición o un borrado que no encuentra la fila da el mismo error que con Supabase', async () => {
    const repositorio = crearRepositorioFalso()
    for (const intento of [repositorio.editar('persona', ID, { nombre: 'Ana' }), repositorio.borrar('persona', ID)]) {
      expect(traducirError(await intento.catch((e: unknown) => e))).toEqual({ mensaje: NO_SE_ENCONTRO })
    }
  })

  it('los montos se mandan como texto exacto y vuelven como número, igual que con Supabase', async () => {
    const repositorio = crearRepositorioFalso()
    const gasto = await repositorio.crear('gasto', { tipo_gasto_id: ID, fecha: '2026-10-01', monto: '1234.56', moneda: 'ARS' })
    expect(gasto).toMatchObject({ monto: 1234.56, persona_id: null, descripcion: null })
  })

  it('lista los gastos de un mes y busca una fila por su id, igual que con Supabase', async () => {
    const repositorio = crearRepositorioFalso()
    const datos = { tipo_gasto_id: ID, monto: '10', moneda: 'ARS' } as const
    await repositorio.crear('gasto', { ...datos, fecha: '2026-09-30' })
    const octubre = await repositorio.crear('gasto', { ...datos, fecha: '2026-10-01' })
    await repositorio.crear('gasto', { ...datos, fecha: '2026-11-01' })

    expect(await repositorio.listarDelMes('gasto', '2026-10-20')).toEqual([octubre])
    expect(await repositorio.obtener('gasto', octubre.id)).toEqual(octubre)
    expect(await repositorio.obtener('gasto', ID)).toBeNull()
  })

  it('lo que devuelve es una copia: cambiarla no cambia lo guardado', async () => {
    const repositorio = crearRepositorioFalso()
    const ana = await repositorio.crear('persona', { nombre: 'Ana Ejemplo' })
    ana.nombre = 'Otro'
    expect(await repositorio.listar('persona')).toMatchObject([{ nombre: 'Ana Ejemplo' }])
  })

  describe('compra con un instrumento nuevo (cambio instrumento-en-la-operacion)', () => {
    const operacion = { cuenta_id: ID, tipo: 'COMPRA', fecha: '2026-03-15', cantidad: '10', precio_unitario: '100' }

    it('guarda el instrumento con sus datos propios y la operación en su moneda', async () => {
      const repositorio = crearRepositorioFalso()
      const id = await repositorio.guardarOperacionConInstrumento(operacion, FCI_NUEVO)
      const [guardado] = await repositorio.listar('instrumento')
      expect(guardado).toMatchObject({ tipo: 'FCI', ticker: 'FCIEJ', moneda: 'USD' })
      expect(await repositorio.listar('instrumento_fci')).toMatchObject([{ instrumento_id: guardado!.id, codigo_cafci: '1234' }])
      expect(await repositorio.obtener('operacion', id)).toMatchObject({
        instrumento_id: guardado!.id,
        moneda: 'USD',
        cantidad: 10,
        comision: 0,
      })
    })

    it('si la operación falla, no queda el instrumento, igual que en la base (C83)', async () => {
      const repositorio = crearRepositorioFalso()
      const crear = repositorio.crear.bind(repositorio)
      const rechazo = { code: '23514', message: 'violates check constraint "operacion_cantidad_positiva"' }
      vi.spyOn(repositorio, 'crear').mockImplementation(((tabla: string, datos: never) =>
        tabla === 'operacion' ? Promise.reject(rechazo) : crear(tabla as 'instrumento', datos)) as typeof repositorio.crear)
      await expect(repositorio.guardarOperacionConInstrumento(operacion, FCI_NUEVO)).rejects.toBe(rechazo)
      expect(await repositorio.listar('instrumento')).toEqual([])
      expect(await repositorio.listar('instrumento_fci')).toEqual([])
    })
  })

  describe('pesaje (T8)', () => {
    async function conIntegrantes() {
      const repositorio = crearRepositorioFalso()
      const uno = await repositorio.crear('pesaje_integrante', { nombre: 'Ana Ejemplo', objetivo: 'bajar' })
      const otro = await repositorio.crear('pesaje_integrante', { nombre: 'Mascota de ejemplo' })
      return { repositorio, uno: uno.id, otro: otro.id }
    }

    it('un integrante nuevo arranca activo y sin objetivo, como en la base', async () => {
      const { repositorio, otro } = await conIntegrantes()
      expect(await repositorio.obtener('pesaje_integrante', otro)).toMatchObject({ objetivo: 'ninguno', activo: true })
    })

    it('guarda la carga entera, y la vista trae la variación contra el pesaje anterior', async () => {
      const { repositorio, uno, otro } = await conIntegrantes()
      await repositorio.guardarPesajes('2026-10-25', [{ pesaje_integrante_id: uno, peso: '57', observaciones: null }])
      await repositorio.guardarPesajes('2026-11-01', [
        { pesaje_integrante_id: uno, peso: '56.85', observaciones: null },
        { pesaje_integrante_id: otro, peso: '4.35', observaciones: 'Comió antes' },
      ])
      const vista = await repositorio.listar('pesaje_con_variacion')
      expect(vista.map(({ nombre, fecha, peso, variacion, objetivo }) => [nombre, fecha, peso, variacion, objetivo])).toEqual([
        ['Ana Ejemplo', '2026-10-25', 57, null, 'bajar'],
        ['Ana Ejemplo', '2026-11-01', 56.85, -0.15, 'bajar'],
        ['Mascota de ejemplo', '2026-11-01', 4.35, null, 'ninguno'],
      ])
    })

    it('si alguien ya tenía peso ese día, rechaza el lote entero con el error de la base', async () => {
      const { repositorio, uno, otro } = await conIntegrantes()
      await repositorio.guardarPesajes('2026-11-01', [{ pesaje_integrante_id: uno, peso: '57', observaciones: null }])
      const error = await repositorio
        .guardarPesajes('2026-11-01', [
          { pesaje_integrante_id: otro, peso: '4.35', observaciones: null },
          { pesaje_integrante_id: uno, peso: '58', observaciones: null },
        ])
        .catch((e: unknown) => e)
      expect(traducirError(error)).toEqual({ mensaje: 'Ya tiene un pesaje ese día', campo: 'fecha' })
      expect(await repositorio.listar('pesaje')).toHaveLength(1)
    })

    it('sin pesos da el error de la base', async () => {
      const { repositorio } = await conIntegrantes()
      const error = await repositorio.guardarPesajes('2026-11-01', []).catch((e: unknown) => e)
      expect(traducirError(error)).toEqual({ mensaje: 'Cargá al menos un peso' })
    })

    it('no borra a alguien con pesajes, igual que la base (C49)', async () => {
      const { repositorio, uno, otro } = await conIntegrantes()
      await repositorio.guardarPesajes('2026-11-01', [{ pesaje_integrante_id: uno, peso: '57', observaciones: null }])
      const error = await repositorio.borrar('pesaje_integrante', uno).catch((e: unknown) => e)
      expect(traducirError(error)).toEqual({
        mensaje: 'No se puede borrar: tiene pesajes cargados. Desactivalo para que no aparezca en la carga',
      })
      await repositorio.borrar('pesaje_integrante', otro)
    })
  })
})

describe('tipos generados de la base', () => {
  it('la moneda de la base es la misma que la de la app (regla 2)', () => {
    expect(Constants.public.Enums.moneda).toEqual(MONEDAS)
  })

  // Lo comprueba el chequeo de tipos (npm run verificar). Si el valor perdiera
  // el null, una pantalla podría mostrar "$ 0" donde falta el precio.
  it('el valor actual puede faltar, y el costo no (regla 5)', () => {
    expectTypeOf<Fila<'posicion'>['valor']>().toEqualTypeOf<number | null>()
    expectTypeOf<Fila<'posicion'>['fecha_valor']>().toEqualTypeOf<string | null>()
    expectTypeOf<Fila<'posicion'>['rendimiento']>().toEqualTypeOf<number | null>()
    expectTypeOf<Fila<'invertido_por_persona'>['valor']>().toEqualTypeOf<number | null>()
    expectTypeOf<Fila<'invertido_grupo'>['rendimiento_pct']>().toEqualTypeOf<number | null>()
    expectTypeOf<Fila<'posicion'>['costo']>().toEqualTypeOf<number>()
    expectTypeOf<Fila<'invertido_grupo'>['instrumentos_sin_precio']>().toEqualTypeOf<number>()
  })

  // Si la variación perdiera el null, el primer pesaje mostraría "0,00 kg" en
  // lugar de "Primer pesaje" (C56).
  it('la variación y las observaciones del pesaje pueden faltar, y el peso no (pesaje T5)', () => {
    expectTypeOf<Fila<'pesaje_con_variacion'>['variacion']>().toEqualTypeOf<number | null>()
    expectTypeOf<Fila<'pesaje_con_variacion'>['observaciones']>().toEqualTypeOf<string | null>()
    expectTypeOf<Fila<'pesaje_con_variacion'>['peso']>().toEqualTypeOf<number>()
  })
})

// T5 (precio de acciones, CEDEARs y ONs). Al abrir la app se le pide al
// servidor que traiga precios de mercado. La app solo manda su sesión: las
// claves de PPI nunca pasan por el navegador (C157). Y si algo falla, la app
// sigue como si nada (C155).
describe('pedirPreciosDeMercado', () => {
  type Llamada = { url: string; opciones: RequestInit | undefined }

  function conServidor(responder: () => Promise<Response>, token: string | null = 'token-de-la-sesion') {
    const llamadas: Llamada[] = []
    const fetchDelServidor: typeof fetch = async (entrada, opciones) => {
      llamadas.push({ url: String(entrada), opciones })
      return responder()
    }
    const cliente = createClient<Database>('https://ejemplo.supabase.co', 'sb_publishable_prueba', {
      auth: { persistSession: false, autoRefreshToken: false },
    })
    vi.spyOn(cliente.auth, 'getSession').mockResolvedValue({
      data: { session: token === null ? null : ({ access_token: token } as never) },
      error: null,
    } as never)
    const repositorio = crearRepositorioSupabase(cliente, { fetch: fetchDelServidor })
    return { repositorio, llamadas }
  }

  const json = (cuerpo: unknown, estado = 200) =>
    Promise.resolve(new Response(JSON.stringify(cuerpo), { status: estado, headers: { 'Content-Type': 'application/json' } }))

  it('manda un POST a /api/precios con el token de la sesión, y nada más (C157)', async () => {
    const { repositorio, llamadas } = conServidor(() => json({ pedido: true, guardados: 3 }))
    expect(await repositorio.pedirPreciosDeMercado()).toEqual({ pedido: true, guardados: 3 })
    expect(llamadas).toHaveLength(1)
    expect(llamadas[0]!.url).toBe('/api/precios')
    expect(llamadas[0]!.opciones?.method).toBe('POST')
    expect(llamadas[0]!.opciones?.headers).toEqual({ Authorization: 'Bearer token-de-la-sesion' })
    expect(llamadas[0]!.opciones?.body).toBeUndefined()
    expect(llamadas[0]!.opciones?.signal).toBeInstanceOf(AbortSignal)
  })

  it('si alguien pidió hace poco, devuelve que no se pidió', async () => {
    const { repositorio } = conServidor(() => json({ pedido: false, guardados: 0 }))
    expect(await repositorio.pedirPreciosDeMercado()).toEqual({ pedido: false, guardados: 0 })
  })

  it('sin sesión no pide nada (C158)', async () => {
    const { repositorio, llamadas } = conServidor(() => json({ pedido: true, guardados: 1 }), null)
    expect(await repositorio.pedirPreciosDeMercado()).toBeNull()
    expect(llamadas).toEqual([])
  })

  it('cualquier falla da null y nunca un error (C155)', async () => {
    const fallas: [string, () => Promise<Response>][] = [
      ['una copia sin el servicio (404)', () => json({ message: 'Not Found' }, 404)],
      ['el servicio falló (500)', () => json({ message: 'error' }, 500)],
      ['sin permiso (401)', () => json({ pedido: false, guardados: 0 }, 401)],
      ['sin conexión', () => Promise.reject(new TypeError('Failed to fetch'))],
      ['se cortó por tiempo', () => Promise.reject(new DOMException('The operation timed out.', 'TimeoutError'))],
      ['el servidor de desarrollo devuelve la página', () => Promise.resolve(new Response('<!doctype html>', { status: 200 }))],
      ['un JSON con otra forma', () => json({ ok: true })],
      ['guardados que no es un número', () => json({ pedido: true, guardados: 'muchos' })],
    ]
    for (const [caso, responder] of fallas) {
      const { repositorio } = conServidor(responder)
      expect(await repositorio.pedirPreciosDeMercado(), caso).toBeNull()
    }
  })

  it('el repositorio falso responde lo que se le configure, y por defecto null', async () => {
    expect(await crearRepositorioFalso().pedirPreciosDeMercado()).toBeNull()
    const falso = crearRepositorioFalso({ preciosDeMercado: async () => ({ pedido: true, guardados: 2 }) })
    expect(await falso.pedirPreciosDeMercado()).toEqual({ pedido: true, guardados: 2 })
  })
})

describe('resumen de tarjeta en el repositorio falso, igual que la base (T6, T7)', () => {
  async function conTarjeta() {
    const repositorio = crearRepositorioFalso()
    const persona = await repositorio.crear('persona', { nombre: 'Ana Ejemplo' })
    const tarjeta = await repositorio.crear('tarjeta', { persona_id: persona.id, nombre: 'Visa de ejemplo' })
    const categoria = await repositorio.crear('tipo_gasto', { nombre: 'Tarjeta' })
    return { repositorio, tarjeta: tarjeta.id, categoria: categoria.id }
  }

  it('deja un gasto por moneda con el total, el vencimiento y sin persona, y las líneas en orden (C176, C181)', async () => {
    const { repositorio, tarjeta, categoria } = await conTarjeta()
    const id = await repositorio.guardarResumenDeTarjeta(tarjeta, categoria, RESUMEN)
    const gastos = (await repositorio.listar('gasto')).filter((g) => g.resumen_tarjeta_id === id)
    expect(gastos.map(({ monto, moneda, fecha, persona_id, tipo_gasto_id, descripcion }) => [
      monto, moneda, fecha, persona_id, tipo_gasto_id, descripcion,
    ])).toEqual([
      [99949.5, 'ARS', '2026-12-09', null, categoria, 'Resumen de Visa de ejemplo'],
      [12, 'USD', '2026-12-09', null, categoria, 'Resumen de Visa de ejemplo'],
    ])
    const lineas = await repositorio.lineasDelResumen(id)
    expect(lineas.map((l) => [l.orden, l.monto, l.cuota_numero, l.cuota_de])).toEqual([
      [1, 100000, 2, 12],
      [2, -50.5, null, null],
      [3, 12, null, null],
    ])
    expect(await repositorio.listar('resumen_tarjeta_total')).toHaveLength(2)
  })

  it('un total en cero no deja gasto', async () => {
    const { repositorio, tarjeta, categoria } = await conTarjeta()
    const sinDolares = { ...RESUMEN, lineas: RESUMEN.lineas.slice(0, 2), totales: { ARS: 9994950n, USD: 0n } }
    await repositorio.guardarResumenDeTarjeta(tarjeta, categoria, sinDolares)
    expect((await repositorio.listar('gasto')).map((g) => g.moneda)).toEqual(['ARS'])
  })

  it('un resumen sin líneas y con los totales en cero se guarda sin gastos, como en la base', async () => {
    const { repositorio, tarjeta, categoria } = await conTarjeta()
    const vacio = { ...RESUMEN, lineas: [], totales: { ARS: 0n, USD: 0n } }
    await repositorio.guardarResumenDeTarjeta(tarjeta, categoria, vacio)
    expect(await repositorio.listar('resumen_tarjeta')).toHaveLength(1)
    expect(await repositorio.listar('gasto')).toEqual([])
  })

  it('si no cuadra, rechaza con el error de la base y no guarda nada (C177)', async () => {
    const { repositorio, tarjeta, categoria } = await conTarjeta()
    const error = await repositorio
      .guardarResumenDeTarjeta(tarjeta, categoria, { ...RESUMEN, totales: { ARS: 9994951n, USD: 1200n } })
      .catch((e: unknown) => e)
    expect(error).toMatchObject({ code: 'LH008' })
    expect(await repositorio.listar('resumen_tarjeta')).toEqual([])
    expect(await repositorio.listar('gasto')).toEqual([])
  })

  it('el mismo cierre dos veces da LH009 con el resumen que ya está (C179)', async () => {
    const { repositorio, tarjeta, categoria } = await conTarjeta()
    const id = await repositorio.guardarResumenDeTarjeta(tarjeta, categoria, RESUMEN)
    const error = await repositorio.guardarResumenDeTarjeta(tarjeta, categoria, RESUMEN).catch((e: unknown) => e)
    expect(idDelResumenYaCargado(error)).toBe(id)
    expect(await repositorio.listar('gasto')).toHaveLength(2)
  })

  it('el gasto no cambia monto, moneda ni fecha ni se borra suelto; la categoría sí cambia (C189)', async () => {
    const { repositorio, tarjeta, categoria } = await conTarjeta()
    await repositorio.guardarResumenDeTarjeta(tarjeta, categoria, RESUMEN)
    const [gasto] = await repositorio.listar('gasto')
    for (const cambio of [{ monto: '1' }, { moneda: 'USD' as const }, { fecha: '2026-12-10' }]) {
      const error = await repositorio.editar('gasto', gasto!.id, cambio).catch((e: unknown) => e)
      expect(error, JSON.stringify(cambio)).toMatchObject({ code: 'LH010' })
    }
    expect(await repositorio.borrar('gasto', gasto!.id).catch((e: unknown) => e)).toMatchObject({ code: 'LH010' })
    const otra = await repositorio.crear('tipo_gasto', { nombre: 'Otra' })
    await expect(repositorio.editar('gasto', gasto!.id, { tipo_gasto_id: otra.id })).resolves.toMatchObject({
      tipo_gasto_id: otra.id,
      monto: 99949.5,
    })
  })

  it('borrar el resumen se lleva sus líneas, sus totales y sus gastos (C188)', async () => {
    const { repositorio, tarjeta, categoria } = await conTarjeta()
    const id = await repositorio.guardarResumenDeTarjeta(tarjeta, categoria, RESUMEN)
    await repositorio.borrar('resumen_tarjeta', id)
    for (const tabla of ['resumen_tarjeta', 'resumen_tarjeta_linea', 'resumen_tarjeta_total', 'gasto'] as const) {
      expect(await repositorio.listar(tabla), tabla).toEqual([])
    }
  })

  it('una tarjeta con resúmenes no se borra, igual que en la base', async () => {
    const { repositorio, tarjeta, categoria } = await conTarjeta()
    await repositorio.guardarResumenDeTarjeta(tarjeta, categoria, RESUMEN)
    const error = await repositorio.borrar('tarjeta', tarjeta).catch((e: unknown) => e)
    expect(traducirError(error)).toEqual({ mensaje: 'No se puede borrar: esta tarjeta tiene resúmenes cargados' })
  })
})
