// T1. Los precios los escribe solo el proceso externo, con el rol
// carga_precios y a través de guardar_precios(). Los miembros solo los leen, y
// carga_precios no ve ningún dato personal.
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { errorDe, guardarPrecios, type PrecioParaGuardar } from './ayudas.ts'
import { crearBase, type BaseDePrueba } from './crear-base.ts'

const ANA = 'ana@example.com'

let base: BaseDePrueba
let contador = 0

beforeAll(async () => {
  base = await crearBase()
  await base.admin.consultar(`insert into persona (nombre, email) values ('Ana', $1)`, [ANA])
})

afterAll(async () => {
  await base.cerrar()
})

async function instrumento(moneda: 'ARS' | 'USD' = 'ARS'): Promise<string> {
  contador += 1
  const [fila] = await base.admin.consultar<{ id: string }>(
    `insert into instrumento (tipo, ticker, nombre, moneda) values ('CEDEAR', $1, 'Ejemplo', $2) returning id`,
    [`TICK${contador}`, moneda],
  )
  return fila!.id
}

type Precio = PrecioParaGuardar

const guardar = (precios: Precio[]) => guardarPrecios(base.cargaPrecios, precios)

function precioDe(id: string, cambios: Partial<Precio> = {}): Precio {
  return { instrumento_id: id, fecha: '2026-11-02', valor: '2345678.9', cada: 1000, moneda: 'ARS', fuente: 'CAFCI', ...cambios }
}

async function preciosDe(id: string) {
  return base.admin.consultar<{ fecha: string; valor: string; cada: number; fuente: string }>(
    `select to_char(fecha, 'YYYY-MM-DD') as fecha, valor::text as valor, cada, fuente
     from precio where instrumento_id = $1 order by fecha`,
    [id],
  )
}

describe('carga_precios guarda los precios', () => {
  it('guarda el valor con su fecha, cada cuántas unidades y su fuente', async () => {
    const id = await instrumento()
    expect(await guardar([precioDe(id)])).toEqual({ guardados: 1, salteados: 0 })
    expect(await preciosDe(id)).toEqual([{ fecha: '2026-11-02', valor: '2345678.9', cada: 1000, fuente: 'CAFCI' }])
  })

  it('reemplaza el valor de una fecha cuando la fuente lo corrige, sin duplicar', async () => {
    const id = await instrumento()
    await guardar([precioDe(id)])
    await guardar([precioDe(id, { valor: '2345680.1' })])
    expect(await preciosDe(id)).toEqual([{ fecha: '2026-11-02', valor: '2345680.1', cada: 1000, fuente: 'CAFCI' }])
  })

  it('si el valor no cambió, no cuenta como cambio', async () => {
    const id = await instrumento()
    await guardar([precioDe(id)])
    expect(await guardar([precioDe(id)])).toEqual({ guardados: 0, salteados: 0 })
  })

  it('guarda varias fechas de una vez', async () => {
    const id = await instrumento()
    await guardar([precioDe(id, { fecha: '2026-10-30' }), precioDe(id)])
    expect((await preciosDe(id)).map((p) => p.fecha)).toEqual(['2026-10-30', '2026-11-02'])
  })

  it('si un precio de la corrida es inválido, no guarda ninguno', async () => {
    const id = await instrumento()
    const error = await errorDe(guardar([precioDe(id, { fecha: '2026-10-30' }), precioDe(id, { valor: 0 })]))
    expect(error.constraint).toBe('precio_valor_positivo')
    expect(await preciosDe(id)).toEqual([])
  })
})

