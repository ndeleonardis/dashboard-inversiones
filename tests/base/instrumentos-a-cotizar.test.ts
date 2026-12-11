// T2. Lo que el proceso externo necesita para traer precios: qué instrumentos
// existen y con qué clave pedirlos. Sin cantidades, cuentas ni personas.
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { errorDe, guardarPrecios } from './ayudas.ts'
import { crearBase, type BaseDePrueba } from './crear-base.ts'

const ANA = 'ana@example.com'

let base: BaseDePrueba
let fondo: string
let cedear: string

beforeAll(async () => {
  base = await crearBase()
  await base.admin.consultar(`insert into persona (nombre, email) values ('Ana', $1)`, [ANA])
  fondo = (
    await base.admin.consultar<{ id: string }>(
      `select public.guardar_instrumento('FCI', 'FONDOA', 'Fondo Ejemplo', 'ARS', p_codigo_cafci => '1234') as id`,
    )
  )[0]!.id
  cedear = (
    await base.admin.consultar<{ id: string }>(
      `insert into instrumento (tipo, ticker, nombre, moneda) values ('CEDEAR', 'EJEMD', 'Ejemplo', 'USD') returning id`,
    )
  )[0]!.id
})

afterAll(async () => {
  await base.cerrar()
})

describe('instrumentos_a_cotizar()', () => {
  it('devuelve cada instrumento con su clave y su mercado, y nada más', async () => {
    const filas = await base.cargaPrecios.consultar('select * from public.instrumentos_a_cotizar()')
    // La clave es con lo que se pide el precio: el código CAFCI de un FCI y el ticker del resto.
    // El mercado dice a qué fuente se le pide (cambio del 2026-12-11).
    expect(filas).toEqual([
      { id: cedear, tipo: 'CEDEAR', ticker: 'EJEMD', moneda: 'USD', codigo_cafci: null, clave: 'EJEMD', ultima_fecha: null, precio_cada: 1, mercado: 'ARG' },
      { id: fondo, tipo: 'FCI', ticker: 'FONDOA', moneda: 'ARS', codigo_cafci: '1234', clave: '1234', ultima_fecha: null, precio_cada: 1, mercado: 'ARG' },
    ])
  })

  it('precio_cada es el del tipo: 100 para la ON y 1 para el resto (C152)', async () => {
    const [on] = await base.admin.consultar<{ id: string }>(
      `insert into instrumento (tipo, ticker, nombre, moneda, vencimiento) values ('ON', 'EJEOD', 'ON Ejemplo', 'USD', '2030-01-01') returning id`,
    )
    const filas = await base.cargaPrecios.consultar<{ id: string; precio_cada: number }>(
      'select id, precio_cada from public.instrumentos_a_cotizar()',
    )
    expect(filas.find((f) => f.id === on!.id)?.precio_cada).toBe(100)
    expect(filas.find((f) => f.id === cedear)?.precio_cada).toBe(1)
  })

  it('ultima_fecha es la del último valor guardado, o null si no hay ninguno (C110)', async () => {
    const [fila] = await base.admin.consultar<{ id: string }>(
      `select public.guardar_instrumento('FCI', 'FONDOC', 'Fondo Ejemplo', 'ARS', p_codigo_cafci => '5678') as id`,
    )
    const id = fila!.id
    const ultima = async () =>
      (
        await base.cargaPrecios.consultar<{ id: string; ultima_fecha: string | null }>(
          `select id, ultima_fecha::text from public.instrumentos_a_cotizar()`,
        )
      ).find((f) => f.id === id)!.ultima_fecha
    expect(await ultima()).toBeNull()
    await guardarPrecios(base.cargaPrecios, [
      { instrumento_id: id, fecha: '2026-10-19', valor: '100', cada: 1000, moneda: 'ARS', fuente: 'CAFCI' },
      { instrumento_id: id, fecha: '2026-10-21', valor: '101', cada: 1000, moneda: 'ARS', fuente: 'CAFCI' },
    ])
    expect(await ultima()).toBe('2026-10-21')
    // Si se corrige el código CAFCI, los precios se borran y vuelve a pedir el histórico.
    await base.admin.consultar(`update instrumento_fci set codigo_cafci = '9999' where instrumento_id = $1`, [id])
    expect(await ultima()).toBeNull()
  })

  it('un FCI sin código CAFCI no tiene clave', async () => {
    const [fila] = await base.admin.consultar<{ id: string }>(
      `select public.guardar_instrumento('FCI', 'FONDOB', 'Fondo Ejemplo', 'ARS') as id`,
    )
    const filas = await base.cargaPrecios.consultar<{ id: string; clave: string | null }>(
      'select id, clave from public.instrumentos_a_cotizar()',
    )
    expect(filas.find((f) => f.id === fila!.id)?.clave).toBeNull()
  })

  it('solo la ejecuta carga_precios', async () => {
    const deAna = await errorDe(base.conSesion(ANA).consultar('select * from public.instrumentos_a_cotizar()'))
    expect(deAna.code).toBe('42501')
    const delAnonimo = await errorDe(base.anonimo.consultar('select * from public.instrumentos_a_cotizar()'))
    expect(delAnonimo.code).toBe('42501')
  })
})
