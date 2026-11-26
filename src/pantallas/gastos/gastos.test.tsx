import { screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { abrirApp, cargarEjemplo } from '../../../tests/interfaz/abrir-app.tsx'
import { crearRepositorioFalso } from '../../../tests/interfaz/repositorio-falso.ts'
import { hoy, mesActual, mesAnterior } from '../../dominio/fechas.ts'
import { formatearMes } from '../../dominio/formato.ts'

async function conEjemplo() {
  const repositorio = crearRepositorioFalso()
  const ejemplo = await cargarEjemplo(repositorio)
  const comida = await repositorio.crear('tipo_gasto', { nombre: 'Comida' })
  const servicios = await repositorio.crear('tipo_gasto', { nombre: 'Servicios' })
  return { repositorio, ...ejemplo, comida, servicios }
}

type Usuario = ReturnType<typeof abrirApp>['usuario']
type Carga = { categoria?: string; moneda?: string; monto?: string; fecha?: string; persona?: string; descripcion?: string }

async function completar(usuario: Usuario, carga: Carga) {
  const escribir = async (etiqueta: string, texto: string) => {
    const campo = screen.getByLabelText(etiqueta)
    await usuario.clear(campo)
    await usuario.type(campo, texto)
  }
  if (carga.categoria) await usuario.selectOptions(await screen.findByLabelText('Categoría'), carga.categoria)
  if (carga.moneda) await usuario.selectOptions(screen.getByLabelText('Moneda'), carga.moneda)
  if (carga.monto) await escribir('Monto', carga.monto)
  if (carga.fecha) await escribir('Fecha', carga.fecha)
  if (carga.persona) await usuario.selectOptions(screen.getByLabelText('Persona (opcional)'), carga.persona)
  if (carga.descripcion) await escribir('Descripción (opcional)', carga.descripcion)
}

const guardar = () => screen.getByRole('button', { name: 'Guardar' })
const tarjetas = () => screen.getAllByRole('link', { name: /^(Comida|Servicios)/ })

describe('gastos', () => {
  it('un gasto se guarda sin elegir persona, como comunitario (C16)', async () => {
    const { repositorio, comida } = await conEjemplo()
    const { usuario } = abrirApp('/gastos/nuevo', repositorio)

    expect(await screen.findByLabelText('Persona (opcional)')).toHaveDisplayValue('Comunitario')
    await completar(usuario, { categoria: 'Comida', moneda: 'Pesos', monto: '1.234,56' })
    await usuario.click(guardar())

    const tarjeta = await screen.findByRole('link', { name: /^Comida/ })
    expect(tarjeta).toHaveTextContent('$ 1.234,56')
    expect(tarjeta).toHaveTextContent('Comunitario')
    expect(await repositorio.listar('gasto')).toEqual([
      expect.objectContaining({
        tipo_gasto_id: comida.id,
        persona_id: null,
        monto: 1234.56,
        moneda: 'ARS',
        fecha: hoy(),
        descripcion: null,
      }),
    ])
  })

  it('con persona y descripción, la lista dice de quién es', async () => {
    const { repositorio, beto } = await conEjemplo()
    const { usuario } = abrirApp('/gastos/nuevo', repositorio)

    await completar(usuario, {
      categoria: 'Servicios',
      moneda: 'Dólares',
      monto: '120',
      persona: 'Beto',
      descripcion: '  Suscripción ',
    })
    await usuario.click(guardar())

    const tarjeta = await screen.findByRole('link', { name: /^Servicios/ })
    expect(tarjeta).toHaveTextContent('US$ 120,00')
    expect(tarjeta).toHaveTextContent('Beto')
    expect(tarjeta).toHaveTextContent('Suscripción')
    expect((await repositorio.listar('gasto'))[0]).toMatchObject({ persona_id: beto.id, moneda: 'USD', descripcion: 'Suscripción' })
  })

  it('la moneda arranca en pesos al cargar un gasto nuevo', async () => {
    const { repositorio } = await conEjemplo()
    const { usuario } = abrirApp('/gastos/nuevo', repositorio)

    expect(await screen.findByLabelText('Moneda')).toHaveDisplayValue('Pesos')
    await completar(usuario, { categoria: 'Comida', monto: '250' })
    await usuario.click(guardar())

    expect(await screen.findByRole('link', { name: /^Comida/ })).toHaveTextContent('$ 250,00')
    expect(await repositorio.listar('gasto')).toEqual([expect.objectContaining({ moneda: 'ARS' })])
  })

  it('pide categoría, monto y fecha, y un monto en cero o negativo queda marcado', async () => {
    const { repositorio } = await conEjemplo()
    const crear = vi.spyOn(repositorio, 'crear')
    const { usuario } = abrirApp('/gastos/nuevo', repositorio)

    await usuario.clear(await screen.findByLabelText('Fecha'))
    await usuario.click(guardar())

    expect(screen.getByLabelText('Categoría')).toHaveAccessibleDescription('Elegí la categoría')
    expect(screen.getByLabelText('Monto')).toHaveAccessibleDescription(/Poné el monto/)
    expect(screen.getByLabelText('Fecha')).toHaveAccessibleDescription('Poné la fecha')
    expect(screen.getByLabelText('Persona (opcional)')).not.toHaveAttribute('aria-invalid')

    for (const monto of ['0', '-5']) {
      await completar(usuario, { monto })
      await usuario.click(guardar())
      expect(screen.getByLabelText('Monto')).toHaveAttribute('aria-invalid', 'true')
      expect(screen.getByLabelText('Monto')).toHaveAccessibleDescription(/Tiene que ser mayor que cero/)
    }
    expect(crear).not.toHaveBeenCalled()
  })

  it('una fecha futura pide confirmar dentro de la pantalla', async () => {
    const { repositorio } = await conEjemplo()
    const crear = vi.spyOn(repositorio, 'crear')
    const { usuario } = abrirApp('/gastos/nuevo', repositorio)

    await completar(usuario, { categoria: 'Comida', moneda: 'Pesos', monto: '500', fecha: '2099-01-15' })
    await usuario.click(guardar())
    expect(screen.getByRole('alertdialog')).toHaveTextContent('La fecha 15/01/2099 es posterior a hoy.')

    await usuario.click(screen.getByRole('button', { name: 'Revisar' }))
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
    expect(crear).not.toHaveBeenCalled()

    await usuario.click(guardar())
    await usuario.click(screen.getByRole('button', { name: 'Guardar igual' }))
    // Vuelve a la lista del mes del gasto.
    expect(await screen.findByRole('link', { name: /^Comida/ })).toHaveTextContent('15/01/2099')
    expect(screen.getByText(/^enero de 2099$/i)).toBeInTheDocument()
  })

  it('la lista muestra los gastos de un mes, del más nuevo al más viejo, y se puede cambiar de mes', async () => {
    const { repositorio, comida, servicios } = await conEjemplo()
    const este = mesActual()
    const anterior = mesAnterior(este)
    const datos = { moneda: 'ARS', monto: '100' } as const
    await repositorio.crear('gasto', { ...datos, tipo_gasto_id: comida.id, fecha: este })
    await repositorio.crear('gasto', { ...datos, tipo_gasto_id: servicios.id, fecha: `${este.slice(0, 8)}02` })
    await repositorio.crear('gasto', { ...datos, tipo_gasto_id: comida.id, fecha: anterior, descripcion: 'Del mes pasado' })
    const { usuario } = abrirApp('/gastos', repositorio)

    expect(await screen.findByText(new RegExp(`^${formatearMes(este)}$`, 'i'))).toBeInTheDocument()
    await screen.findByRole('link', { name: /^Servicios/ })
    expect(tarjetas().map((tarjeta) => tarjeta.textContent)).toEqual([
      expect.stringMatching(/^Servicios/),
      expect.stringMatching(/^Comida/),
    ])
    expect(screen.queryByText('Del mes pasado')).not.toBeInTheDocument()

    await usuario.click(screen.getByRole('button', { name: 'Mes anterior' }))
    expect(await screen.findByText('Del mes pasado')).toBeInTheDocument()
    expect(tarjetas()).toHaveLength(1)
    expect(window.location.search).toBe(`?mes=${anterior.slice(0, 7)}`)

    await usuario.click(screen.getByRole('button', { name: 'Ir al mes actual' }))
    expect(await screen.findByRole('link', { name: /^Servicios/ })).toBeInTheDocument()
  })

  it('un mes sin gastos lo dice', async () => {
    const { repositorio } = await conEjemplo()
    abrirApp('/gastos?mes=2020-01', repositorio)
    expect(await screen.findByText('No hay gastos en enero de 2020.')).toBeInTheDocument()
  })

  it('se edita, el detalle dice quién lo cargó (C27), y se borra', async () => {
    const { repositorio, comida } = await conEjemplo()
    const gasto = await repositorio.crear('gasto', { tipo_gasto_id: comida.id, fecha: '2026-03-10', monto: '1234.5', moneda: 'ARS' })
    const { usuario } = abrirApp(`/gastos/${gasto.id}`, repositorio)

    expect(await screen.findByText(/^Cargado por Ana el /)).toBeInTheDocument()
    expect(screen.getByLabelText('Monto')).toHaveValue('1.234,5')
    expect(screen.getByLabelText('Persona (opcional)')).toHaveDisplayValue('Comunitario')

    await completar(usuario, { monto: '2.000' })
    await usuario.click(guardar())
    expect(await screen.findByRole('link', { name: /^Comida/ })).toHaveTextContent('$ 2.000,00')
    expect(window.location.search).toBe('?mes=2026-03')

    await usuario.click(screen.getByRole('link', { name: /^Comida/ }))
    await usuario.click(await screen.findByRole('button', { name: 'Borrar' }))
    await usuario.click(screen.getByRole('button', { name: 'Sí, borrar' }))
    expect(await screen.findByText('No hay gastos en marzo de 2026.')).toBeInTheDocument()
    expect(await repositorio.listar('gasto')).toEqual([])
  })

  it('si el gasto ya no existe, lo dice', async () => {
    abrirApp('/gastos/no-existe')
    expect(await screen.findByRole('alert')).toHaveTextContent('No se encontró. Puede que alguien lo haya borrado')
  })
})

// El gráfico de reparto arriba de la grilla. Los meses van fijos en la
// dirección, así los tests no dependen de la fecha de hoy.
describe('el gráfico del mes', () => {
  const MARZO = '2026-03-10'
  const FEBRERO = '2026-02-10'

  const grafico = () => screen.queryByRole('list', { name: 'Gastos por categoría' })
  const barras = async () => within(await screen.findByRole('list', { name: 'Gastos por categoría' })).getAllByRole('button')
  const nombresDeBarras = async () => (await barras()).map((barra) => barra.getAttribute('aria-label')?.replace(/ /g, ' '))

  async function conGastos(gastos: { categoria: 'comida' | 'servicios'; monto: string; moneda?: 'ARS' | 'USD'; fecha?: string }[]) {
    const ejemplo = await conEjemplo()
    const creados = []
    for (const { categoria, monto, moneda = 'ARS', fecha = MARZO } of gastos) {
      creados.push(await ejemplo.repositorio.crear('gasto', { tipo_gasto_id: ejemplo[categoria].id, monto, moneda, fecha }))
    }
    return { ...ejemplo, creados }
  }

  it('muestra el total de cada categoría del mes, de mayor a menor (C90)', async () => {
    const { repositorio } = await conGastos([
      { categoria: 'servicios', monto: '100' },
      { categoria: 'comida', monto: '200' },
      { categoria: 'comida', monto: '100' },
    ])
    abrirApp('/gastos?mes=2026-03', repositorio)

    expect(await nombresDeBarras()).toEqual(['Comida, $ 300,00, 75%', 'Servicios, $ 100,00, 25%'])
    // La grilla sigue abajo, con todos los gastos del mes.
    expect(tarjetas()).toHaveLength(3)
  })

  it('con pesos y dólares arranca en pesos, sin dólares en el gráfico, y se cambia a dólares (C91, regla 2)', async () => {
    const { repositorio } = await conGastos([
      { categoria: 'comida', monto: '500' },
      { categoria: 'comida', monto: '40', moneda: 'USD' },
      { categoria: 'servicios', monto: '10', moneda: 'USD' },
    ])
    const { usuario } = abrirApp('/gastos?mes=2026-03', repositorio)

    expect(await nombresDeBarras()).toEqual(['Comida, $ 500,00, 100%'])
    expect(grafico()!.textContent).not.toContain('US$')
    const monedas = screen.getByRole('group', { name: 'Moneda del gráfico' })
    expect(within(monedas).getByRole('button', { name: 'Pesos' })).toHaveAttribute('aria-pressed', 'true')

    await usuario.click(within(monedas).getByRole('button', { name: 'Dólares' }))
    expect(await nombresDeBarras()).toEqual(['Comida, US$ 40,00, 80%', 'Servicios, US$ 10,00, 20%'])
    expect(new URLSearchParams(window.location.search).get('moneda')).toBe('USD')
    expect(new URLSearchParams(window.location.search).get('mes')).toBe('2026-03')
  })

  it('un mes solo con dólares arranca en dólares, sin botones de moneda (C92)', async () => {
    const { repositorio } = await conGastos([{ categoria: 'comida', monto: '40', moneda: 'USD' }])
    abrirApp('/gastos?mes=2026-03', repositorio)

    expect(await nombresDeBarras()).toEqual(['Comida, US$ 40,00, 100%'])
    expect(screen.queryByRole('group', { name: 'Moneda del gráfico' })).not.toBeInTheDocument()
    expect(screen.getByText('En dólares')).toBeInTheDocument()
  })

  it('una moneda pedida en la dirección que el mes no tiene se ignora (C92)', async () => {
    const { repositorio } = await conGastos([{ categoria: 'comida', monto: '500' }])
    abrirApp('/gastos?mes=2026-03&moneda=USD', repositorio)
    expect(await nombresDeBarras()).toEqual(['Comida, $ 500,00, 100%'])
  })

  it('un mes sin gastos no tiene gráfico ni botones de moneda, y lo dice (C93)', async () => {
    const { repositorio } = await conEjemplo()
    abrirApp('/gastos?mes=2026-03', repositorio)

    expect(await screen.findByText('No hay gastos en marzo de 2026.')).toBeInTheDocument()
    expect(grafico()).not.toBeInTheDocument()
    expect(screen.queryByRole('group', { name: 'Moneda del gráfico' })).not.toBeInTheDocument()
  })

  it('al cambiar de mes, muestra los gastos de ese mes (C94)', async () => {
    const { repositorio } = await conGastos([
      { categoria: 'comida', monto: '500' },
      { categoria: 'servicios', monto: '70', fecha: FEBRERO },
    ])
    const { usuario } = abrirApp('/gastos?mes=2026-03', repositorio)
    expect(await nombresDeBarras()).toEqual(['Comida, $ 500,00, 100%'])

    await usuario.click(screen.getByRole('button', { name: 'Mes anterior' }))
    expect(await screen.findByRole('button', { name: /^Servicios, \$\s70,00/ })).toBeInTheDocument()
    expect(await nombresDeBarras()).toEqual(['Servicios, $ 70,00, 100%'])
  })

  it('editar y borrar un gasto cambian el gráfico sin ningún paso extra (C95)', async () => {
    const { repositorio, creados } = await conGastos([
      { categoria: 'comida', monto: '300' },
      { categoria: 'servicios', monto: '100' },
    ])
    const [comida, servicios] = creados
    const { usuario } = abrirApp(`/gastos/${comida!.id}`, repositorio)

    await screen.findByLabelText('Monto')
    await completar(usuario, { monto: '100' })
    await usuario.click(guardar())
    expect(await screen.findByRole('button', { name: /^Comida, \$\s100,00, 50%/ })).toBeInTheDocument()

    await usuario.click(screen.getByRole('link', { name: /^Servicios/ }))
    await usuario.click(await screen.findByRole('button', { name: 'Borrar' }))
    await usuario.click(screen.getByRole('button', { name: 'Sí, borrar' }))
    expect(await screen.findByRole('button', { name: /^Comida, \$\s100,00, 100%/ })).toBeInTheDocument()
    expect(await repositorio.listar('gasto')).toEqual([expect.not.objectContaining({ id: servicios!.id })])
  })

  it('una categoría renombrada sale con su nombre nuevo (C96)', async () => {
    const { repositorio, comida } = await conGastos([{ categoria: 'comida', monto: '500' }])
    await repositorio.editar('tipo_gasto', comida.id, { nombre: 'Súper' })
    abrirApp('/gastos?mes=2026-03', repositorio)
    expect(await nombresDeBarras()).toEqual(['Súper, $ 500,00, 100%'])
  })

  describe('filtrar la grilla desde el gráfico', () => {
    // Dos de Comida en pesos, uno de Comida en dólares y uno de Servicios en pesos.
    const MEZCLA = [
      { categoria: 'comida', monto: '300' },
      { categoria: 'comida', monto: '100' },
      { categoria: 'comida', monto: '40', moneda: 'USD' },
      { categoria: 'servicios', monto: '100' },
    ] as const
    const barra = (nombre: string) => screen.findByRole('button', { name: new RegExp(`^${nombre},`) })
    const enLaRuta = (dato: string) => new URLSearchParams(window.location.search).get(dato)

    it('tocar una barra deja en la grilla solo esa categoría en la moneda del gráfico (C98)', async () => {
      const { repositorio, comida } = await conGastos([...MEZCLA])
      const { usuario } = abrirApp('/gastos?mes=2026-03', repositorio)

      await usuario.click(await barra('Comida'))
      expect(await barra('Comida')).toHaveAttribute('aria-pressed', 'true')
      expect(await barra('Servicios')).toHaveAttribute('aria-pressed', 'false')
      expect(tarjetas()).toHaveLength(2)
      for (const tarjeta of tarjetas()) expect(tarjeta).toHaveTextContent(/^Comida\$\s/)
      expect(enLaRuta('categoria')).toBe(comida.id)
    })

    it('se lee qué filtro está puesto, y se quita con el botón o tocando de nuevo la barra (C99)', async () => {
      const { repositorio } = await conGastos([...MEZCLA])
      const { usuario } = abrirApp('/gastos?mes=2026-03', repositorio)

      await usuario.click(await barra('Comida'))
      expect(await screen.findByText('Comida, en pesos')).toBeInTheDocument()
      await usuario.click(screen.getByRole('button', { name: 'Quitar filtro' }))
      expect(tarjetas()).toHaveLength(4)
      expect(screen.queryByText('Comida, en pesos')).not.toBeInTheDocument()
      expect(enLaRuta('categoria')).toBeNull()

      await usuario.click(await barra('Comida'))
      expect(tarjetas()).toHaveLength(2)
      await usuario.click(await barra('Comida'))
      expect(tarjetas()).toHaveLength(4)
      expect(screen.queryByRole('button', { name: 'Quitar filtro' })).not.toBeInTheDocument()
    })

    it('cambiar de moneda quita el filtro (C100)', async () => {
      const { repositorio } = await conGastos([...MEZCLA])
      const { usuario } = abrirApp('/gastos?mes=2026-03', repositorio)

      await usuario.click(await barra('Comida'))
      await usuario.click(screen.getByRole('button', { name: 'Dólares' }))
      expect(await screen.findByRole('button', { name: /^Comida, US\$/ })).toHaveAttribute('aria-pressed', 'false')
      expect(tarjetas()).toHaveLength(4)
      expect(enLaRuta('categoria')).toBeNull()
      expect(enLaRuta('moneda')).toBe('USD')
    })

    it('cambiar de mes quita el filtro y la moneda elegida (C100)', async () => {
      const { repositorio } = await conGastos([...MEZCLA, { categoria: 'servicios', monto: '70', fecha: FEBRERO }])
      const { usuario } = abrirApp('/gastos?mes=2026-03&moneda=USD', repositorio)

      await usuario.click(await barra('Comida'))
      expect(enLaRuta('categoria')).not.toBeNull()
      await usuario.click(screen.getByRole('button', { name: 'Mes anterior' }))
      expect(await barra('Servicios')).toHaveAttribute('aria-pressed', 'false')
      expect(enLaRuta('mes')).toBe('2026-02')
      expect(enLaRuta('categoria')).toBeNull()
      expect(enLaRuta('moneda')).toBeNull()
    })

    it('una categoría de la dirección sin gastos en el mes se ignora y la grilla queda entera', async () => {
      const { repositorio, servicios } = await conGastos([{ categoria: 'comida', monto: '300' }, { categoria: 'comida', monto: '50' }])
      abrirApp(`/gastos?mes=2026-03&categoria=${servicios.id}`, repositorio)

      expect(await barra('Comida')).toHaveAttribute('aria-pressed', 'false')
      expect(tarjetas()).toHaveLength(2)
      expect(screen.queryByRole('button', { name: 'Quitar filtro' })).not.toBeInTheDocument()
    })
  })

  it('"Volver a Gastos" desde un gasto lleva al mes de ese gasto (C101)', async () => {
    const { repositorio, creados } = await conGastos([{ categoria: 'comida', monto: '500' }])
    const { usuario } = abrirApp(`/gastos/${creados[0]!.id}`, repositorio)

    await screen.findByLabelText('Monto')
    await usuario.click(screen.getByRole('link', { name: 'Volver a Gastos' }))
    expect(await nombresDeBarras()).toEqual(['Comida, $ 500,00, 100%'])
    expect(screen.getByText('Marzo de 2026')).toBeInTheDocument()
    expect(window.location.search).toBe('?mes=2026-03')
  })

  it('"Volver a Gastos" desde Nuevo gasto lleva al mes que se estaba mirando (C104)', async () => {
    const { repositorio } = await conGastos([{ categoria: 'comida', monto: '500' }])
    const { usuario } = abrirApp('/gastos?mes=2026-03', repositorio)

    await usuario.click(await screen.findByRole('link', { name: 'Nuevo gasto' }))
    await usuario.click(await screen.findByRole('link', { name: 'Volver a Gastos' }))
    expect(await nombresDeBarras()).toEqual(['Comida, $ 500,00, 100%'])
    expect(window.location.search).toBe('?mes=2026-03')
  })

  it('si no se pueden leer los gastos, se ve el error de siempre y no hay gráfico', async () => {
    const { repositorio } = await conGastos([{ categoria: 'comida', monto: '500' }])
    vi.spyOn(repositorio, 'listarDelMes').mockRejectedValue(new TypeError('Failed to fetch'))
    abrirApp('/gastos?mes=2026-03', repositorio)

    // La app prueba tres veces más (1, 2 y 4 segundos) antes de dar el error.
    expect(await screen.findByRole('alert', {}, { timeout: 10_000 })).toHaveTextContent('No se pudieron cargar los datos')
    expect(grafico()).not.toBeInTheDocument()
  })
})