describe('qué se guarda y qué no', () => {
  it('un precio en otra moneda que la del instrumento no se guarda (regla 2)', async () => {
    const id = await instrumento('ARS')
    expect(await guardar([precioDe(id, { moneda: 'USD' })])).toEqual({ guardados: 0, salteados: 1 })
    expect(await preciosDe(id)).toEqual([])
    // Aunque se escriba directo en la tabla, la clave foránea lo impide.
    const directo = await errorDe(
      base.admin.consultar(
        `insert into precio (instrumento_id, fecha, valor, cada, moneda, fuente) values ($1, '2026-11-02', 1, 1, 'USD', 'X')`,
        [id],
      ),
    )
    expect(directo.constraint).toBe('precio_moneda_instrumento_fk')
  })

  it('una fecha posterior a hoy se rechaza y no se guarda nada de la corrida', async () => {
    const id = await instrumento()
    const error = await errorDe(guardar([precioDe(id), precioDe(id, { fecha: '2999-01-01' })]))
    expect(error.code).toBe('LH005')
    expect(await preciosDe(id)).toEqual([])
  })

  it('si la corrida trae dos veces el mismo instrumento y fecha, queda el último', async () => {
    const id = await instrumento()
    expect(await guardar([precioDe(id, { valor: 10 }), precioDe(id, { valor: 20 })])).toEqual({ guardados: 1, salteados: 0 })
    expect((await preciosDe(id)).map((p) => p.valor)).toEqual(['20'])
  })

  // Entre que el proceso pide la lista y guarda, alguien puede cambiar el
  // instrumento. Un precio pedido con una clave vieja es de otro instrumento.
  it('se saltea el precio de un instrumento que se borró, y los demás se guardan', async () => {
    const borrado = await instrumento()
    const sigue = await instrumento()
    const precios = [precioDe(borrado, { clave: `TICK${contador - 1}` }), precioDe(sigue)]
    await base.admin.consultar('delete from instrumento where id = $1', [borrado])
    expect(await guardar(precios)).toEqual({ guardados: 1, salteados: 1 })
    expect(await preciosDe(sigue)).toHaveLength(1)
  })

  it('se saltea el precio pedido con un ticker que cambió mientras corría el proceso', async () => {
    const id = await instrumento()
    const tickerViejo = `TICK${contador}`
    await base.admin.consultar(`update instrumento set ticker = 'NUEVO' || $2 where id = $1`, [id, contador])
    expect(await guardar([precioDe(id, { clave: tickerViejo })])).toEqual({ guardados: 0, salteados: 1 })
    expect(await preciosDe(id)).toEqual([])
  })

  it('se saltea el precio de un FCI pedido con un código CAFCI que cambió', async () => {
    const [fila] = await base.admin.consultar<{ id: string }>(
      `select public.guardar_instrumento('FCI', 'FONDOX', 'Fondo Ejemplo', 'ARS', p_codigo_cafci => '1111') as id`,
    )
    await base.admin.consultar(`update instrumento_fci set codigo_cafci = '2222' where instrumento_id = $1`, [fila!.id])
    expect(await guardar([precioDe(fila!.id, { clave: '1111' })])).toEqual({ guardados: 0, salteados: 1 })
    expect(await guardar([precioDe(fila!.id, { clave: '2222' })])).toEqual({ guardados: 1, salteados: 0 })
  })

  it('un FCI sin código CAFCI no tiene clave, y su precio se saltea', async () => {
    const [fila] = await base.admin.consultar<{ id: string }>(
      `select public.guardar_instrumento('FCI', 'FONDOY', 'Fondo Ejemplo', 'ARS') as id`,
    )
    expect(await guardar([precioDe(fila!.id, { clave: 'FONDOY' })])).toEqual({ guardados: 0, salteados: 1 })
  })

  it('el valor tiene que ser mayor que cero y con hasta 8 decimales', async () => {
    const id = await instrumento()
    expect((await errorDe(guardar([precioDe(id, { valor: -1 })]))).constraint).toBe('precio_valor_positivo')
    expect((await errorDe(guardar([precioDe(id, { valor: '1.123456789' })]))).constraint).toBe('precio_valor_decimales')
  })

  it('cada cuántas unidades tiene que ser mayor que cero', async () => {
    const id = await instrumento()
    expect((await errorDe(guardar([precioDe(id, { cada: 0 })]))).constraint).toBe('precio_cada_positivo')
  })

  it('la fuente no puede quedar vacía', async () => {
    const id = await instrumento()
    expect((await errorDe(guardar([precioDe(id, { fuente: ' ' })]))).constraint).toBe('precio_fuente_no_vacia')
  })

  it('borrar el instrumento borra sus precios', async () => {
    const id = await instrumento()
    await guardar([precioDe(id)])
    await base.admin.consultar('delete from instrumento where id = $1', [id])
    expect(await preciosDe(id)).toEqual([])
  })
})

