import { screen, waitFor, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { abrirApp, cargarEjemplo, TIPOS_DE_INSTRUMENTO } from '../../tests/interfaz/abrir-app.tsx'
import { crearRepositorioFalso } from '../../tests/interfaz/repositorio-falso.ts'
import type { Fila, FilaDeInversion, FilaResumenMes, TotalDeInversiones } from '../datos/repositorio.ts'
import { hoy, mesActual, mesAnterior } from '../dominio/fechas.ts'
import { formatearMes } from '../dominio/formato.ts'
import type { Moneda } from '../dominio/moneda.ts'

const delMes = (moneda: Moneda, ingresos: number, gastos: number, comunitarios = 0): FilaResumenMes => ({
  moneda,
  ingresos,
  gastos_asignados: gastos - comunitarios,
  gastos_comunitarios: comunitarios,
  gastos,
  queda: ingresos - gastos,
})
const SIN_MOVIMIENTOS = [delMes('ARS', 0, 0), delMes('USD', 0, 0)]

const deFabrica = { creado_en: '2026-10-26T12:00:00Z', creado_por: null, modificado_en: null, modificado_por: null }

const instrumento = (id: string, tipo: string, ticker: string, nombre: string, moneda: Moneda): Fila<'instrumento'> => ({
  id,
  tipo,
  ticker,
  nombre,
  moneda,
  mercado: 'Argentina',
  vencimiento: null,
  ...deFabrica,
})

const INSTRUMENTOS = [
  instrumento('aapl', 'CEDEAR', 'AAPL', 'Apple', 'ARS'),
  instrumento('ahorro', 'FCI', 'AHORRO', 'Fondo Ahorro Plus', 'ARS'),
  instrumento('bma', 'ACCION', 'BMA', 'Banco Macro', 'ARS'),
  instrumento('ggal', 'ACCION', 'GGAL', 'Grupo Galicia', 'ARS'),
  instrumento('ypf', 'ACCION', 'YPFD', 'YPF', 'ARS'),
  instrumento('onx', 'ON', 'ONX1D', 'ON Ejemplo', 'USD'),
  instrumento('spy', 'ETF', 'SPY', 'SPDR S&P 500', 'USD'),
]

/** Un instrumento en cartera, sumado entre cuentas, como lo devuelve la base. Sin valor no hay precio ni rendimiento. */
function activo(instrumento_id: string, moneda: Moneda, costo: number, valor: number | null, fecha = hoy()): FilaDeInversion {
  return {
    instrumento_id,
    tipo: INSTRUMENTOS.find((i) => i.id === instrumento_id)!.tipo,
    moneda,
    cantidad: 1,
    costo,
    precio_promedio: costo,
    precio_actual: valor,
    fecha_valor: valor === null ? null : fecha,
    valor,
    rendimiento: valor === null ? null : valor - costo,
    rendimiento_pct: valor === null ? null : (valor - costo) / costo,
    sin_codigo_cafci: false,
  }
}

/** El total de una moneda, como lo devuelve la base: con algo sin precio, sin rendimiento (C41, C42). */
function total(moneda: Moneda, costo: number, valor: number | null, instrumentosSinPrecio = 0): TotalDeInversiones {
  const completo = valor !== null && instrumentosSinPrecio === 0
  return {
    moneda,
    costo,
    valor,
    instrumentos_sin_precio: instrumentosSinPrecio,
    rendimiento: completo ? valor - costo : null,
    rendimiento_pct: completo ? (valor - costo) / costo : null,
  }
}

// Tres instrumentos en pesos y dos en dólares, todos con precio de hoy.
// Vienen por ticker, como los devuelve la base, y no por valor.
const CARTERA = [
  activo('aapl', 'ARS', 832300, 812300),
  activo('ahorro', 'ARS', 3250000, 3518518.35),
  activo('ggal', 'ARS', 1000000, 1240000),
  activo('onx', 'USD', 1000, 1025),
  activo('spy', 'USD', 12000, 12400),
]
const TOTALES = [total('ARS', 5082300, 5570818.35), total('USD', 13000, 13425)]

/** Lo que trae Inversiones sin filtro (clave "|"), y los instrumentos para el ticker y el nombre. */
const conCartera = (cartera: FilaDeInversion[], totales: TotalDeInversiones[]) => ({
  instrumento: INSTRUMENTOS,
  inversiones: { '|': cartera },
  totales: { '|': totales },
})

const INVERSIONES = conCartera(CARTERA, TOTALES)

const bloque = (nombre: string) => screen.findByRole('region', { name: nombre })

/** La tarjeta de una moneda en el bloque Inversiones. */
const tarjetaDeInversiones = async (moneda: string) => within(await bloque('Inversiones')).findByRole('group', { name: moneda })

/** Los tickers de una tarjeta, en el orden en que se ven. */
const tickers = (tarjeta: HTMLElement) =>
  within(tarjeta)
    .getAllByRole('listitem')
    .map((renglon) => renglon.querySelector('.cartera-ticker')?.textContent)

/** El renglón de un instrumento, con espacios comunes. */
function renglon(tarjeta: HTMLElement, ticker: string): string {
  const item = within(tarjeta)
    .getAllByRole('listitem')
    .find((r) => r.querySelector('.cartera-ticker')?.textContent === ticker)
  return item?.textContent?.replace(/\s/g, ' ') ?? ''
}

/** El monto que va con una etiqueta dentro de una tarjeta, con espacios comunes. */
function monto(tarjeta: HTMLElement, etiqueta: string): string {
  const valor = within(tarjeta).getByText(etiqueta).nextElementSibling
  return valor?.textContent?.replace(/\s/g, ' ') ?? ''
}

describe('resumen', () => {
  it('muestra ingresos, gastos y lo que queda del mes, en pesos y en dólares por separado (C21)', async () => {
    const repositorio = crearRepositorioFalso({
      resumenMes: [delMes('ARS', 1500000, 162000.5), delMes('USD', 3000, 120)],
      ...INVERSIONES,
    })
    abrirApp('/', repositorio)

    const mes = await bloque('El mes')
    const pesos = await within(mes).findByRole('group', { name: 'Pesos' })
    expect(monto(pesos, 'Ingresos')).toBe('$ 1.500.000,00')
    expect(monto(pesos, 'Gastos')).toBe('$ 162.000,50')
    expect(monto(pesos, 'Queda para invertir')).toBe('$ 1.337.999,50')
    const dolares = within(mes).getByRole('group', { name: 'Dólares' })
    expect(monto(dolares, 'Ingresos')).toBe('US$ 3.000,00')
    expect(monto(dolares, 'Gastos')).toBe('US$ 120,00')
    expect(monto(dolares, 'Queda para invertir')).toBe('US$ 2.880,00')
    expect(screen.queryByText('Sin movimientos este mes')).not.toBeInTheDocument()
  })

  it('no hay ningún monto sin su moneda en la pantalla (C24)', async () => {
    const repositorio = crearRepositorioFalso({
      resumenMes: [delMes('ARS', 1000, 2500.75), delMes('USD', 3000, 120)],
      ...INVERSIONES,
    })
    abrirApp('/', repositorio)

    await within(await bloque('El mes')).findByRole('group', { name: 'Pesos' })
    await tarjetaDeInversiones('Dólares')
    const texto = document.body.textContent?.replace(/\s/g, ' ') ?? ''
    expect(texto).toContain('-$ 1.500,75')
    // Los porcentajes del rendimiento no son montos: se sacan junto con los montos.
    const sinLosMontos = texto.replace(/-?(US)?\$ [\d.]+,\d{2}/g, '').replace(/[+\-−]?[\d.]+(,\d+)?%/g, '')
    expect(sinLosMontos).not.toMatch(/\d,\d/)
  })

  it('arranca en el mes actual y cambia al elegir otro (C22)', async () => {
    const actual = mesActual()
    const anterior = mesAnterior(actual)
    const repositorio = crearRepositorioFalso(INVERSIONES)
    const resumenMes = vi
      .spyOn(repositorio, 'resumenMes')
      .mockImplementation(async (mes) =>
        mes === anterior ? [delMes('ARS', 900, 100), delMes('USD', 0, 0)] : [delMes('ARS', 500, 200), delMes('USD', 0, 0)],
      )
    const { usuario } = abrirApp('/', repositorio)

    const mes = await bloque('El mes')
    expect(within(mes).getByText(new RegExp(`^${formatearMes(actual)}$`, 'i'))).toBeInTheDocument()
    const pesos = await within(mes).findByRole('group', { name: 'Pesos' })
    expect(monto(pesos, 'Queda para invertir')).toBe('$ 300,00')
    expect(resumenMes).toHaveBeenCalledWith(actual)

    await usuario.click(within(mes).getByRole('button', { name: 'Mes anterior' }))
    expect(await within(mes).findByText(new RegExp(`^${formatearMes(anterior)}$`, 'i'))).toBeInTheDocument()
    expect(await within(mes).findByText('$ 800,00')).toBeInTheDocument()
    expect(resumenMes).toHaveBeenLastCalledWith(anterior)
  })

  it('un mes sin movimientos dice "Sin movimientos este mes" y muestra ceros en cada moneda', async () => {
    const repositorio = crearRepositorioFalso({ resumenMes: SIN_MOVIMIENTOS, ...INVERSIONES })
    abrirApp('/', repositorio)

    const mes = await bloque('El mes')
    expect(await within(mes).findByText('Sin movimientos este mes')).toBeInTheDocument()
    const pesos = within(mes).getByRole('group', { name: 'Pesos' })
    const dolares = within(mes).getByRole('group', { name: 'Dólares' })
    for (const etiqueta of ['Ingresos', 'Gastos', 'Queda para invertir']) {
      expect(monto(pesos, etiqueta)).toBe('$ 0,00')
      expect(monto(dolares, etiqueta)).toBe('US$ 0,00')
    }
  })

  describe('lo que hay en cartera (cambio cartera-en-el-resumen)', () => {
    it('C193. una tarjeta por moneda con cada instrumento, su valor y su rendimiento, sin tarjetas por persona ni del grupo', async () => {
      const repositorio = crearRepositorioFalso({ resumenMes: SIN_MOVIMIENTOS, ...INVERSIONES })
      await cargarEjemplo(repositorio)
      const inversiones = vi.spyOn(repositorio, 'inversiones')
      const totales = vi.spyOn(repositorio, 'totalesDeInversiones')
      abrirApp('/', repositorio)

      const pesos = await tarjetaDeInversiones('Pesos')
      const dolares = await tarjetaDeInversiones('Dólares')
      expect(tickers(pesos)).toHaveLength(3)
      expect(tickers(dolares)).toHaveLength(2)
      const ggal = renglon(pesos, 'GGAL')
      expect(ggal).toContain('Grupo Galicia')
      expect(ggal).toContain('$ 1.240.000,00')
      expect(ggal).toContain('+$ 240.000,00 (+24%)')
      const spy = renglon(dolares, 'SPY')
      expect(spy).toContain('SPDR S&P 500')
      expect(spy).toContain('US$ 12.400,00')
      expect(spy).toContain('+US$ 400,00 (+3,3%)')

      const bloqueDeInversiones = await bloque('Inversiones')
      expect(within(bloqueDeInversiones).queryByRole('group', { name: 'Todo el grupo' })).not.toBeInTheDocument()
      expect(bloqueDeInversiones).not.toHaveTextContent(/\bAna\b|\bBeto\b/)
      // Lo mismo que Inversiones sin filtro: sin persona ni cuenta.
      expect(inversiones).toHaveBeenCalled()
      expect(totales).toHaveBeenCalled()
      for (const [filtro] of [...inversiones.mock.calls, ...totales.mock.calls]) {
        expect(filtro.persona ?? '').toBe('')
        expect(filtro.cuenta ?? '').toBe('')
      }
    })

    it('C193. una moneda sin instrumentos en cartera no tiene tarjeta', async () => {
      const soloPesos = CARTERA.filter((fila) => fila.moneda === 'ARS')
      abrirApp('/', crearRepositorioFalso({ resumenMes: SIN_MOVIMIENTOS, ...conCartera(soloPesos, [TOTALES[0]!]) }))

      await tarjetaDeInversiones('Pesos')
      expect(within(await bloque('Inversiones')).queryByRole('group', { name: 'Dólares' })).not.toBeInTheDocument()
    })

    it('C194. van de mayor a menor valor; con el mismo valor, por ticker, y los que no tienen precio al final', async () => {
      // A propósito, ni por valor ni por ticker: YPFD antes que GGAL (mismo
      // valor) y BMA antes que AHORRO (los dos sin precio).
      const cartera = [
        activo('ypf', 'ARS', 1000, 9000),
        activo('bma', 'ARS', 1000, null),
        activo('aapl', 'ARS', 1000, 500),
        activo('ahorro', 'ARS', 1000, null),
        activo('ggal', 'ARS', 1000, 9000),
        activo('onx', 'USD', 100, null),
        activo('spy', 'USD', 100, 120),
      ]
      const totales = [total('ARS', 5000, 18500, 2), total('USD', 200, 120, 1)]
      abrirApp('/', crearRepositorioFalso({ resumenMes: SIN_MOVIMIENTOS, ...conCartera(cartera, totales) }))

      expect(tickers(await tarjetaDeInversiones('Pesos'))).toEqual(['GGAL', 'YPFD', 'AAPL', 'AHORRO', 'BMA'])
      expect(tickers(await tarjetaDeInversiones('Dólares'))).toEqual(['SPY', 'ONX1D'])
    })

    it('C195. cada tarjeta cierra con el total de su moneda: el valor actual y el rendimiento', async () => {
      abrirApp('/', crearRepositorioFalso({ resumenMes: SIN_MOVIMIENTOS, ...INVERSIONES }))

      expect(monto(await tarjetaDeInversiones('Pesos'), 'Total')).toBe('$ 5.570.818,35+$ 488.518,35 (+9,6%)')
      expect(monto(await tarjetaDeInversiones('Dólares'), 'Total')).toBe('US$ 13.425,00+US$ 425,00 (+3,3%)')
    })

    it('C195. con un instrumento sin precio, el total es parcial, dice cuántos faltan y no muestra rendimiento (C41, C42)', async () => {
      const cartera = [activo('ahorro', 'ARS', 3250000, null), activo('ggal', 'ARS', 1000000, 1240000)]
      abrirApp('/', crearRepositorioFalso({ resumenMes: SIN_MOVIMIENTOS, ...conCartera(cartera, [total('ARS', 4250000, 1240000, 1)]) }))

      expect(monto(await tarjetaDeInversiones('Pesos'), 'Total')).toBe('$ 1.240.000,00Parcial: 1 instrumento sin precio')
    })

    it('regla 2. la tarjeta de pesos no tiene dólares, y en la de dólares todo monto lleva US$', async () => {
      abrirApp('/', crearRepositorioFalso({ resumenMes: SIN_MOVIMIENTOS, ...INVERSIONES }))

      const pesos = (await tarjetaDeInversiones('Pesos')).textContent ?? ''
      expect(pesos).not.toContain('US$')
      const dolares = (await tarjetaDeInversiones('Dólares')).textContent?.replace(/\s/g, ' ') ?? ''
      const montos = dolares.match(/(US)?\$ [\d.]+,\d{2}/g) ?? []
      // Dos instrumentos y el total, cada uno con valor y rendimiento.
      expect(montos).toHaveLength(6)
      expect(montos.every((m) => m.startsWith('US$'))).toBe(true)
    })

    it('C197. un valor de más de 7 días dice su fecha y que está desactualizado; uno reciente no muestra fecha', async () => {
      // Relativas a hoy, así el test no vence. Hace 7 días todavía no es desactualizado (C38).
      const haceDias = (dias: number) => {
        const fecha = new Date()
        fecha.setDate(fecha.getDate() - dias)
        return hoy(fecha)
      }
      const viejo = haceDias(30)
      const cartera = [
        activo('aapl', 'ARS', 1000, 1100, haceDias(7)),
        activo('ahorro', 'ARS', 1000, 1200, viejo),
        activo('ggal', 'ARS', 1000, 1300),
      ]
      abrirApp('/', crearRepositorioFalso({ resumenMes: SIN_MOVIMIENTOS, ...conCartera(cartera, [total('ARS', 3000, 3600)]) }))

      const pesos = await tarjetaDeInversiones('Pesos')
      const fondo = renglon(pesos, 'AHORRO')
      expect(fondo).toContain(`Valor al ${viejo.slice(8, 10)}/${viejo.slice(5, 7)}`)
      expect(fondo).toContain('desactualizado')
      for (const ticker of ['GGAL', 'AAPL']) {
        expect(renglon(pesos, ticker)).not.toContain('Valor al')
      }
    })

    it('C198. "Ver de quién es cada uno" abre Inversiones sin filtro de persona ni de cuenta', async () => {
      const repositorio = crearRepositorioFalso({ resumenMes: SIN_MOVIMIENTOS, ...INVERSIONES, tipo_instrumento: TIPOS_DE_INSTRUMENTO })
      await cargarEjemplo(repositorio)
      const { usuario } = abrirApp('/', repositorio)

      const enlace = await within(await bloque('Inversiones')).findByRole('link', { name: 'Ver de quién es cada uno' })
      expect(enlace).toHaveAttribute('href', '/inversiones')
      await usuario.click(enlace)

      expect(await screen.findByRole('heading', { name: 'Inversiones', level: 1 })).toBeInTheDocument()
      expect(await screen.findByLabelText('Persona')).toHaveValue('')
      expect(screen.getByLabelText('Cuenta')).toHaveValue('')
    })

    it('C193. cada instrumento y cada total muestran lo mismo que Inversiones sin filtro', async () => {
      const cartera = [...CARTERA, activo('bma', 'ARS', 5000, null)]
      const totales = [total('ARS', 5087300, 5570818.35, 1), TOTALES[1]!]
      const repositorio = crearRepositorioFalso({
        resumenMes: SIN_MOVIMIENTOS,
        ...conCartera(cartera, totales),
        tipo_instrumento: TIPOS_DE_INSTRUMENTO,
      })
      const { usuario } = abrirApp('/', repositorio)
      const espacios = (texto: string | null | undefined) => (texto ?? '').replace(/\s/g, ' ')

      // En el resumen: las cifras de cada renglón y el total de cada moneda.
      const enElResumen = new Map<string, string>()
      for (const moneda of ['Pesos', 'Dólares']) {
        const tarjeta = await tarjetaDeInversiones(moneda)
        for (const item of within(tarjeta).getAllByRole('listitem')) {
          enElResumen.set(espacios(item.querySelector('.cartera-ticker')?.textContent), espacios(item.querySelector('.cartera-cifras')?.textContent))
        }
        enElResumen.set(`Total ${moneda}`, monto(tarjeta, 'Total'))
      }
      expect(enElResumen.size).toBe(cartera.length + 2)

      await usuario.click(within(await bloque('Inversiones')).getByRole('link', { name: 'Ver de quién es cada uno' }))

      // En Inversiones: el valor actual y el rendimiento de cada fila, y los de la tabla de totales.
      const celda = (contenedor: Element, etiqueta: string) => espacios(contenedor.querySelector(`[data-etiqueta="${etiqueta}"]`)?.textContent)
      const cifras = (contenedor: Element) => celda(contenedor, 'Valor actual') + celda(contenedor, 'Rendimiento')
      await screen.findByText('GGAL', { selector: '.inversion-ticker' })
      for (const [clave, enResumen] of enElResumen) {
        if (clave.startsWith('Total ')) continue
        const fila = screen.getByText(clave, { selector: '.inversion-ticker' }).closest('[role="row"]')!
        expect(enResumen, clave).toBe(cifras(fila))
      }
      const tablaDeTotales = screen.getByRole('table', { name: 'Totales' })
      for (const fila of within(tablaDeTotales).getAllByRole('row').slice(1)) {
        const moneda = within(fila).getAllByRole('cell')[0]!.textContent
        expect(enElResumen.get(`Total ${moneda}`), moneda ?? '').toBe(cifras(fila))
      }
    })

    it('C199. sin inversiones lo dice y ofrece cargar una operación, sin tarjetas en $ 0', async () => {
      abrirApp('/', crearRepositorioFalso({ resumenMes: SIN_MOVIMIENTOS, ...conCartera([], []) }))

      const bloqueDeInversiones = await bloque('Inversiones')
      expect(await within(bloqueDeInversiones).findByText(/Todavía no hay inversiones\./)).toBeInTheDocument()
      expect(within(bloqueDeInversiones).getByRole('link', { name: 'Nueva operación' })).toHaveAttribute('href', '/operaciones/nueva')
      expect(within(bloqueDeInversiones).queryByRole('group')).not.toBeInTheDocument()
      expect(within(bloqueDeInversiones).queryByRole('link', { name: 'Ver de quién es cada uno' })).not.toBeInTheDocument()
      expect(bloqueDeInversiones.textContent).not.toMatch(/\$\s0,00/)
    })

    it('C196. un instrumento sin ningún valor dice "Sin precio", nunca $ 0, y no tiene rendimiento', async () => {
      const cartera = [activo('ahorro', 'ARS', 3250000, null), activo('ggal', 'ARS', 1000000, 1240000)]
      abrirApp('/', crearRepositorioFalso({ resumenMes: SIN_MOVIMIENTOS, ...conCartera(cartera, [total('ARS', 4250000, 1240000, 1)]) }))

      const fondo = renglon(await tarjetaDeInversiones('Pesos'), 'AHORRO')
      expect(fondo).toContain('Sin precio')
      expect(fondo).not.toContain('$ 0,00')
      expect(fondo).not.toContain('%')
    })
  })

  it('después de editar un gasto, el resumen lo refleja (C19)', async () => {
    const repositorio = crearRepositorioFalso(INVERSIONES)
    const comida = await repositorio.crear('tipo_gasto', { nombre: 'Comida' })
    await repositorio.crear('gasto', { tipo_gasto_id: comida.id, fecha: hoy(), monto: '100', moneda: 'ARS' })
    // La base suma (T12). Acá alcanza con sumar los gastos en pesos del mes.
    vi.spyOn(repositorio, 'resumenMes').mockImplementation(async (mes) => {
      const gastos = await repositorio.listarDelMes('gasto', mes)
      return [delMes('ARS', 0, gastos.reduce((total, gasto) => total + gasto.monto, 0)), delMes('USD', 0, 0)]
    })
    const { usuario } = abrirApp('/', repositorio)
    const menu = () => within(screen.getByRole('navigation', { name: 'Secciones' }))
    const gastosEnPesos = async () => monto(await within(await bloque('El mes')).findByRole('group', { name: 'Pesos' }), 'Gastos')

    expect(await gastosEnPesos()).toBe('$ 100,00')

    await usuario.click(menu().getByRole('link', { name: 'Gastos' }))
    await usuario.click(await screen.findByRole('link', { name: /^Comida/ }))
    const campo = await screen.findByLabelText('Monto')
    await usuario.clear(campo)
    await usuario.type(campo, '250')
    await usuario.click(screen.getByRole('button', { name: 'Guardar' }))
    await screen.findByRole('link', { name: /^Comida/ })

    await usuario.click(menu().getByRole('link', { name: 'Resumen' }))
    expect(await within(await bloque('El mes')).findByText('$ 250,00')).toBeInTheDocument()
  })
})

describe('el mes de una persona (C25)', () => {
  it('al elegir una persona se ven sus ingresos, sus gastos y los comunitarios del grupo', async () => {
    const repositorio = crearRepositorioFalso(INVERSIONES)
    const { ana } = await cargarEjemplo(repositorio)
    const resumenMes = vi
      .spyOn(repositorio, 'resumenMes')
      .mockImplementation(async (_mes, persona) =>
        persona === ana.id
          ? [delMes('ARS', 1000, 400, 300), delMes('USD', 50, 10, 10)]
          : [delMes('ARS', 3000, 600, 300), delMes('USD', 50, 10, 10)],
      )
    const { usuario } = abrirApp('/', repositorio)

    const mes = await bloque('El mes')
    const personas = await within(mes).findByRole('group', { name: 'Ver el mes de' })
    expect(await within(personas).findByRole('button', { name: 'Todo el grupo' })).toHaveAttribute('aria-pressed', 'true')
    expect(monto(await within(mes).findByRole('group', { name: 'Pesos' }), 'Gastos')).toBe('$ 600,00')

    await usuario.click(within(personas).getByRole('button', { name: 'Ana' }))
    expect(within(personas).getByRole('button', { name: 'Ana' })).toHaveAttribute('aria-pressed', 'true')
    // Uno por moneda.
    expect(await within(mes).findAllByText('Gastos propios')).toHaveLength(2)
    const pesos = within(mes).getByRole('group', { name: 'Pesos' })
    expect(monto(pesos, 'Ingresos')).toBe('$ 1.000,00')
    expect(monto(pesos, 'Gastos propios')).toBe('$ 100,00')
    expect(monto(pesos, 'Gastos comunitarios')).toBe('$ 300,00')
    expect(monto(pesos, 'Queda para invertir')).toBe('$ 600,00')
    expect(resumenMes).toHaveBeenLastCalledWith(mesActual(), ana.id)

    // Cambiar de mes no suelta a la persona elegida.
    await usuario.click(within(mes).getByRole('button', { name: 'Mes anterior' }))
    await waitFor(() => expect(resumenMes).toHaveBeenLastCalledWith(mesAnterior(mesActual()), ana.id))
    expect(within(personas).getByRole('button', { name: 'Ana' })).toHaveAttribute('aria-pressed', 'true')

    await usuario.click(within(personas).getByRole('button', { name: 'Todo el grupo' }))
    await waitFor(() => expect(resumenMes).toHaveBeenLastCalledWith(mesAnterior(mesActual())))
  })
})

describe('últimos movimientos (C26)', () => {
  const movimiento = (
    clase: 'gasto' | 'ingreso',
    fecha: string,
    monto: number,
    categoria: string,
    persona: string,
    creadoEn = `${fecha}T12:00:00Z`,
  ): Fila<'ultimos_movimientos'> => ({
    id: crypto.randomUUID(),
    clase,
    fecha,
    monto,
    moneda: 'ARS',
    categoria,
    persona,
    descripcion: '',
    creado_en: creadoEn,
  })

  it('lo último que se cargó va primero, aunque sea de otro mes', async () => {
    const ultimos = [
      movimiento('gasto', '2026-10-03', 45000, 'Combustible', 'Ana', '2026-10-03T12:00:00Z'),
      movimiento('gasto', '2026-07-15', 1200, 'Luz de julio', '', '2026-10-04T09:00:00Z'),
    ]
    const repositorio = crearRepositorioFalso({ resumenMes: SIN_MOVIMIENTOS, ...INVERSIONES, ultimos_movimientos: ultimos })
    abrirApp('/', repositorio)

    const seccion = await bloque('Últimos movimientos')
    const tarjetas = await within(seccion).findAllByRole('link')
    expect(tarjetas.map((t) => t.querySelector('.tarjeta-titulo')?.textContent)).toEqual(['Luz de julio', 'Combustible'])
  })

  it('se ven los últimos gastos e ingresos, del más nuevo al más viejo', async () => {
    const ultimos = [
      movimiento('gasto', '2026-10-03', 45000, 'Combustible', 'Ana'),
      movimiento('ingreso', '2026-10-05', 200000, 'Salario', 'Beto'),
      movimiento('gasto', '2026-10-01', 85000.5, 'Comida', ''),
    ]
    const repositorio = crearRepositorioFalso({ resumenMes: SIN_MOVIMIENTOS, ...INVERSIONES, ultimos_movimientos: ultimos })
    abrirApp('/', repositorio)

    const seccion = await bloque('Últimos movimientos')
    const tarjetas = await within(seccion).findAllByRole('link')
    expect(tarjetas.map((t) => t.querySelector('.tarjeta-titulo')?.textContent)).toEqual(['Salario', 'Combustible', 'Comida'])
    expect(tarjetas[0]).toHaveTextContent('Ingreso · 05/10/2026 · Beto')
    expect(tarjetas[1]).toHaveTextContent('Gasto · 03/10/2026 · Ana')
    expect(tarjetas[2]).toHaveTextContent('Gasto · 01/10/2026 · Comunitario')
    expect(tarjetas[2]).toHaveTextContent('$ 85.000,50')
    expect(tarjetas[0]).toHaveAttribute('href', `/ingresos/${ultimos[1]!.id}`)
    expect(tarjetas[1]).toHaveAttribute('href', `/gastos/${ultimos[0]!.id}`)
  })

  it('sin movimientos lo dice', async () => {
    abrirApp('/', crearRepositorioFalso({ resumenMes: SIN_MOVIMIENTOS, ...INVERSIONES }))
    expect(await within(await bloque('Últimos movimientos')).findByText('Todavía no hay gastos ni ingresos cargados.')).toBeInTheDocument()
  })
})
