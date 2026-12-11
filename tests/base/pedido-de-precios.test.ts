// T1 (precio de acciones, CEDEARs y ONs). La base decide quién puede pedir
// precios al abrir la app y cada cuánto, y que se mande un solo aviso por día.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { errorDe } from './ayudas.ts'
import { crearBase, type BaseDePrueba } from './crear-base.ts'

const ANA = 'ana@example.com'
const AJENA = 'ajena@example.com'

let base: BaseDePrueba

const reservar = async (email = ANA) =>
  (await base.conSesion(email).consultar<{ r: boolean }>('select public.reservar_pedido_de_precios() as r'))[0]!.r

const avisar = async () =>
  (await base.cargaPrecios.consultar<{ r: boolean }>('select public.reservar_aviso_del_dia() as r'))[0]!.r

const avisarFalla = async () =>
  (await base.cargaPrecios.consultar<{ r: boolean }>('select public.reservar_aviso_de_falla_del_dia() as r'))[0]!.r

const avisarFuente = async () =>
  (await base.cargaPrecios.consultar<{ r: boolean }>('select public.reservar_aviso_de_fuente_del_dia() as r'))[0]!.r

beforeAll(async () => {
  base = await crearBase()
  await base.admin.consultar(`insert into persona (nombre, email) values ('Ana', $1)`, [ANA])
})

beforeEach(async () => {
  await base.admin.consultar('update public.pedido_de_precios set pedido_en = null, avisado_el = null, falla_avisada_el = null, fuente_avisada_el = null')
})

afterAll(async () => {
  await base.cerrar()
})

describe('reservar_pedido_de_precios()', () => {
  it('la primera vez da true y enseguida da false (C149)', async () => {
    expect(await reservar()).toBe(true)
    expect(await reservar()).toBe(false)
  })

  it('pasados 20 minutos vuelve a dar true (C148)', async () => {
    expect(await reservar()).toBe(true)
    await base.admin.consultar(`update public.pedido_de_precios set pedido_en = now() - interval '21 minutes'`)
    expect(await reservar()).toBe(true)
    // A los 19 minutos todavía no.
    await base.admin.consultar(`update public.pedido_de_precios set pedido_en = now() - interval '19 minutes'`)
    expect(await reservar()).toBe(false)
  })

  it('quien entró pero no es del grupo recibe un error y no reserva (C158)', async () => {
    const error = await errorDe(base.conSesion(AJENA).consultar('select public.reservar_pedido_de_precios()'))
    expect(error.code).toBe('42501')
    // No gastó la reserva: un miembro puede pedir.
    expect(await reservar()).toBe(true)
  })

  it('ni el anónimo ni carga_precios pueden ejecutarla (C158)', async () => {
    const delAnonimo = await errorDe(base.anonimo.consultar('select public.reservar_pedido_de_precios()'))
    expect(delAnonimo.code).toBe('42501')
    const deCarga = await errorDe(base.cargaPrecios.consultar('select public.reservar_pedido_de_precios()'))
    expect(deCarga.code).toBe('42501')
  })
})

describe('reservar_aviso_del_dia()', () => {
  it('da true una vez por día (C156)', async () => {
    expect(await avisar()).toBe(true)
    expect(await avisar()).toBe(false)
    await base.admin.consultar(`update public.pedido_de_precios set avisado_el = avisado_el - 1`)
    expect(await avisar()).toBe(true)
  })

  it('el día es el argentino', async () => {
    await avisar()
    const [fila] = await base.admin.consultar<{ igual: boolean }>(
      `select avisado_el = (now() at time zone 'America/Argentina/Buenos_Aires')::date as igual from public.pedido_de_precios`,
    )
    expect(fila!.igual).toBe(true)
  })

  it('solo la ejecuta carga_precios', async () => {
    const deAna = await errorDe(base.conSesion(ANA).consultar('select public.reservar_aviso_del_dia()'))
    expect(deAna.code).toBe('42501')
    const delAnonimo = await errorDe(base.anonimo.consultar('select public.reservar_aviso_del_dia()'))
    expect(delAnonimo.code).toBe('42501')
  })
})

describe('reservar_aviso_de_falla_del_dia() (revisión de código)', () => {
  it('el aviso de falla tiene su propio tope: un mail de problemas no lo tapa (C156)', async () => {
    expect(await avisar()).toBe(true)
    expect(await avisarFalla()).toBe(true)
    expect(await avisarFalla()).toBe(false)
    expect(await avisar()).toBe(false)
  })

  it('solo la ejecuta carga_precios', async () => {
    const deAna = await errorDe(base.conSesion(ANA).consultar('select public.reservar_aviso_de_falla_del_dia()'))
    expect(deAna.code).toBe('42501')
    const delAnonimo = await errorDe(base.anonimo.consultar('select public.reservar_aviso_de_falla_del_dia()'))
    expect(delAnonimo.code).toBe('42501')
  })
})

describe('reservar_aviso_de_fuente_del_dia() (revisión del cambio de USA y cripto)', () => {
  it('una fuente que no respondió tiene su propio tope: no tapa la falla del flujo ni la tapa (C156)', async () => {
    expect(await avisarFuente()).toBe(true)
    expect(await avisarFuente()).toBe(false)
    expect(await avisarFalla()).toBe(true)
    expect(await avisar()).toBe(true)
  })

  it('solo la ejecuta carga_precios', async () => {
    const deAna = await errorDe(base.conSesion(ANA).consultar('select public.reservar_aviso_de_fuente_del_dia()'))
    expect(deAna.code).toBe('42501')
  })
})

describe('la tabla pedido_de_precios', () => {
  it('tiene una sola fila', async () => {
    const error = await errorDe(base.admin.consultar('insert into public.pedido_de_precios (id) values (false)'))
    expect(error.code).toBe('23514')
    const filas = await base.admin.consultar('select * from public.pedido_de_precios')
    expect(filas).toHaveLength(1)
  })

  it('nadie la escribe directo', async () => {
    for (const consultor of [base.conSesion(ANA), base.anonimo, base.cargaPrecios]) {
      const escritura = await errorDe(consultor.consultar('update public.pedido_de_precios set pedido_en = null'))
      expect(escritura.code).toBe('42501')
    }
  })

  it('un miembro la lee; quien no es del grupo no ve nada, y el anónimo y carga_precios no pueden', async () => {
    expect(await base.conSesion(ANA).consultar('select * from public.pedido_de_precios')).toHaveLength(1)
    expect(await base.conSesion(AJENA).consultar('select * from public.pedido_de_precios')).toHaveLength(0)
    for (const consultor of [base.anonimo, base.cargaPrecios]) {
      const lectura = await errorDe(consultor.consultar('select * from public.pedido_de_precios'))
      expect(lectura.code).toBe('42501')
    }
  })
})