describe('precios que dejan de corresponder (T3)', () => {
  async function fondoConPrecio(codigo = '1234') {
    const ana = base.conSesion(ANA)
    contador += 1
    const ticker = `FONDO${contador}`
    const [fila] = await ana.consultar<{ id: string }>(
      `select public.guardar_instrumento('FCI', $1, 'Fondo Ejemplo', 'ARS', p_codigo_cafci => $2) as id`,
      [ticker, codigo],
    )
    await guardar([precioDe(fila!.id)])
    return { ana, id: fila!.id, ticker }
  }

  it('si se corrige el código CAFCI, los precios del código anterior se borran', async () => {
    const { ana, id, ticker } = await fondoConPrecio()
    await ana.consultar(`select public.guardar_instrumento('FCI', $1, 'Fondo Ejemplo', 'ARS', $2, p_codigo_cafci => '9999')`, [
      ticker,
      id,
    ])
    expect(await preciosDe(id)).toEqual([])
  })

  it('si se saca el código CAFCI, los precios se borran', async () => {
    const { ana, id, ticker } = await fondoConPrecio()
    await ana.consultar(`select public.guardar_instrumento('FCI', $1, 'Fondo Ejemplo', 'ARS', $2)`, [ticker, id])
    expect(await preciosDe(id)).toEqual([])
  })

  it('si cambia el ticker, los precios se borran', async () => {
    const { ana, id } = await fondoConPrecio()
    await ana.consultar(`update instrumento set ticker = 'OTRO' || $2 where id = $1`, [id, contador])
    expect(await preciosDe(id)).toEqual([])
  })

  it('si cambia la moneda, los precios se borran en vez de frenar el cambio', async () => {
    const { ana, id } = await fondoConPrecio()
    await ana.consultar(`update instrumento set moneda = 'USD' where id = $1`, [id])
    expect(await preciosDe(id)).toEqual([])
  })

  it('si se edita otro dato, como el nombre, los precios se quedan', async () => {
    const { ana, id, ticker } = await fondoConPrecio()
    await ana.consultar(`select public.guardar_instrumento('FCI', $1, 'Otro nombre', 'ARS', $2, p_codigo_cafci => '1234')`, [
      ticker,
      id,
    ])
    expect(await preciosDe(id)).toHaveLength(1)
  })
})

describe('acceso a los precios', () => {
  it('carga_precios no ve ningún dato personal ni ninguna tabla', async () => {
    for (const relacion of ['persona', 'cuenta', 'operacion', 'gasto', 'ingreso', 'posicion', 'instrumento', 'precio']) {
      const error = await errorDe(base.cargaPrecios.consultar(`select count(*) from public.${relacion}`))
      expect(error.code, relacion).toBe('42501')
    }
  })

  it('carga_precios no puede escribir en la tabla sin pasar por guardar_precios', async () => {
    const id = await instrumento()
    const error = await errorDe(
      base.cargaPrecios.consultar(
        `insert into precio (instrumento_id, fecha, valor, cada, moneda, fuente) values ($1, '2026-11-02', 1, 1, 'ARS', 'X')`,
        [id],
      ),
    )
    expect(error.code).toBe('42501')
  })

  it('un miembro lee los precios pero no los escribe', async () => {
    const id = await instrumento()
    await guardar([precioDe(id)])
    const ana = base.conSesion(ANA)
    const filas = await ana.consultar('select * from precio where instrumento_id = $1', [id])
    expect(filas).toHaveLength(1)
    const alInsertar = await errorDe(
      ana.consultar(
        `insert into precio (instrumento_id, fecha, valor, cada, moneda, fuente) values ($1, '2026-11-03', 1, 1, 'ARS', 'X')`,
        [id],
      ),
    )
    expect(alInsertar.code).toBe('42501')
    const alGuardar = await errorDe(ana.consultar(`select public.guardar_precios('[]'::jsonb)`))
    expect(alGuardar.code).toBe('42501')
  })

  it('el anónimo no ve los precios ni puede guardarlos', async () => {
    expect((await errorDe(base.anonimo.consultar('select count(*) from precio'))).code).toBe('42501')
    expect((await errorDe(base.anonimo.consultar(`select public.guardar_precios('[]'::jsonb)`))).code).toBe('42501')
  })
})

