import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { crearBase, type BaseDePrueba } from './crear-base.ts'

let base: BaseDePrueba

beforeAll(async () => {
  base = await crearBase({ semillas: true })
})

afterAll(async () => {
  await base.cerrar()
})

describe('semillas de ejemplo (C28)', () => {
  it('cargan sobre las migraciones y dejan datos en cada tabla', async () => {
    for (const tabla of ['persona', 'cuenta', 'instrumento', 'operacion', 'gasto', 'ingreso', 'pesaje_integrante', 'pesaje']) {
      const [fila] = await base.admin.consultar<{ n: string }>(`select count(*) as n from public.${tabla}`)
      expect(Number(fila?.n), tabla).toBeGreaterThan(0)
    }
  })

  it('dejan posiciones con precio, sin precio, con precio viejo y un FCI cada mil (valor-actual T6)', async () => {
    const filas = await base.admin.consultar<{ valor: string | null }>('select valor::text from posicion')
    expect(filas.some((f) => f.valor !== null)).toBe(true)
    expect(filas.some((f) => f.valor === null)).toBe(true)
    const viejos = await base.admin.consultar('select 1 from posicion where fecha_valor < current_date - 7')
    expect(viejos.length).toBeGreaterThan(0)
    const fciCadaMil = await base.admin.consultar(
      `select 1 from precio pr join instrumento_fci f on f.instrumento_id = pr.instrumento_id where pr.cada = 1000`,
    )
    expect(fciCadaMil.length).toBeGreaterThan(0)
  })

  it('dejan un FCI con varios días de valores y un fin de semana sin valor, para ver su gráfico y su rinde (precio-fci T9)', async () => {
    const dias = await base.admin.consultar<{ fecha: string; valor: string; invertido: string }>(
      `select to_char(e.fecha, 'YYYY-MM-DD') as fecha, e.valor::text, e.invertido::text
       from cuenta c join instrumento i on i.ticker = 'FCIEJ'
       cross join lateral public.evolucion_de_la_posicion(c.id, i.id) e
       where c.entidad = 'Broker Ejemplo' order by e.fecha`,
    )
    expect(dias.length).toBeGreaterThanOrEqual(10)
    expect(dias.every((d) => Number(d.valor) > 0)).toBe(true)
    // Un sábado o un domingo no tiene valor: el gráfico no los dibuja como cero.
    const hayFinDeSemana = dias.some((d) => [0, 6].includes(new Date(`${d.fecha}T00:00:00Z`).getUTCDay()))
    expect(hayFinDeSemana).toBe(false)
    const [rinde] = await base.admin.consultar<{ rinde_total: string | null }>(
      `select rinde_total::text from public.rinde_del_fondo((select id from instrumento where ticker = 'FCIEJ'))`,
    )
    expect(Number(rinde?.rinde_total)).toBeGreaterThan(0)
    // El último valor es siempre 13.250,75, sea cual sea el día de la semana en que se levanten las semillas.
    const [ultimo] = await base.admin.consultar<{ valor: string }>(
      `select valor::text from precio where instrumento_id = (select id from instrumento where ticker = 'FCIEJ') order by fecha desc limit 1`,
    )
    expect(Number(ultimo?.valor)).toBe(13250.75)
  })

  it('dejan un instrumento en dos cuentas y uno con ventas, para ver el detalle de Inversiones (menú e Inversiones T10)', async () => {
    const enDosCuentas = await base.admin.consultar<{ ticker: string }>(
      `select i.ticker from posicion p join instrumento i on i.id = p.instrumento_id
       group by i.ticker having count(*) > 1`,
    )
    expect(enDosCuentas.length).toBeGreaterThan(0)
    const [sumada] = await base.admin.consultar<{ cantidad: string }>(
      `select x.cantidad::text from public.inversiones() x join instrumento i on i.id = x.instrumento_id where i.ticker = $1`,
      [enDosCuentas[0]!.ticker],
    )
    const [porCuenta] = await base.admin.consultar<{ cantidad: string }>(
      `select sum(p.cantidad)::text as cantidad from posicion p join instrumento i on i.id = p.instrumento_id where i.ticker = $1`,
      [enDosCuentas[0]!.ticker],
    )
    expect(Number(sumada?.cantidad)).toBe(Number(porCuenta?.cantidad))
    const ventas = await base.admin.consultar(`select 1 from operacion_vigente where tipo = 'VENTA'`)
    expect(ventas.length).toBeGreaterThan(0)
  })

  it('dejan quienes se pesan con cada objetivo, uno desactivado y una semana en la que falta alguien (pesaje T4)', async () => {
    const objetivos = await base.admin.consultar<{ objetivo: string }>('select distinct objetivo from pesaje_integrante order by 1')
    expect(objetivos.map((f) => f.objetivo)).toEqual(['bajar', 'ninguno', 'subir'])
    const desactivados = await base.admin.consultar('select 1 from pesaje_integrante where not activo')
    expect(desactivados.length).toBeGreaterThan(0)
    const porSemana = await base.admin.consultar<{ n: string }>(
      `select count(*) as n from pesaje p join pesaje_integrante i on i.id = p.pesaje_integrante_id
       where i.activo group by p.fecha`,
    )
    expect(porSemana.length).toBeGreaterThanOrEqual(6)
    expect(new Set(porSemana.map((f) => f.n)).size).toBeGreaterThan(1)
  })

  it('usan solo emails de example.com (regla 3)', async () => {
    const filas = await base.admin.consultar<{ email: string }>('select email from persona where email is not null')
    expect(filas.length).toBeGreaterThan(0)
    for (const { email } of filas) {
      expect(email).toMatch(/@example\.com$/)
    }
  })

  it('dejan el mes actual con ingresos y gastos en las dos monedas', async () => {
    const [miembro] = await base.admin.consultar<{ email: string }>(
      'select email from persona where email is not null limit 1',
    )
    const filas = await base
      .conSesion(miembro!.email)
      .consultar<{ moneda: string; ingresos: string; gastos: string }>('select * from resumen_mes(current_date)')
    for (const fila of filas) {
      expect(Number(fila.ingresos), fila.moneda).toBeGreaterThan(0)
      expect(Number(fila.gastos), fila.moneda).toBeGreaterThan(0)
    }
  })

  it('dejan posiciones en las dos monedas y alguien sin inversiones', async () => {
    const monedas = await base.admin.consultar<{ moneda: string }>('select distinct moneda from posicion order by 1')
    expect(monedas.map((m) => m.moneda)).toEqual(['ARS', 'USD'])
    const sinInversiones = await base.admin.consultar(
      'select 1 from persona p where not exists (select 1 from posicion x where x.persona_id = p.id)',
    )
    expect(sinInversiones.length).toBeGreaterThan(0)
  })
})
