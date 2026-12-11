import { screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import {
  abrirApp,
  cargarEjemplo,
  irALaTabla,
  MERCADOS,
  TIPOS_DE_INSTRUMENTO,
  TIPOS_DE_MERCADO,
} from '../../../tests/interfaz/abrir-app.tsx'
import { crearRepositorioFalso } from '../../../tests/interfaz/repositorio-falso.ts'

async function conEjemplo() {
  const repositorio = crearRepositorioFalso({ tipo_instrumento: TIPOS_DE_INSTRUMENTO })
  await cargarEjemplo(repositorio)
  const cedear = await repositorio.crear('instrumento', { tipo: 'CEDEAR', ticker: 'AAPL', nombre: 'Apple', moneda: 'ARS' })
  const on = await repositorio.crear('instrumento', {
    tipo: 'ON',
    ticker: 'ONX1D',
    nombre: 'ON Ejemplo',
    moneda: 'USD',
    vencimiento: '2028-03-01',
  })
  return { repositorio, cedear, on }
}


describe('instrumentos', () => {
  it('la lista muestra ticker, nombre, tipo y moneda, y el vencimiento de las ON', async () => {
    const { repositorio } = await conEjemplo()
    abrirApp('/instrumentos', repositorio)
    const cedear = await screen.findByRole('link', { name: /AAPL/ })
    expect(within(cedear).getByText('Apple')).toBeInTheDocument()
    expect(within(cedear).getByText('CEDEAR · Pesos')).toBeInTheDocument()
    const on = screen.getByRole('link', { name: /ONX1D/ })
    expect(within(on).getByText('ON · Dólares')).toBeInTheDocument()
    expect(within(on).getByText('Vence el 01/03/2028')).toBeInTheDocument()
  })

  it('no se da de alta acá: los activos nacen al cargar una operación (C88)', async () => {
    const { repositorio } = await conEjemplo()
    abrirApp('/instrumentos', repositorio)
    await screen.findByRole('link', { name: /AAPL/ })
    expect(screen.queryByRole('link', { name: 'Nuevo instrumento' })).not.toBeInTheDocument()
  })

  it('sin instrumentos, dice que se cargan con una operación y lleva ahí (C88)', async () => {
    abrirApp('/instrumentos')
    expect(await screen.findByText(/Se cargan al cargar una operación/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Nueva operación' })).toHaveAttribute('href', '/operaciones/nueva')
  })

  it('la dirección del alta ya no existe (C88)', async () => {
    const { repositorio } = await conEjemplo()
    abrirApp('/instrumentos/nuevo', repositorio)
    expect(await screen.findByRole('alert')).toHaveTextContent('No se encontró. Puede que alguien lo haya borrado')
    expect(screen.queryByRole('heading', { name: 'Nuevo instrumento' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Guardar' })).not.toBeInTheDocument()
  })

  it('se corrigen el ticker, que queda en mayúsculas, el nombre y la moneda (C8)', async () => {
    const { repositorio, cedear } = await conEjemplo()
    const { usuario } = abrirApp(`/instrumentos/${cedear.id}`, repositorio)

    await usuario.clear(await screen.findByLabelText('Ticker'))
    await usuario.type(screen.getByLabelText('Ticker'), 'aapld')
    expect(screen.getByLabelText('Ticker')).toHaveValue('AAPLD')
    await usuario.selectOptions(screen.getByLabelText('Moneda'), 'Dólares')
    await usuario.click(screen.getByRole('button', { name: 'Guardar' }))

    expect(await screen.findByRole('link', { name: /AAPLD/ })).toHaveTextContent('CEDEAR · Dólares')
    expect(await repositorio.obtener('instrumento', cedear.id)).toMatchObject({
      tipo: 'CEDEAR',
      ticker: 'AAPLD',
      nombre: 'Apple',
      moneda: 'USD',
      vencimiento: null,
    })
  })

  it('pide tipo, ticker, nombre y moneda antes de enviar', async () => {
    const { repositorio, cedear } = await conEjemplo()
    const guardar = vi.spyOn(repositorio, 'guardarInstrumento')
    const { usuario } = abrirApp(`/instrumentos/${cedear.id}`, repositorio)

    await usuario.selectOptions(await screen.findByLabelText('Tipo'), '')
    await usuario.clear(screen.getByLabelText('Ticker'))
    await usuario.clear(screen.getByLabelText('Nombre'))
    await usuario.selectOptions(screen.getByLabelText('Moneda'), '')
    await usuario.click(screen.getByRole('button', { name: 'Guardar' }))

    expect(screen.getByLabelText('Tipo')).toHaveAccessibleDescription('Elegí el tipo')
    expect(screen.getByLabelText('Ticker')).toHaveAccessibleDescription(/Poné el ticker/)
    expect(screen.getByLabelText('Nombre')).toHaveAccessibleDescription('Poné un nombre')
    expect(screen.getByLabelText('Moneda')).toHaveAccessibleDescription('Elegí la moneda')
    expect(guardar).not.toHaveBeenCalled()
  })

  it('el mismo ticker en la misma moneda se rechaza en el campo del ticker (C8)', async () => {
    const { repositorio, on } = await conEjemplo()
    vi.spyOn(repositorio, 'guardarInstrumento').mockRejectedValueOnce({
      code: '23505',
      message: 'duplicate key value violates unique constraint "instrumento_ticker_moneda_unico"',
    })
    const { usuario } = abrirApp(`/instrumentos/${on.id}`, repositorio)

    await usuario.clear(await screen.findByLabelText('Ticker'))
    await usuario.type(screen.getByLabelText('Ticker'), 'AAPL')
    await usuario.selectOptions(screen.getByLabelText('Moneda'), 'Pesos')
    await usuario.click(screen.getByRole('button', { name: 'Guardar' }))

    expect(await screen.findByText('Ya existe ese ticker en esa moneda')).toBeInTheDocument()
    expect(screen.getByLabelText('Ticker')).toHaveAttribute('aria-invalid', 'true')
  })

  it('cambiar el tipo de uno con operaciones se rechaza en el campo del tipo', async () => {
    const { repositorio, cedear } = await conEjemplo()
    const mensaje = 'No se puede cambiar el tipo: el instrumento tiene operaciones cargadas'
    vi.spyOn(repositorio, 'guardarInstrumento').mockRejectedValueOnce({ code: 'LH005', message: mensaje })
    const { usuario } = abrirApp(`/instrumentos/${cedear.id}`, repositorio)

    await usuario.selectOptions(await screen.findByLabelText('Tipo'), 'ACCION')
    await usuario.click(screen.getByRole('button', { name: 'Guardar' }))

    expect(await screen.findByText(mensaje)).toBeInTheDocument()
    expect(screen.getByLabelText('Tipo')).toHaveAttribute('aria-invalid', 'true')
  })

  it('al pasarlo a ON aparece el vencimiento, y sin él el formulario no se envía (C9)', async () => {
    const { repositorio, cedear } = await conEjemplo()
    const guardar = vi.spyOn(repositorio, 'guardarInstrumento')
    const { usuario } = abrirApp(`/instrumentos/${cedear.id}`, repositorio)

    expect(await screen.findByLabelText('Tipo')).toBeInTheDocument()
    expect(screen.queryByLabelText('Vencimiento')).not.toBeInTheDocument()

    await usuario.selectOptions(screen.getByLabelText('Tipo'), 'ON')
    await usuario.click(screen.getByRole('button', { name: 'Guardar' }))

    expect(screen.getByLabelText('Vencimiento')).toHaveAccessibleDescription('Una ON necesita fecha de vencimiento')
    expect(guardar).not.toHaveBeenCalled()

    await usuario.type(screen.getByLabelText('Vencimiento'), '2029-06-15')
    await usuario.click(screen.getByRole('button', { name: 'Guardar' }))

    expect(await screen.findByRole('link', { name: /AAPL/ })).toHaveTextContent('Vence el 15/06/2029')
  })

  it('si deja de ser ON, el vencimiento no se guarda', async () => {
    const { repositorio, on } = await conEjemplo()
    const { usuario } = abrirApp(`/instrumentos/${on.id}`, repositorio)

    expect(await screen.findByLabelText('Vencimiento')).toHaveValue('2028-03-01')
    await usuario.selectOptions(screen.getByLabelText('Tipo'), 'ACCION')
    expect(screen.queryByLabelText('Vencimiento')).not.toBeInTheDocument()
    await usuario.click(screen.getByRole('button', { name: 'Guardar' }))

    await screen.findByRole('link', { name: /ONX1D/ })
    expect(await repositorio.obtener('instrumento', on.id)).toMatchObject({ tipo: 'ACCION', vencimiento: null })
  })

  it('se edita, el detalle dice quién lo cargó (C27), y en uso no se borra (C7)', async () => {
    const { repositorio, on } = await conEjemplo()
    vi.spyOn(repositorio, 'borrar').mockRejectedValueOnce({
      code: '23503',
      message: 'update or delete on table "instrumento" violates foreign key constraint "operacion_instrumento_fk" on table "operacion"',
    })
    const { usuario } = abrirApp(`/instrumentos/${on.id}`, repositorio)

    expect(await screen.findByText(/^Cargado por Ana el /)).toBeInTheDocument()
    expect(screen.getByLabelText('Vencimiento')).toHaveValue('2028-03-01')

    await usuario.click(screen.getByRole('button', { name: 'Borrar' }))
    await usuario.click(screen.getByRole('button', { name: 'Sí, borrar' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('No se puede borrar: este instrumento tiene operaciones cargadas')

    const nombre = screen.getByLabelText('Nombre')
    await usuario.clear(nombre)
    await usuario.type(nombre, 'ON Ejemplo 2028')
    await usuario.click(screen.getByRole('button', { name: 'Guardar' }))
    expect(await screen.findByRole('link', { name: /ON Ejemplo 2028/ })).toBeInTheDocument()

    await irALaTabla(usuario, 'Instrumentos')
    expect(await screen.findByRole('link', { name: /ONX1D/ })).toBeInTheDocument()
  })
})

const DATOS_PROPIOS = [
  'Código CAFCI (opcional)',
  'Ratio (opcional)',
  'Subyacente (opcional)',
  'Emisor (opcional)',
  'Valor residual (opcional)',
]
const datosPropiosVisibles = () => DATOS_PROPIOS.filter((etiqueta) => screen.queryByLabelText(etiqueta))

describe('datos propios de cada instrumento (C10)', () => {
  it('los campos aparecen según el tipo', async () => {
    const { repositorio, cedear } = await conEjemplo()
    const { usuario } = abrirApp(`/instrumentos/${cedear.id}`, repositorio)
    const tipo = await screen.findByLabelText('Tipo')

    expect(datosPropiosVisibles()).toEqual(['Ratio (opcional)', 'Subyacente (opcional)'])
    await usuario.selectOptions(tipo, 'FCI')
    expect(datosPropiosVisibles()).toEqual(['Código CAFCI (opcional)'])
    await usuario.selectOptions(tipo, 'ON')
    expect(datosPropiosVisibles()).toEqual(['Emisor (opcional)', 'Valor residual (opcional)'])
    await usuario.selectOptions(tipo, 'ACCION')
    expect(datosPropiosVisibles()).toEqual([])
  })

  it('un CEDEAR se guarda con su ratio y su subyacente, y la lista los muestra', async () => {
    const { repositorio, cedear } = await conEjemplo()
    const { usuario } = abrirApp(`/instrumentos/${cedear.id}`, repositorio)

    await usuario.type(await screen.findByLabelText('Ratio (opcional)'), '30')
    await usuario.type(screen.getByLabelText('Subyacente (opcional)'), 'ejm')
    await usuario.click(screen.getByRole('button', { name: 'Guardar' }))

    expect(await screen.findByRole('link', { name: /AAPL/ })).toHaveTextContent('Ratio 30 · Subyacente EJM')
    expect(await repositorio.listar('instrumento_cedear')).toEqual([
      expect.objectContaining({ instrumento_id: cedear.id, ratio: 30, subyacente: 'EJM' }),
    ])
  })

  it('un ratio con punto decimal o un valor residual de más de 100 quedan marcados', async () => {
    const { repositorio, cedear } = await conEjemplo()
    const guardar = vi.spyOn(repositorio, 'guardarInstrumento')
    const { usuario } = abrirApp(`/instrumentos/${cedear.id}`, repositorio)

    await usuario.type(await screen.findByLabelText('Ratio (opcional)'), '0.5')
    await usuario.click(screen.getByRole('button', { name: 'Guardar' }))
    expect(screen.getByLabelText('Ratio (opcional)')).toHaveAccessibleDescription(/Usá coma para los decimales/)

    await usuario.selectOptions(screen.getByLabelText('Tipo'), 'ON')
    await usuario.type(screen.getByLabelText('Valor residual (opcional)'), '120')
    await usuario.click(screen.getByRole('button', { name: 'Guardar' }))
    expect(screen.getByLabelText('Valor residual (opcional)')).toHaveAccessibleDescription(
      /El valor residual tiene que ser mayor que 0 y no pasar de 100/,
    )
    expect(guardar).not.toHaveBeenCalled()
  })

  it('al editar se ven los datos propios, y si cambia el tipo no queda el que ya no corresponde', async () => {
    const { repositorio } = await conEjemplo()
    const id = await repositorio.guardarInstrumento({
      tipo: 'FCI',
      ticker: 'FCIX',
      nombre: 'FCI Ejemplo',
      moneda: 'ARS',
      vencimiento: null,
      codigo_cafci: '1234',
      ratio: null,
      subyacente: null,
      emisor: null,
      valor_nominal_residual: null,
      mercado: null,
    })
    const { usuario } = abrirApp(`/instrumentos/${id}`, repositorio)

    expect(await screen.findByLabelText('Código CAFCI (opcional)')).toHaveValue('1234')
    await usuario.selectOptions(screen.getByLabelText('Tipo'), 'ETF')
    await usuario.click(screen.getByRole('button', { name: 'Guardar' }))

    expect(await screen.findByRole('link', { name: /FCIX/ })).toHaveTextContent('ETF · Pesos')
    expect(await repositorio.listar('instrumento_fci')).toEqual([])
  })
})

describe('el mercado en Instrumentos (cambio precio de USA y cripto)', () => {
  async function conMercados() {
    const repositorio = crearRepositorioFalso({ tipo_instrumento: TIPOS_DE_INSTRUMENTO, mercado: MERCADOS, tipo_mercado: TIPOS_DE_MERCADO })
    const { cuenta } = await cargarEjemplo(repositorio)
    const crm = await repositorio.crear('instrumento', { tipo: 'ACCION', ticker: 'CRM', nombre: 'Ejemplo', moneda: 'USD' })
    const cedear = await repositorio.crear('instrumento', { tipo: 'CEDEAR', ticker: 'AAPL', nombre: 'Apple', moneda: 'ARS' })
    await repositorio.crear('operacion', {
      cuenta_id: cuenta.id,
      instrumento_id: crm.id,
      tipo: 'COMPRA',
      fecha: '2026-11-01',
      cantidad: '2',
      precio_unitario: '250',
      moneda: 'USD',
    })
    return { repositorio, crm, cedear }
  }

  it('la lista muestra el mercado de cada instrumento (C166)', async () => {
    const { repositorio } = await conMercados()
    await repositorio.crear('instrumento', { tipo: 'ETF', ticker: 'SPY', nombre: 'Ejemplo', moneda: 'USD' })
    abrirApp('/instrumentos', repositorio)
    expect(within(await screen.findByRole('link', { name: /^CRM/ })).getByText('Acción · Argentina · Dólares')).toBeInTheDocument()
    expect(within(screen.getByRole('link', { name: /^SPY/ })).getByText('ETF · USA · Dólares')).toBeInTheDocument()
    expect(within(screen.getByRole('link', { name: /^AAPL/ })).getByText('CEDEAR · Argentina · Pesos')).toBeInTheDocument()
  })

  it('una acción con operaciones se pasa de Argentina a USA, con la moneda fija en dólares (C164)', async () => {
    const { repositorio, crm } = await conMercados()
    const { usuario } = abrirApp(`/instrumentos/${crm.id}`, repositorio)
    const mercado = (await screen.findByLabelText('Mercado')) as HTMLSelectElement
    expect(mercado.value).toBe('ARG')
    await usuario.selectOptions(mercado, 'USA')
    expect(screen.getByLabelText('Moneda')).toBeDisabled()
    await usuario.click(screen.getByRole('button', { name: 'Guardar' }))
    await screen.findByRole('link', { name: /^CRM/ })
    expect(await repositorio.obtener('instrumento', crm.id)).toMatchObject({ mercado: 'USA', moneda: 'USD' })
  })

  it('un CEDEAR no muestra Mercado al editar (C162)', async () => {
    const { repositorio, cedear } = await conMercados()
    abrirApp(`/instrumentos/${cedear.id}`, repositorio)
    await screen.findByLabelText('Ticker')
    expect(screen.queryByLabelText('Mercado')).not.toBeInTheDocument()
  })

  it('si se le cambia el tipo, el mercado pasa al del tipo nuevo', async () => {
    const { repositorio, cedear } = await conMercados()
    const { usuario } = abrirApp(`/instrumentos/${cedear.id}`, repositorio)
    await usuario.selectOptions(await screen.findByLabelText('Tipo'), 'ETF')
    expect((screen.getByLabelText('Mercado') as HTMLSelectElement).value).toBe('USA')
    expect(screen.getByLabelText('Moneda')).toHaveValue('USD')
  })
})