// T2 (precio de los FCI). El flujo de las 23:30 repite corridas y carga el
// histórico entero. Repetir no puede duplicar ni cambiar nada (C108, C109).
describe('corridas repetidas y carga del histórico', () => {
  const serie = (id: string, dias: number): Precio[] =>
    Array.from({ length: dias }, (_, i) => {
      const fecha = new Date(Date.UTC(2026, 9, 19 + i)).toISOString().slice(0, 10)
      return precioDe(id, { fecha, valor: (100 + i / 10).toFixed(4) })
    })

  it('cargar dos veces la misma serie de 40 días deja una fila por fecha y no toca nada (C108, C109)', async () => {
    const id = await instrumento()
    expect(await guardar(serie(id, 40))).toEqual({ guardados: 40, salteados: 0 })
    const antes = await base.admin.consultar(`select fecha, capturado_en from precio where instrumento_id = $1 order by fecha`, [id])
    expect(await guardar(serie(id, 40))).toEqual({ guardados: 0, salteados: 0 })
    const despues = await base.admin.consultar(`select fecha, capturado_en from precio where instrumento_id = $1 order by fecha`, [id])
    expect(despues).toEqual(antes)
    expect(despues).toHaveLength(40)
  })

  it('una carga que se cortó a mitad de camino se completa sin duplicar (C108)', async () => {
    const id = await instrumento()
    await guardar(serie(id, 15))
    expect(await guardar(serie(id, 40))).toEqual({ guardados: 25, salteados: 0 })
    expect(await preciosDe(id)).toHaveLength(40)
  })

  it('un valor en cero rechaza la corrida entera y no deja nada a medias (C111)', async () => {
    const id = await instrumento()
    const mala = serie(id, 10)
    mala[7] = { ...mala[7]!, valor: 0 }
    expect((await errorDe(guardar(mala))).constraint).toBe('precio_valor_positivo')
    expect(await preciosDe(id)).toEqual([])
  })
})

// T3 (precio de los FCI). Un valor que llega en otra moneda no se guarda, y no
// frena a los demás fondos de la corrida (C107, C112, regla 2).
describe('moneda que no coincide con la del instrumento', () => {
  it('el valor en otra moneda se saltea, el fondo queda sin precio y los demás se guardan (C107)', async () => {
    const enPesos = await instrumento('ARS')
    const enDolares = await instrumento('USD')
    const resultado = await guardar([
      precioDe(enPesos, { moneda: 'USD' }),
      precioDe(enDolares, { moneda: 'USD', valor: '1.2345' }),
    ])
    expect(resultado).toEqual({ guardados: 1, salteados: 1 })
    expect(await preciosDe(enPesos)).toEqual([])
    expect((await preciosDe(enDolares)).map((p) => p.valor)).toEqual(['1.2345'])
  })

  it('un fondo con valor anterior conserva el último y no recibe el de otra moneda (C107)', async () => {
    const id = await instrumento('USD')
    await guardar([precioDe(id, { moneda: 'USD', fecha: '2026-11-02', valor: '1.5' })])
    await guardar([precioDe(id, { moneda: 'ARS', fecha: '2026-11-03', valor: '1500' })])
    expect((await preciosDe(id)).map((p) => [p.fecha, p.valor])).toEqual([['2026-11-02', '1.5']])
  })
})

// T2 (precio de acciones, CEDEARs y ONs). Lo que el flujo que corre al abrir
// la app le pide a guardar_precios: la clave es el ticker exacto, cada sale de
// instrumentos_a_cotizar() y el precio del día se pisa cada vez que se pide.
describe('precios de acciones, CEDEARs y ONs', () => {
  async function delMercado(tipo: 'ACCION' | 'CEDEAR' | 'ON', ticker: string, moneda: 'ARS' | 'USD') {
    const [fila] = await base.admin.consultar<{ id: string }>(
      `insert into instrumento (tipo, ticker, nombre, moneda, vencimiento) values ($1, $2, 'Ejemplo', $3, $4) returning id`,
      [tipo, ticker, moneda, tipo === 'ON' ? '2030-06-30' : null],
    )
    const id = fila!.id
    const [aCotizar] = (
      await base.cargaPrecios.consultar<{ id: string; clave: string; precio_cada: number }>(
        'select id, clave, precio_cada from public.instrumentos_a_cotizar()',
      )
    ).filter((f) => f.id === id)
    return { id, clave: aCotizar!.clave, cada: aCotizar!.precio_cada }
  }

  const delFlujo = (i: { id: string; clave: string; cada: number }, cambios: Partial<Precio> = {}): Precio => ({
    instrumento_id: i.id,
    fecha: '2026-12-10',
    valor: '245.5',
    cada: i.cada,
    moneda: 'USD',
    fuente: 'PPI',
    clave: i.clave,
    ...cambios,
  })

  it('un CEDEAR en dólares se guarda con su ticker exacto como clave (C151)', async () => {
    const cedear = await delMercado('CEDEAR', 'EJCD', 'USD')
    expect(cedear.clave).toBe('EJCD')
    expect(await guardar([delFlujo(cedear)])).toEqual({ guardados: 1, salteados: 0 })
    expect(await preciosDe(cedear.id)).toEqual([{ fecha: '2026-12-10', valor: '245.5', cada: 1, fuente: 'PPI' }])
  })

  it('el precio en otra moneda se saltea y los demás de la corrida se guardan (C151)', async () => {
    const enDolares = await delMercado('CEDEAR', 'EJDD', 'USD')
    const enPesos = await delMercado('ACCION', 'EJAP', 'ARS')
    expect(await guardar([delFlujo(enDolares, { moneda: 'ARS' }), delFlujo(enPesos, { moneda: 'ARS', valor: '1520' })])).toEqual({
      guardados: 1,
      salteados: 1,
    })
    expect(await preciosDe(enDolares.id)).toEqual([])
    expect(await preciosDe(enPesos.id)).toHaveLength(1)
  })

  it('un precio pedido con el ticker de la otra especie se saltea (C151)', async () => {
    const cedear = await delMercado('CEDEAR', 'EJED', 'USD')
    expect(await guardar([delFlujo(cedear, { clave: 'EJE' })])).toEqual({ guardados: 0, salteados: 1 })
  })

  it('pedir varias veces en el día deja una fila con el último precio, y el día anterior no cambia (C154)', async () => {
    const accion = await delMercado('ACCION', 'EJFP', 'ARS')
    await guardar([delFlujo(accion, { fecha: '2026-12-09', valor: '1500', moneda: 'ARS' })])
    await guardar([delFlujo(accion, { valor: '1510', moneda: 'ARS' })])
    await guardar([delFlujo(accion, { valor: '1525.25', moneda: 'ARS' })])
    expect(await preciosDe(accion.id)).toEqual([
      { fecha: '2026-12-09', valor: '1500', cada: 1, fuente: 'PPI' },
      { fecha: '2026-12-10', valor: '1525.25', cada: 1, fuente: 'PPI' },
    ])
  })

  it('una ON se guarda cada 100 de valor nominal, como la trae la lista a cotizar (C152)', async () => {
    // Su valor en la posición (cantidad × precio ÷ 100) lo prueba C36 en posicion-valor.test.ts.
    const on = await delMercado('ON', 'EJGOD', 'USD')
    expect(on.cada).toBe(100)
    await guardar([delFlujo(on, { valor: '102.5' })])
    expect(await preciosDe(on.id)).toEqual([{ fecha: '2026-12-10', valor: '102.5', cada: 100, fuente: 'PPI' }])
  })
})
