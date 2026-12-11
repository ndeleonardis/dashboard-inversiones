import { screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import {
  abrirApp,
  cargarEjemplo,
  irALaTabla,
  MERCADOS,
  TIPOS_DE_INSTRUMENTO,
  TIPOS_DE_MERCADO,
  TIPOS_DE_OPERACION,
} from '../../../tests/interfaz/abrir-app.tsx'
import { crearRepositorioFalso } from '../../../tests/interfaz/repositorio-falso.ts'
import type { Fila, Origen, Repositorio } from '../../datos/repositorio.ts'

async function conEjemplo() {
  const repositorio = crearRepositorioFalso({ tipo_instrumento: TIPOS_DE_INSTRUMENTO, tipo_operacion: TIPOS_DE_OPERACION })
  const ejemplo = await cargarEjemplo(repositorio)
  const aapl = await repositorio.crear('instrumento', { tipo: 'CEDEAR', ticker: 'AAPL', nombre: 'Apple', moneda: 'ARS' })
  const aapld = await repositorio.crear('instrumento', { tipo: 'CEDEAR', ticker: 'AAPLD', nombre: 'Apple', moneda: 'USD' })
  const on = await repositorio.crear('instrumento', {
    tipo: 'ON',
    ticker: 'ONX1D',
    nombre: 'ON Ejemplo',
    moneda: 'USD',
    vencimiento: '2028-03-01',
  })
  return { repositorio, ...ejemplo, aapl, aapld, on }
}

/** El ejemplo, con una compra de 10 AAPL a $ 100 en la cuenta de Ana. */
async function conUnaCompra() {
  const ejemplo = await conEjemplo()
  const compra = await ejemplo.repositorio.crear('operacion', {
    cuenta_id: ejemplo.cuenta.id,
    instrumento_id: ejemplo.aapl.id,
    tipo: 'COMPRA',
    fecha: '2026-03-15',
    cantidad: '10',
    precio_unitario: '100',
    moneda: 'ARS',
  })
  return { ...ejemplo, compra }
}

// Las columnas del valor actual de una posición sin precio (cambio valor-actual).
const SIN_PRECIO = { fecha_valor: null, valor: null, rendimiento: null, rendimiento_pct: null, sin_codigo_cafci: false }

// La vista posicion la calcula la base (T7). En estos tests la arma cada test.
function conPosicion(repositorio: Repositorio, calcular: () => Promise<Fila<'posicion'>[]>) {
  const listar = repositorio.listar.bind(repositorio)
  vi.spyOn(repositorio, 'listar').mockImplementation(((origen: Origen) =>
    origen === 'posicion' ? calcular() : listar(origen)) as Repositorio['listar'])
  // Inversiones también la calcula la base: acá, una fila por instrumento con
  // las posiciones de las cuentas filtradas (C127, C130).
  vi.spyOn(repositorio, 'inversiones').mockImplementation(async ({ persona, cuenta }) => {
    const instrumentos = await listar('instrumento')
    const posiciones = (await calcular()).filter((p) => (cuenta ? p.cuenta_id === cuenta : !persona || p.persona_id === persona))
    return [...new Set(posiciones.map((p) => p.instrumento_id))].map((id) => {
      const delInstrumento = posiciones.filter((p) => p.instrumento_id === id)
      const suma = (columna: 'cantidad' | 'costo') => delInstrumento.reduce((total, p) => total + Number(p[columna]), 0)
      const conPrecio = delInstrumento.every((p) => p.valor !== null)
      return {
        instrumento_id: id,
        tipo: instrumentos.find((i) => i.id === id)?.tipo ?? '',
        moneda: delInstrumento[0]!.moneda,
        cantidad: suma('cantidad'),
        costo: suma('costo'),
        precio_promedio: suma('costo') / suma('cantidad'),
        precio_actual: null,
        fecha_valor: delInstrumento[0]!.fecha_valor,
        valor: conPrecio ? delInstrumento.reduce((total, p) => total + Number(p.valor), 0) : null,
        rendimiento: null,
        rendimiento_pct: null,
        sin_codigo_cafci: delInstrumento.some((p) => p.sin_codigo_cafci),
      }
    })
  })
}

/** Abre el detalle de un instrumento en Inversiones y devuelve la cuenta pedida (C129). */
async function cuentaEnInversiones(usuario: Usuario, ticker: string, cuenta = 'Banco Uno · Caja de ahorro (de Ana)') {
  const boton = await screen.findByRole('button', { name: `Ver el detalle de ${ticker}` })
  await usuario.click(boton)
  // Puede haber más de un detalle abierto: se busca en el de este instrumento.
  const detalle = document.getElementById(boton.getAttribute('aria-controls') ?? '')!
  return within(detalle).findByRole('region', { name: cuenta })
}

type Usuario = ReturnType<typeof abrirApp>['usuario']
type Carga = { tipo?: string; cuenta?: string; instrumento?: { id: string; tipo: string }; fecha?: string; cantidad?: string; precio?: string; comision?: string }

async function completar(usuario: Usuario, carga: Carga) {
  const escribir = async (etiqueta: string, texto: string) => {
    const campo = screen.getByLabelText(etiqueta)
    await usuario.clear(campo)
    await usuario.type(campo, texto)
  }
  if (carga.tipo) await usuario.selectOptions(await screen.findByLabelText('Tipo'), carga.tipo)
  if (carga.cuenta) await usuario.selectOptions(await screen.findByLabelText('Cuenta'), carga.cuenta)
  // El activo se elige en dos pasos: primero su tipo, después el activo de ese tipo.
  if (carga.instrumento) {
    await usuario.selectOptions(await screen.findByLabelText('Tipo de activo'), carga.instrumento.tipo)
    await usuario.selectOptions(screen.getByLabelText('Activo'), carga.instrumento.id)
  }
  if (carga.fecha) await escribir('Fecha', carga.fecha)
  if (carga.cantidad) await escribir('Cantidad', carga.cantidad)
  if (carga.precio) await escribir('Precio unitario', carga.precio)
  if (carga.comision) await escribir('Comisión (opcional)', carga.comision)
}

const menu = () => within(screen.getByRole('navigation', { name: 'Secciones' }))
const guardar = () => screen.getByRole('button', { name: 'Guardar' })
const tarjetas = () => screen.getAllByRole('link', { name: /^(Compra|Venta) · / })

describe('operaciones', () => {
  it('el formulario pide cuenta, instrumento, fecha, cantidad y precio, y la comisión es opcional (C11)', async () => {
    const { repositorio, beto, billetera, cuenta, aapl } = await conEjemplo()
    // Con dos cuentas, ninguna queda elegida de entrada.
    await repositorio.crear('cuenta', { persona_id: beto.id, tipo_cuenta_id: billetera.id, entidad: 'Billetera Dos' })
    const crear = vi.spyOn(repositorio, 'crear')
    const { usuario } = abrirApp('/operaciones/nueva', repositorio)

    await usuario.clear(await screen.findByLabelText('Fecha'))
    await usuario.click(guardar())

    expect(screen.getByLabelText('Cuenta')).toHaveAccessibleDescription('Elegí la cuenta')
    expect(screen.getByLabelText('Tipo de activo')).toHaveAccessibleDescription(/Elegí el tipo de activo/)
    expect(screen.getByLabelText('Fecha')).toHaveAccessibleDescription('Poné la fecha')
    expect(screen.getByLabelText('Cantidad')).toHaveAccessibleDescription(/Poné la cantidad/)
    expect(screen.getByLabelText('Precio unitario')).toHaveAccessibleDescription(/Poné el precio/)
    expect(screen.getByLabelText('Comisión (opcional)')).not.toHaveAttribute('aria-invalid')
    expect(crear).not.toHaveBeenCalled()

    await completar(usuario, { cuenta: cuenta.id, instrumento: aapl, fecha: '2026-03-15', cantidad: '10', precio: '100' })
    await usuario.click(guardar())

    expect(await screen.findByRole('link', { name: /^Compra · AAPL/ })).toBeInTheDocument()
    expect(await repositorio.listar('operacion')).toEqual([
      expect.objectContaining({
        tipo: 'COMPRA',
        cuenta_id: cuenta.id,
        instrumento_id: aapl.id,
        fecha: '2026-03-15',
        cantidad: 10,
        precio_unitario: 100,
        comision: 0,
        moneda: 'ARS',
      }),
    ])
  })

  it('una cantidad en cero o un precio con punto decimal quedan marcados en su campo', async () => {
    const { repositorio, aapl } = await conEjemplo()
    const crear = vi.spyOn(repositorio, 'crear')
    const { usuario } = abrirApp('/operaciones/nueva', repositorio)

    await completar(usuario, { instrumento: aapl, cantidad: '0', precio: '0.5', comision: '-1' })
    await usuario.click(guardar())

    expect(screen.getByLabelText('Cantidad')).toHaveAccessibleDescription(/Tiene que ser mayor que cero/)
    expect(screen.getByLabelText('Precio unitario')).toHaveAccessibleDescription(/Usá coma para los decimales/)
    expect(screen.getByLabelText('Comisión (opcional)')).toHaveAccessibleDescription(/No puede ser negativo/)
    expect(crear).not.toHaveBeenCalled()
  })

  it('al elegir el instrumento, la moneda queda fija y se ve el total antes de guardar', async () => {
    const { repositorio, aapld, on } = await conEjemplo()
    const { usuario } = abrirApp('/operaciones/nueva', repositorio)

    await usuario.selectOptions(await screen.findByLabelText('Tipo de activo'), 'CEDEAR')
    expect(screen.getByLabelText('Activo')).toHaveAccessibleDescription('La moneda sale del activo')
    await completar(usuario, { instrumento: aapld, cantidad: '10', precio: '15,5', comision: '1' })
    expect(screen.getByLabelText('Activo')).toHaveAccessibleDescription('Se opera en dólares')
    expect(screen.getByText('US$ 156,00')).toBeInTheDocument()

    // Una ON cotiza cada 100 de valor nominal: 1.000 a 102,50 son 1.025, más la comisión.
    await completar(usuario, { instrumento: on, cantidad: '1.000', precio: '102,50' })
    expect(screen.getByText('US$ 1.026,00')).toBeInTheDocument()

    // En una venta la comisión se resta.
    await completar(usuario, { tipo: 'VENTA' })
    expect(screen.getByText('US$ 1.024,00')).toBeInTheDocument()

    await completar(usuario, { tipo: 'COMPRA' })
    await usuario.click(guardar())
    await screen.findByRole('link', { name: /^Compra · ONX1D/ })
    expect(await repositorio.listar('operacion')).toEqual([
      expect.objectContaining({ instrumento_id: on.id, moneda: 'USD', cantidad: 1000, precio_unitario: 102.5, comision: 1 }),
    ])
  })

  describe('el activo se elige por su tipo (cambio instrumento-en-la-operacion)', () => {
    const opcionesDe = (etiqueta: string) =>
      within(screen.getByLabelText(etiqueta))
        .getAllByRole('option')
        .map((opcion) => opcion.textContent)

    it('en lugar de Instrumento hay un tipo de activo, con los tipos que tiene la base (C76)', async () => {
      const { repositorio } = await conEjemplo()
      // Un tipo que no está en el código: los tipos son datos (regla 6).
      await repositorio.crear('instrumento', { tipo: 'BONO', ticker: 'BONOEJ', nombre: 'Bono Ejemplo', moneda: 'ARS' })
      const tipos = await repositorio.listar('tipo_instrumento')
      const listar = repositorio.listar.bind(repositorio)
      vi.spyOn(repositorio, 'listar').mockImplementation(((origen: Origen) =>
        origen === 'tipo_instrumento'
          ? Promise.resolve([...tipos, { ...tipos[0]!, codigo: 'BONO', nombre: 'Bono' }])
          : listar(origen)) as Repositorio['listar'])
      abrirApp('/operaciones/nueva', repositorio)

      await screen.findByLabelText('Tipo de activo')
      expect(opcionesDe('Tipo de activo')).toEqual([
        'Elegí el tipo de activo',
        'Acción',
        'Bono',
        'CEDEAR',
        'Cripto',
        'ETF',
        'FCI',
        'ON',
      ])
      expect(screen.queryByLabelText('Instrumento')).not.toBeInTheDocument()
      // Hasta elegir el tipo no hay de dónde elegir el activo.
      expect(screen.queryByLabelText('Activo')).not.toBeInTheDocument()
    })

    it('la lista trae solo los activos del tipo elegido, con su nombre y su moneda (C77)', async () => {
      const { repositorio } = await conEjemplo()
      const { usuario } = abrirApp('/operaciones/nueva', repositorio)

      await usuario.selectOptions(await screen.findByLabelText('Tipo de activo'), 'CEDEAR')
      expect(opcionesDe('Activo').slice(0, 3)).toEqual(['Elegí el activo', 'AAPL · Apple · Pesos', 'AAPLD · Apple · Dólares'])

      await usuario.selectOptions(screen.getByLabelText('Tipo de activo'), 'ON')
      expect(opcionesDe('Activo').slice(0, 2)).toEqual(['Elegí el activo', 'ONX1D · ON Ejemplo · Dólares'])
    })

    it('sin elegir el activo no se guarda y lo pide en su campo', async () => {
      const { repositorio } = await conEjemplo()
      const crear = vi.spyOn(repositorio, 'crear')
      const { usuario } = abrirApp('/operaciones/nueva', repositorio)

      await usuario.selectOptions(await screen.findByLabelText('Tipo de activo'), 'CEDEAR')
      await completar(usuario, { cantidad: '10', precio: '100' })
      await usuario.click(guardar())

      expect(screen.getByLabelText('Activo')).toHaveAccessibleDescription(/Elegí el activo/)
      expect(crear).not.toHaveBeenCalled()
    })

    it('al cambiar el tipo se suelta el activo elegido, y lo demás queda escrito (C79)', async () => {
      const { repositorio, aapl } = await conEjemplo()
      const crear = vi.spyOn(repositorio, 'crear')
      const { usuario } = abrirApp('/operaciones/nueva', repositorio)

      await completar(usuario, { instrumento: aapl, fecha: '2026-03-15', cantidad: '10', precio: '100', comision: '2' })
      expect(screen.getByText('$ 1.002,00')).toBeInTheDocument()

      await usuario.selectOptions(screen.getByLabelText('Tipo de activo'), 'ON')
      expect(screen.getByLabelText('Activo')).toHaveValue('')
      expect(screen.queryByText('$ 1.002,00')).not.toBeInTheDocument()
      expect(screen.getByLabelText('Fecha')).toHaveValue('2026-03-15')
      expect(screen.getByLabelText('Cantidad')).toHaveValue('10')
      expect(screen.getByLabelText('Precio unitario')).toHaveValue('100')
      expect(screen.getByLabelText('Comisión (opcional)')).toHaveValue('2')

      // Volver al tipo anterior no trae de vuelta el activo que se soltó.
      await usuario.selectOptions(screen.getByLabelText('Tipo de activo'), 'CEDEAR')
      expect(screen.getByLabelText('Activo')).toHaveValue('')
      await usuario.click(guardar())
      expect(crear).not.toHaveBeenCalled()
    })
  })

  describe('compra de un activo nuevo (cambio instrumento-en-la-operacion)', () => {
    const escribir = async (usuario: Usuario, etiqueta: string, texto: string) => {
      await usuario.clear(screen.getByLabelText(etiqueta))
      await usuario.type(screen.getByLabelText(etiqueta), texto)
    }

    /** Abre "Nueva operación" y elige "Nuevo" en un tipo que ya tiene activos, o el tipo solo si no tiene. */
    async function conNuevo(tipo: string) {
      const ejemplo = await conEjemplo()
      const conjunto = vi.spyOn(ejemplo.repositorio, 'guardarOperacionConInstrumento')
      const { usuario } = abrirApp('/operaciones/nueva', ejemplo.repositorio)
      await usuario.selectOptions(await screen.findByLabelText('Tipo de activo'), tipo)
      if (screen.queryByLabelText('Activo')) await usuario.selectOptions(screen.getByLabelText('Activo'), 'nuevo')
      return { ...ejemplo, usuario, conjunto }
    }

    it('con "Nuevo" se piden ticker, nombre y moneda, y el total sale en esa moneda (C80)', async () => {
      const { usuario } = await conNuevo('CEDEAR')

      expect(within(screen.getByLabelText('Activo')).getAllByRole('option').at(-1)).toHaveTextContent('Nuevo')
      expect(screen.getByLabelText('Activo')).toHaveAccessibleDescription('Poné sus datos acá abajo. Se guarda junto con la operación')
      expect(screen.getByLabelText('Ticker')).toBeInTheDocument()
      expect(screen.getByLabelText('Nombre')).toBeInTheDocument()
      // El tipo del activo ya se eligió: no hay un segundo campo para elegirlo.
      expect(screen.getAllByRole('combobox', { name: /Tipo/ })).toHaveLength(2)
      expect(screen.getByLabelText('Ratio (opcional)')).toBeInTheDocument()

      await completar(usuario, { cantidad: '10', precio: '15,5' })
      expect(screen.queryByText(/155,00/)).not.toBeInTheDocument()
      await usuario.selectOptions(screen.getByLabelText('Moneda'), 'USD')
      expect(screen.getByText('US$ 155,00')).toBeInTheDocument()
      await usuario.selectOptions(screen.getByLabelText('Moneda'), 'ARS')
      expect(screen.getByText('$ 155,00')).toBeInTheDocument()
    })

    it('un tipo sin activos dibuja los campos directo, sin lista (C78)', async () => {
      await conNuevo('ETF')
      expect(screen.queryByLabelText('Activo')).not.toBeInTheDocument()
      expect(screen.getByLabelText('Ticker')).toBeInTheDocument()
      expect(screen.getByLabelText('Moneda')).toBeInTheDocument()
    })

    it('al guardar quedan el activo y la operación, y el activo dice quién lo cargó (C83, C85)', async () => {
      const { usuario, repositorio, cuenta } = await conNuevo('ETF')

      await escribir(usuario, 'Ticker', 'ejm')
      await escribir(usuario, 'Nombre', 'Fondo Cotizado Ejemplo')
      await usuario.selectOptions(screen.getByLabelText('Moneda'), 'USD')
      await completar(usuario, { fecha: '2026-03-15', cantidad: '10', precio: '15,5', comision: '1' })
      await usuario.click(guardar())

      expect(await screen.findByRole('link', { name: /^Compra · EJM/ })).toHaveTextContent('10 a US$ 15,50')
      const nuevo = (await repositorio.listar('instrumento')).find((i) => i.ticker === 'EJM')
      expect(nuevo).toMatchObject({ tipo: 'ETF', nombre: 'Fondo Cotizado Ejemplo', moneda: 'USD' })
      expect(await repositorio.listar('operacion')).toEqual([
        expect.objectContaining({
          tipo: 'COMPRA',
          cuenta_id: cuenta.id,
          instrumento_id: nuevo!.id,
          fecha: '2026-03-15',
          cantidad: 10,
          precio_unitario: 15.5,
          comision: 1,
          moneda: 'USD',
        }),
      ])

      await irALaTabla(usuario, 'Instrumentos')
      await usuario.click(await screen.findByRole('link', { name: /^EJM/ }))
      expect(await screen.findByText(/^Cargado por Ana el /)).toBeInTheDocument()
    })

    it('una ON nueva sin vencimiento no se envía y lo pide en su campo (C81)', async () => {
      const { usuario, conjunto } = await conNuevo('ON')

      await escribir(usuario, 'Ticker', 'ONEJ2D')
      await escribir(usuario, 'Nombre', 'ON Ejemplo Dos')
      await usuario.selectOptions(screen.getByLabelText('Moneda'), 'USD')
      await completar(usuario, { cantidad: '1.000', precio: '102,50' })
      await usuario.click(guardar())

      expect(screen.getByLabelText('Vencimiento')).toHaveAccessibleDescription('Una ON necesita fecha de vencimiento')
      expect(conjunto).not.toHaveBeenCalled()

      await escribir(usuario, 'Vencimiento', '2029-06-01')
      await usuario.click(guardar())
      await screen.findByRole('link', { name: /^Compra · ONEJ2D/ })
      expect(conjunto).toHaveBeenCalledWith(
        expect.objectContaining({ cantidad: '1000', precio_unitario: '102.50' }),
        expect.objectContaining({ tipo: 'ON', ticker: 'ONEJ2D', vencimiento: '2029-06-01' }),
      )
    })

    it('un CEDEAR nuevo se guarda con su ratio y su subyacente, y un ratio con punto queda marcado (C82)', async () => {
      const { usuario, repositorio, conjunto } = await conNuevo('CEDEAR')

      await escribir(usuario, 'Ticker', 'EJM')
      await escribir(usuario, 'Nombre', 'Empresa Ejemplo')
      await usuario.selectOptions(screen.getByLabelText('Moneda'), 'ARS')
      await escribir(usuario, 'Ratio (opcional)', '20.5')
      await escribir(usuario, 'Subyacente (opcional)', 'ejmus')
      await completar(usuario, { cantidad: '10', precio: '100' })
      await usuario.click(guardar())

      expect(screen.getByLabelText('Ratio (opcional)')).toHaveAccessibleDescription(/Usá coma para los decimales/)
      expect(conjunto).not.toHaveBeenCalled()

      await escribir(usuario, 'Ratio (opcional)', '20,5')
      await usuario.click(guardar())
      await screen.findByRole('link', { name: /^Compra · EJM/ })
      const nuevo = (await repositorio.listar('instrumento')).find((i) => i.ticker === 'EJM')
      expect(await repositorio.listar('instrumento_cedear')).toMatchObject([
        { instrumento_id: nuevo!.id, ratio: 20.5, subyacente: 'EJMUS' },
      ])
    })

    it('si la operación no se puede guardar, sigue lo escrito y no queda el activo (C83)', async () => {
      const { usuario, repositorio } = await conNuevo('ETF')
      const crear = repositorio.crear.bind(repositorio)
      vi.spyOn(repositorio, 'crear').mockImplementation(((tabla: string, datos: never) =>
        tabla === 'operacion'
          ? Promise.reject({ code: '23514', message: 'violates check constraint "operacion_precio_decimales"' })
          : crear(tabla as 'instrumento', datos)) as Repositorio['crear'])

      await escribir(usuario, 'Ticker', 'EJM')
      await escribir(usuario, 'Nombre', 'Fondo Cotizado Ejemplo')
      await usuario.selectOptions(screen.getByLabelText('Moneda'), 'USD')
      await completar(usuario, { cantidad: '10', precio: '15,5' })
      await usuario.click(guardar())

      expect(await screen.findByText('Usá hasta 8 decimales')).toBeInTheDocument()
      expect(screen.getByLabelText('Precio unitario')).toHaveAttribute('aria-invalid', 'true')
      expect(screen.getByRole('heading', { name: 'Nueva operación' })).toBeInTheDocument()
      expect(screen.getByLabelText('Ticker')).toHaveValue('EJM')
      expect(screen.getByLabelText('Nombre')).toHaveValue('Fondo Cotizado Ejemplo')
      expect(screen.queryByText('Guardado')).not.toBeInTheDocument()
      expect((await repositorio.listar('instrumento')).map((i) => i.ticker)).not.toContain('EJM')
    })

    it('un ticker que ya está cargado en esa moneda se avisa y se ofrece para elegirlo (C84)', async () => {
      const { usuario, repositorio, conjunto, aapl } = await conNuevo('ETF')
      const crear = vi.spyOn(repositorio, 'crear')

      // AAPL está cargado como CEDEAR en pesos. Acá se lo quiere cargar de nuevo, como ETF.
      await escribir(usuario, 'Ticker', 'aapl')
      await escribir(usuario, 'Nombre', 'Apple')
      expect(screen.queryByText(/ya está cargado/)).not.toBeInTheDocument()
      await usuario.selectOptions(screen.getByLabelText('Moneda'), 'ARS')
      const aviso = screen.getByText('AAPL en pesos ya está cargado: Apple (CEDEAR).')
      // Va pegado al ticker y la moneda, antes de los datos opcionales, para que se vea al escribirlos.
      expect(screen.getByLabelText('Moneda').compareDocumentPosition(aviso)).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
      expect(screen.getByLabelText('Fecha').compareDocumentPosition(aviso)).toBe(Node.DOCUMENT_POSITION_PRECEDING)

      await completar(usuario, { cantidad: '10', precio: '100' })
      await usuario.click(guardar())
      expect(screen.getByLabelText('Ticker')).toHaveAccessibleDescription(/Ya existe ese ticker en esa moneda/)
      expect(conjunto).not.toHaveBeenCalled()
      expect(crear).not.toHaveBeenCalled()

      await usuario.click(screen.getByRole('button', { name: 'Elegir el que ya está' }))
      expect(screen.getByLabelText('Tipo de activo')).toHaveValue('CEDEAR')
      expect(screen.getByLabelText('Activo')).toHaveValue(aapl.id)
      expect(screen.queryByLabelText('Ticker')).not.toBeInTheDocument()
      expect(screen.getByText('$ 1.000,00')).toBeInTheDocument()

      await usuario.click(guardar())
      await screen.findByRole('link', { name: /^Compra · AAPL/ })
      expect(await repositorio.listar('instrumento')).toHaveLength(3)
      expect(await repositorio.listar('operacion')).toMatchObject([{ instrumento_id: aapl.id, moneda: 'ARS' }])
    })

    it('el mismo ticker en la otra moneda es otro activo: no avisa y se guarda (C8)', async () => {
      const { usuario, repositorio } = await conNuevo('CEDEAR')

      await escribir(usuario, 'Ticker', 'AAPL')
      await escribir(usuario, 'Nombre', 'Apple')
      await usuario.selectOptions(screen.getByLabelText('Moneda'), 'USD')
      expect(screen.queryByText(/ya está cargado/)).not.toBeInTheDocument()

      await completar(usuario, { cantidad: '10', precio: '15' })
      await usuario.click(guardar())
      await screen.findByRole('link', { name: /^Compra · AAPL/ })
      expect((await repositorio.listar('instrumento')).filter((i) => i.ticker === 'AAPL')).toHaveLength(2)
    })

    it('si se pasa de "Nuevo" a un activo ya cargado, lo escrito del activo no se guarda', async () => {
      const { usuario, repositorio, conjunto, aapl } = await conNuevo('CEDEAR')

      await escribir(usuario, 'Ticker', 'EJM')
      await completar(usuario, { instrumento: aapl, cantidad: '10', precio: '100' })
      expect(screen.queryByLabelText('Ticker')).not.toBeInTheDocument()
      await usuario.click(guardar())

      await screen.findByRole('link', { name: /^Compra · AAPL/ })
      expect(conjunto).not.toHaveBeenCalled()
      expect(await repositorio.listar('instrumento')).toHaveLength(3)
    })
  })

  describe('venta y edición no cargan activos nuevos (cambio instrumento-en-la-operacion)', () => {
    const opcionesDeActivo = () =>
      within(screen.getByLabelText('Activo'))
        .getAllByRole('option')
        .map((opcion) => opcion.textContent)

    it('en una venta la lista no ofrece "Nuevo" (C86)', async () => {
      const { repositorio } = await conEjemplo()
      const { usuario } = abrirApp('/operaciones/nueva', repositorio)

      await completar(usuario, { tipo: 'VENTA' })
      await usuario.selectOptions(screen.getByLabelText('Tipo de activo'), 'CEDEAR')
      expect(opcionesDeActivo()).toEqual(['Elegí el activo', 'AAPL · Apple · Pesos', 'AAPLD · Apple · Dólares'])

      await completar(usuario, { tipo: 'COMPRA' })
      expect(opcionesDeActivo().at(-1)).toBe('Nuevo')
    })

    it('en una venta, un tipo sin activos dice que no hay nada para vender y no se guarda (C86)', async () => {
      const { repositorio } = await conEjemplo()
      const conjunto = vi.spyOn(repositorio, 'guardarOperacionConInstrumento')
      const { usuario } = abrirApp('/operaciones/nueva', repositorio)

      await completar(usuario, { tipo: 'VENTA', cantidad: '10', precio: '100' })
      await usuario.selectOptions(screen.getByLabelText('Tipo de activo'), 'ETF')
      expect(screen.getByLabelText('Tipo de activo')).toHaveAccessibleDescription('No hay activos de tipo ETF cargados para vender')
      expect(screen.queryByLabelText('Ticker')).not.toBeInTheDocument()
      expect(screen.queryByLabelText('Activo')).not.toBeInTheDocument()

      await usuario.click(guardar())
      expect(screen.getByLabelText('Tipo de activo')).toHaveAttribute('aria-invalid', 'true')
      expect(conjunto).not.toHaveBeenCalled()

      // En una compra, ese mismo tipo pide los datos del activo nuevo.
      await completar(usuario, { tipo: 'COMPRA' })
      expect(screen.getByLabelText('Ticker')).toBeInTheDocument()
    })

    it('al pasar de compra a venta con "Nuevo" elegido, la elección se suelta (C86)', async () => {
      const { repositorio } = await conEjemplo()
      const { usuario } = abrirApp('/operaciones/nueva', repositorio)

      await usuario.selectOptions(await screen.findByLabelText('Tipo de activo'), 'CEDEAR')
      await usuario.selectOptions(screen.getByLabelText('Activo'), 'nuevo')
      expect(screen.getByLabelText('Ticker')).toBeInTheDocument()

      await completar(usuario, { tipo: 'VENTA' })
      expect(screen.queryByLabelText('Ticker')).not.toBeInTheDocument()
      expect(screen.getByLabelText('Activo')).toHaveValue('')

      // Volver a compra no trae de vuelta el "Nuevo" que se soltó.
      await completar(usuario, { tipo: 'COMPRA' })
      expect(screen.getByLabelText('Activo')).toHaveValue('')
    })

    it('al pasar de compra a venta, un activo ya cargado sigue elegido', async () => {
      const { repositorio, aapl } = await conEjemplo()
      const { usuario } = abrirApp('/operaciones/nueva', repositorio)

      await completar(usuario, { instrumento: aapl })
      await completar(usuario, { tipo: 'VENTA' })
      expect(screen.getByLabelText('Activo')).toHaveValue(aapl.id)
    })

    it('al editar, el tipo de activo y el activo llegan elegidos, sin "Nuevo", y se puede cambiar a otro (C87)', async () => {
      const { repositorio, compra, aapl, on } = await conUnaCompra()
      const conjunto = vi.spyOn(repositorio, 'guardarOperacionConInstrumento')
      const { usuario } = abrirApp(`/operaciones/${compra.id}`, repositorio)

      expect(await screen.findByLabelText('Tipo de activo')).toHaveValue('CEDEAR')
      expect(screen.getByLabelText('Activo')).toHaveValue(aapl.id)
      expect(opcionesDeActivo()).toEqual(['Elegí el activo', 'AAPL · Apple · Pesos', 'AAPLD · Apple · Dólares'])

      // Un tipo sin activos no dibuja los campos de uno nuevo.
      await usuario.selectOptions(screen.getByLabelText('Tipo de activo'), 'ETF')
      expect(screen.queryByLabelText('Ticker')).not.toBeInTheDocument()
      await usuario.click(guardar())
      expect(screen.getByLabelText('Tipo de activo')).toHaveAttribute('aria-invalid', 'true')

      await completar(usuario, { instrumento: on })
      await usuario.click(guardar())
      await screen.findByRole('link', { name: /^Compra · ONX1D/ })
      expect(await repositorio.obtener('operacion', compra.id)).toMatchObject({ instrumento_id: on.id, moneda: 'USD' })
      expect(conjunto).not.toHaveBeenCalled()
    })
  })

  describe('casos de la revisión de código (cambio instrumento-en-la-operacion)', () => {
    const rechazoDeLaBase = (restriccion: string, tabla = 'operacion') => ({
      code: '23503',
      message: `insert or update on table "${tabla}" violates foreign key constraint "${restriccion}"`,
    })

    it('con un activo ya cargado, un error de la base sobre la moneda se ve, aunque la moneda no tenga campo', async () => {
      const { repositorio, aapl } = await conEjemplo()
      vi.spyOn(repositorio, 'crear').mockRejectedValueOnce(rechazoDeLaBase('operacion_moneda_instrumento_fk'))
      const { usuario } = abrirApp('/operaciones/nueva', repositorio)

      await completar(usuario, { instrumento: aapl, cantidad: '10', precio: '100' })
      await usuario.click(guardar())

      expect(await screen.findByRole('alert')).toHaveTextContent('La moneda tiene que ser la del instrumento')
      expect(screen.queryByLabelText('Moneda')).not.toBeInTheDocument()
    })

    it('si borran el activo elegido mientras se carga, lo dice en su campo y no pasa a pedir uno nuevo', async () => {
      const { repositorio, on } = await conEjemplo()
      vi.spyOn(repositorio, 'crear').mockImplementationOnce(async () => {
        // Otra persona lo borró: la base rechaza la operación y al refrescar ya no está.
        await repositorio.borrar('instrumento', on.id)
        throw rechazoDeLaBase('operacion_instrumento_fk')
      })
      const { usuario } = abrirApp('/operaciones/nueva', repositorio)

      await completar(usuario, { instrumento: on, cantidad: '1.000', precio: '102,50' })
      await usuario.click(guardar())

      expect(await screen.findByText(/El instrumento elegido ya no existe/)).toBeInTheDocument()
      expect(screen.getByLabelText('Activo')).toHaveAttribute('aria-invalid', 'true')
      expect(screen.queryByLabelText('Ticker')).not.toBeInTheDocument()
    })

    it('al cambiar el tipo de activo, lo escrito para el activo nuevo se borra (C79)', async () => {
      const { repositorio } = await conEjemplo()
      const { usuario } = abrirApp('/operaciones/nueva', repositorio)

      await usuario.selectOptions(await screen.findByLabelText('Tipo de activo'), 'CEDEAR')
      await usuario.selectOptions(screen.getByLabelText('Activo'), 'nuevo')
      await usuario.type(screen.getByLabelText('Ticker'), 'EJM')
      await usuario.type(screen.getByLabelText('Nombre'), 'Empresa Ejemplo')
      await usuario.selectOptions(screen.getByLabelText('Moneda'), 'USD')
      await usuario.type(screen.getByLabelText('Ratio (opcional)'), '20')

      // ETF no tiene activos: los campos del nuevo aparecen directo, vacíos.
      await usuario.selectOptions(screen.getByLabelText('Tipo de activo'), 'ETF')
      expect(screen.getByLabelText('Ticker')).toHaveValue('')
      expect(screen.getByLabelText('Nombre')).toHaveValue('')
      expect(screen.getByLabelText('Moneda')).toHaveValue('')

      await usuario.selectOptions(screen.getByLabelText('Tipo de activo'), 'CEDEAR')
      await usuario.selectOptions(screen.getByLabelText('Activo'), 'nuevo')
      expect(screen.getByLabelText('Ratio (opcional)')).toHaveValue('')
    })

    it('al editar, un activo que no es del tipo elegido no se guarda', async () => {
      const { repositorio, compra, on } = await conUnaCompra()
      const editar = vi.spyOn(repositorio, 'editar')
      // Un borrador de antes de este cambio: tiene el activo, pero no su tipo.
      localStorage.setItem(`lemonhouse:borrador:operacion-${compra.id}`, JSON.stringify({ instrumento_id: on.id }))
      const { usuario } = abrirApp(`/operaciones/${compra.id}`, repositorio)

      expect(await screen.findByLabelText('Tipo de activo')).toHaveValue('CEDEAR')
      await usuario.click(guardar())

      expect(screen.getByLabelText('Activo')).toHaveAccessibleDescription(/Elegí el activo/)
      expect(editar).not.toHaveBeenCalled()
    })

    it('un error de la base sobre el tipo del activo nuevo marca "Tipo de activo", no compra o venta', async () => {
      const { repositorio } = await conEjemplo()
      vi.spyOn(repositorio, 'guardarOperacionConInstrumento').mockRejectedValueOnce(
        rechazoDeLaBase('instrumento_tipo_fk', 'instrumento'),
      )
      const { usuario } = abrirApp('/operaciones/nueva', repositorio)

      await usuario.selectOptions(await screen.findByLabelText('Tipo de activo'), 'ETF')
      await usuario.type(screen.getByLabelText('Ticker'), 'EJM')
      await usuario.type(screen.getByLabelText('Nombre'), 'Fondo Cotizado Ejemplo')
      await usuario.selectOptions(screen.getByLabelText('Moneda'), 'USD')
      await completar(usuario, { cantidad: '10', precio: '15' })
      await usuario.click(guardar())

      expect(await screen.findByText('El tipo de instrumento elegido no existe')).toBeInTheDocument()
      expect(screen.getByLabelText('Tipo de activo')).toHaveAttribute('aria-invalid', 'true')
      expect(screen.getByLabelText('Tipo')).not.toHaveAttribute('aria-invalid')
    })
  })

  it('una venta rechazada dice cuánto tiene la cuenta y el formulario no se cierra (C14)', async () => {
    const { repositorio, aapl } = await conUnaCompra()
    vi.spyOn(repositorio, 'crear').mockRejectedValueOnce({
      code: 'LH001',
      message: 'La cuenta solo tiene 10 AAPL al 20/03/2026 y la venta es de 15',
      details: JSON.stringify({ operacion_id: 'x', fecha: '2026-03-20', cantidad: 15, disponible: 10, ticker: 'AAPL' }),
    })
    const { usuario } = abrirApp('/operaciones/nueva', repositorio)

    await completar(usuario, { tipo: 'VENTA', instrumento: aapl, fecha: '2026-03-20', cantidad: '15', precio: '120' })
    await usuario.click(guardar())

    expect(await screen.findByText('La cuenta solo tiene 10 AAPL al 20/03/2026 y la venta es de 15')).toBeInTheDocument()
    expect(screen.getByLabelText('Cantidad')).toHaveAttribute('aria-invalid', 'true')
    expect(screen.getByLabelText('Cantidad')).toHaveValue('15')
    expect(screen.getByRole('heading', { name: 'Nueva operación' })).toBeInTheDocument()
    expect(screen.queryByText('Guardado')).not.toBeInTheDocument()
    expect(await repositorio.listar('operacion')).toHaveLength(1)
  })

  it('una fecha futura pide confirmar dentro de la pantalla', async () => {
    const { repositorio, aapl } = await conEjemplo()
    const crear = vi.spyOn(repositorio, 'crear')
    const { usuario } = abrirApp('/operaciones/nueva', repositorio)

    await completar(usuario, { instrumento: aapl, fecha: '2099-01-15', cantidad: '10', precio: '100' })
    await usuario.click(guardar())

    expect(screen.getByRole('alertdialog')).toHaveTextContent('La fecha 15/01/2099 es posterior a hoy.')
    expect(crear).not.toHaveBeenCalled()

    await usuario.click(screen.getByRole('button', { name: 'Guardar igual' }))
    expect(await screen.findByRole('link', { name: /^Compra · AAPL/ })).toHaveTextContent('15/01/2099')
  })

  it('la lista muestra cada operación con su cuenta, de la más nueva a la más vieja', async () => {
    const { repositorio, cuenta, aapl, aapld } = await conUnaCompra()
    const conCuenta = { cuenta_id: cuenta.id }
    await repositorio.crear('operacion', {
      ...conCuenta,
      instrumento_id: aapld.id,
      tipo: 'COMPRA',
      fecha: '2026-04-02',
      cantidad: '20',
      precio_unitario: '15.5',
      moneda: 'USD',
    })
    // El mismo día que la compra, cargada después: va antes en la lista.
    await repositorio.crear('operacion', {
      ...conCuenta,
      instrumento_id: aapl.id,
      tipo: 'VENTA',
      fecha: '2026-03-15',
      cantidad: '4',
      precio_unitario: '120',
      moneda: 'ARS',
    })
    abrirApp('/operaciones', repositorio)

    await screen.findAllByRole('link', { name: /^Compra · AAPLD/ })
    const [primera, segunda, tercera] = tarjetas()
    expect(primera).toHaveTextContent(/^Compra · AAPLD/)
    expect(primera).toHaveTextContent('20 a US$ 15,50')
    expect(primera).toHaveTextContent('02/04/2026')
    expect(primera).toHaveTextContent('Banco Uno · Caja de ahorro (de Ana)')
    expect(segunda).toHaveTextContent(/^Venta · AAPL/)
    expect(segunda).toHaveTextContent('4 a $ 120,00')
    expect(tercera).toHaveTextContent(/^Compra · AAPL/)
  })

  it('se edita con los números en formato argentino, y el detalle dice quién la cargó (C27)', async () => {
    const { repositorio, compra } = await conUnaCompra()
    await repositorio.editar('operacion', compra.id, { cantidad: '1234.5', comision: '2.5' })
    const { usuario } = abrirApp(`/operaciones/${compra.id}`, repositorio)

    expect(await screen.findByText(/^Cargado por Ana el /)).toBeInTheDocument()
    expect(screen.getByLabelText('Cantidad')).toHaveValue('1.234,5')
    expect(screen.getByLabelText('Precio unitario')).toHaveValue('100')
    expect(screen.getByLabelText('Comisión (opcional)')).toHaveValue('2,5')

    await completar(usuario, { precio: '110,25' })
    await usuario.click(guardar())

    expect(await screen.findByRole('link', { name: /^Compra · AAPL/ })).toHaveTextContent('1.234,5 a $ 110,25')
    expect((await repositorio.listar('operacion'))[0]).toMatchObject({ cantidad: 1234.5, precio_unitario: 110.25, comision: 2.5 })
  })

  it('Inversiones muestra, por cuenta, la cantidad y el costo de cada instrumento (C12, C135)', async () => {
    const { repositorio, beto, billetera, cuenta, aapl, aapld, on } = await conEjemplo()
    const otra = await repositorio.crear('cuenta', { persona_id: beto.id, tipo_cuenta_id: billetera.id, entidad: 'Billetera Dos' })
    const fila = (de: Fila<'cuenta'>, instrumento: Fila<'instrumento'>, cantidad: number, costo: number) => ({
      cuenta_id: de.id,
      persona_id: de.persona_id,
      instrumento_id: instrumento.id,
      moneda: instrumento.moneda,
      cantidad,
      costo,
      ...SIN_PRECIO,
    })
    conPosicion(repositorio, async () => [fila(cuenta, aapl, 15, 2250), fila(cuenta, aapld, 20, 311), fila(otra, on, 1000, 1027)])
    const { usuario } = abrirApp(`/inversiones?cuenta=${cuenta.id}`, repositorio)

    const aaplEnLaCuenta = await cuentaEnInversiones(usuario, 'AAPL')
    expect(within(aaplEnLaCuenta).getByText('15')).toBeInTheDocument()
    expect(within(aaplEnLaCuenta).getByText('$ 2.250,00')).toBeInTheDocument()
    const aapldEnLaCuenta = await cuentaEnInversiones(usuario, 'AAPLD')
    expect(within(aapldEnLaCuenta).getByText('20')).toBeInTheDocument()
    expect(within(aapldEnLaCuenta).getByText('US$ 311,00')).toBeInTheDocument()
    // La ON es de otra cuenta: con el filtro de esta cuenta no aparece.
    expect(screen.queryByRole('button', { name: 'Ver el detalle de ONX1D' })).not.toBeInTheDocument()
  })

  it('cargar una operación desde la cuenta la deja elegida, aunque haya otras (C138)', async () => {
    const { repositorio, beto, billetera, cuenta } = await conEjemplo()
    await repositorio.crear('cuenta', { persona_id: beto.id, tipo_cuenta_id: billetera.id, entidad: 'Billetera Dos' })
    const { usuario } = abrirApp(`/cuentas/${cuenta.id}`, repositorio)

    await usuario.click(await screen.findByRole('link', { name: 'Nueva operación' }))
    expect(await screen.findByLabelText('Cuenta')).toHaveValue(cuenta.id)
  })

  // Desde el cambio menú e Inversiones, la posición de cada cuenta se ve en el
  // detalle de Inversiones (C136).
  describe('valor actual de la posición en cada cuenta (C136)', () => {
    async function conValores() {
      const ejemplo = await conEjemplo()
      const { repositorio, cuenta, aapl, aapld } = ejemplo
      const fondo = await repositorio.crear('instrumento', { tipo: 'FCI', ticker: 'FONDO', nombre: 'Fondo Ejemplo', moneda: 'ARS' })
      const base = { cuenta_id: cuenta.id, persona_id: cuenta.persona_id, cantidad: 15, costo: 247702.5, ...SIN_PRECIO }
      conPosicion(repositorio, async () => [
        {
          ...base,
          instrumento_id: aapl.id,
          moneda: 'ARS',
          fecha_valor: '2026-11-02',
          valor: 345000,
          rendimiento: 97297.5,
          rendimiento_pct: 0.3928,
        },
        { ...base, instrumento_id: aapld.id, moneda: 'USD' },
        { ...base, instrumento_id: fondo.id, moneda: 'ARS', sin_codigo_cafci: true },
      ])
      const { usuario } = abrirApp('/inversiones', repositorio)
      return { usuario, fondo }
    }

    it('cada cuenta muestra su valor con la fecha del valor (C34)', async () => {
      const { usuario } = await conValores()
      const enLaCuenta = await cuentaEnInversiones(usuario, 'AAPL')
      expect(within(enLaCuenta).getByText('$ 345.000,00')).toBeInTheDocument()
      expect(within(enLaCuenta).getByText(/Valor al 02\/11/)).toBeInTheDocument()
    })

    it('una cuenta sin precio dice "Sin precio" y sigue mostrando su costo (C37)', async () => {
      const { usuario } = await conValores()
      const enLaCuenta = await cuentaEnInversiones(usuario, 'AAPLD')
      expect(within(enLaCuenta).getAllByText('Sin precio').length).toBeGreaterThan(0)
      expect(within(enLaCuenta).getByText('US$ 247.702,50')).toBeInTheDocument()
      expect(within(enLaCuenta).queryByText(/US\$ 0,00/)).not.toBeInTheDocument()
    })

    it('un FCI sin código CAFCI lo dice en la cuenta y lleva al instrumento para cargarlo (C39)', async () => {
      const { usuario, fondo } = await conValores()
      const enlace = within(await cuentaEnInversiones(usuario, 'FONDO')).getByRole('link', { name: 'Falta el código CAFCI' })
      expect(enlace).toHaveAttribute('href', `/instrumentos/${fondo.id}`)
    })

    it('muestra el rendimiento en monto y porcentaje, y no lo muestra sin precio (C42)', async () => {
      const { usuario } = await conValores()
      expect(within(await cuentaEnInversiones(usuario, 'AAPL')).getByText('+$ 97.297,50 (+39,3%)')).toHaveClass('rendimiento-gana')
      expect(within(await cuentaEnInversiones(usuario, 'AAPLD')).queryByText(/%/)).not.toBeInTheDocument()
    })
  })

  it('después de editar o borrar una operación, Inversiones cambia (C13)', async () => {
    const { repositorio, ana } = await conUnaCompra()
    // Para la pantalla alcanza con una cuenta simple: cada compra es una fila.
    conPosicion(repositorio, async () =>
      (await repositorio.listar('operacion')).map((operacion) => ({
        cuenta_id: operacion.cuenta_id,
        persona_id: ana.id,
        instrumento_id: operacion.instrumento_id,
        moneda: operacion.moneda,
        cantidad: operacion.cantidad,
        costo: operacion.cantidad * operacion.precio_unitario + operacion.comision,
        ...SIN_PRECIO,
      })),
    )
    const { usuario } = abrirApp('/cuentas', repositorio)
    await screen.findByRole('navigation', { name: 'Secciones' })
    // Desde la cuenta se llega a sus inversiones (C138).
    const abrirLaCuenta = async () => {
      await irALaTabla(usuario, 'Cuentas')
      await usuario.click(await screen.findByRole('link', { name: /Banco Uno/ }))
      await usuario.click(await screen.findByRole('link', { name: 'Ver sus inversiones' }))
    }
    const abrirLaCompra = async () => {
      await usuario.click(menu().getByRole('link', { name: 'Operaciones' }))
      await usuario.click(await screen.findByRole('link', { name: /^Compra · AAPL/ }))
    }

    await abrirLaCuenta()
    expect(within(await cuentaEnInversiones(usuario, 'AAPL')).getByText('$ 1.000,00')).toBeInTheDocument()

    await abrirLaCompra()
    await completar(usuario, { cantidad: '12' })
    await usuario.click(guardar())
    await screen.findByRole('link', { name: /^Compra · AAPL/ })

    await abrirLaCuenta()
    const despues = await cuentaEnInversiones(usuario, 'AAPL')
    expect(within(despues).getByText('$ 1.200,00')).toBeInTheDocument()
    expect(within(despues).getByText('12')).toBeInTheDocument()

    await abrirLaCompra()
    await usuario.click(await screen.findByRole('button', { name: 'Borrar' }))
    await usuario.click(screen.getByRole('button', { name: 'Sí, borrar' }))
    expect(await screen.findByText('Todavía no hay operaciones cargadas.')).toBeInTheDocument()

    await abrirLaCuenta()
    expect(await screen.findByText('Sin inversiones en Banco Uno · Caja de ahorro.')).toBeInTheDocument()
  })

  it('sin cuentas, pide cargar una antes', async () => {
    abrirApp('/operaciones/nueva')
    expect(await screen.findByText(/primero cargá la cuenta/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Nueva cuenta' })).toHaveAttribute('href', '/cuentas/nueva')
    expect(screen.queryByText(/primero cargá el instrumento/)).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Guardar' })).not.toBeInTheDocument()
  })

  it('con cuentas y sin ningún activo se ve el formulario, y la primera compra carga el suyo (C89)', async () => {
    const repositorio = crearRepositorioFalso({ tipo_instrumento: TIPOS_DE_INSTRUMENTO, tipo_operacion: TIPOS_DE_OPERACION })
    await cargarEjemplo(repositorio)
    const { usuario } = abrirApp('/operaciones/nueva', repositorio)

    expect(await screen.findByRole('button', { name: 'Guardar' })).toBeInTheDocument()
    expect(screen.queryByText(/primero cargá/)).not.toBeInTheDocument()
    await usuario.selectOptions(screen.getByLabelText('Tipo de activo'), 'ACCION')
    expect(screen.getByLabelText('Ticker')).toBeInTheDocument()
  })

  it('si la operación ya no existe, lo dice', async () => {
    abrirApp('/operaciones/no-existe')
    expect(await screen.findByRole('alert')).toHaveTextContent('No se encontró. Puede que alguien lo haya borrado')
  })

  it('el detalle la busca por su id, aunque la lista no la traiga', async () => {
    // La base devuelve hasta 1.000 filas por pedido: pasado eso, la lista puede no incluirla.
    const { repositorio, compra } = await conUnaCompra()
    const listar = repositorio.listar.bind(repositorio)
    vi.spyOn(repositorio, 'listar').mockImplementation(((origen: Origen) =>
      origen === 'operacion' ? Promise.resolve([]) : listar(origen)) as Repositorio['listar'])
    abrirApp(`/operaciones/${compra.id}`, repositorio)

    expect(await screen.findByLabelText('Cantidad')).toHaveValue('10')
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })
})

describe('el mercado de un activo nuevo (cambio precio de USA y cripto)', () => {
  async function abrirNueva() {
    const repositorio = crearRepositorioFalso({
      tipo_instrumento: TIPOS_DE_INSTRUMENTO,
      tipo_operacion: TIPOS_DE_OPERACION,
      mercado: MERCADOS,
      tipo_mercado: TIPOS_DE_MERCADO,
    })
    const ejemplo = await cargarEjemplo(repositorio)
    const { usuario } = abrirApp('/operaciones/nueva', repositorio)
    const elegirTipo = async (tipo: string) => usuario.selectOptions(await screen.findByLabelText('Tipo de activo'), tipo)
    const cargar = async (ticker: string) => {
      await usuario.type(screen.getByLabelText('Ticker'), ticker)
      await usuario.type(screen.getByLabelText('Nombre'), 'Ejemplo')
      await completar(usuario, { cantidad: '2', precio: '250' })
      await usuario.click(guardar())
    }
    return { repositorio, usuario, elegirTipo, cargar, ...ejemplo }
  }
  const mercado = () => screen.getByLabelText('Mercado') as HTMLSelectElement
  const moneda = () => screen.getByLabelText('Moneda') as HTMLSelectElement
  const guardado = async (repositorio: Repositorio, ticker: string) => {
    await screen.findByRole('link', { name: new RegExp(`^Compra · ${ticker}`) })
    return (await repositorio.listar('instrumento')).find((i) => i.ticker === ticker)
  }

  it('una acción nueva pide el mercado, que arranca en Argentina, y un ETF arranca en USA (C161)', async () => {
    const { elegirTipo } = await abrirNueva()
    await elegirTipo('ACCION')
    expect(mercado().value).toBe('ARG')
    expect(within(mercado()).getAllByRole('option').map((o) => o.textContent)).toEqual(['Elegí el mercado', 'Argentina', 'USA'])
    await elegirTipo('ETF')
    expect(mercado().value).toBe('USA')
  })

  it.each(['CEDEAR', 'ON', 'FCI', 'CRIPTO'])('un %s nuevo no pregunta el mercado (C162)', async (tipo) => {
    const { elegirTipo } = await abrirNueva()
    await elegirTipo(tipo)
    expect(screen.getByLabelText('Ticker')).toBeInTheDocument()
    expect(screen.queryByLabelText('Mercado')).not.toBeInTheDocument()
  })

  it('con USA la moneda queda en dólares y no se puede cambiar, y se guarda en USA y en USD (C161, regla 2)', async () => {
    const { usuario, elegirTipo, cargar, repositorio } = await abrirNueva()
    await elegirTipo('ACCION')
    await usuario.selectOptions(moneda(), 'ARS')
    await usuario.selectOptions(mercado(), 'USA')
    expect(moneda().value).toBe('USD')
    expect(moneda()).toBeDisabled()
    // Volver a Argentina habilita la moneda sin borrar lo elegido.
    await usuario.selectOptions(mercado(), 'ARG')
    expect(moneda()).toBeEnabled()
    expect(moneda().value).toBe('USD')
    await usuario.selectOptions(mercado(), 'USA')
    await cargar('CRM')
    expect(await guardado(repositorio, 'CRM')).toMatchObject({ tipo: 'ACCION', mercado: 'USA', moneda: 'USD' })
  })

  it('una cripto nueva queda en dólares y no se puede cambiar, y se guarda en Cripto y en USD (C162, regla 2)', async () => {
    const { elegirTipo, cargar, repositorio } = await abrirNueva()
    await elegirTipo('CRIPTO')
    expect(moneda().value).toBe('USD')
    expect(moneda()).toBeDisabled()
    await cargar('BTC')
    expect(await guardado(repositorio, 'BTC')).toMatchObject({ tipo: 'CRIPTO', mercado: 'CRIPTO', moneda: 'USD' })
  })

  it('una acción argentina se guarda en Argentina, con la moneda elegida', async () => {
    const { usuario, elegirTipo, cargar, repositorio } = await abrirNueva()
    await elegirTipo('ACCION')
    await usuario.selectOptions(moneda(), 'ARS')
    await cargar('GGAL')
    expect(await guardado(repositorio, 'GGAL')).toMatchObject({ mercado: 'ARG', moneda: 'ARS' })
  })

  it('un error de la base sobre el mercado marca el campo (C163)', async () => {
    const { repositorio, usuario, elegirTipo, cargar } = await abrirNueva()
    vi.spyOn(repositorio, 'guardarOperacionConInstrumento').mockRejectedValueOnce({
      code: '23503',
      message: 'insert or update on table "instrumento" violates foreign key constraint "instrumento_tipo_mercado_fk"',
    })
    await elegirTipo('ACCION')
    await usuario.selectOptions(moneda(), 'USD')
    await cargar('CRM')
    expect(await screen.findByText('Ese mercado no corresponde a este tipo de instrumento')).toBeInTheDocument()
    expect(mercado()).toHaveAttribute('aria-invalid', 'true')
  })
})

describe('el mercado de un activo nuevo, revisión de código (cambio precio de USA y cripto)', () => {
  async function abrirNueva() {
    const repositorio = crearRepositorioFalso({
      tipo_instrumento: TIPOS_DE_INSTRUMENTO,
      tipo_operacion: TIPOS_DE_OPERACION,
      mercado: MERCADOS,
      tipo_mercado: TIPOS_DE_MERCADO,
    })
    await cargarEjemplo(repositorio)
    await repositorio.crear('instrumento', { tipo: 'CRIPTO', ticker: 'BTC', nombre: 'Bitcoin', moneda: 'USD' })
    const conjunto = vi.spyOn(repositorio, 'guardarOperacionConInstrumento')
    const { usuario } = abrirApp('/operaciones/nueva', repositorio)
    return { repositorio, usuario, conjunto }
  }

  it('sin mercado elegido no se guarda y lo pide en su campo', async () => {
    const { usuario, conjunto } = await abrirNueva()
    await usuario.selectOptions(await screen.findByLabelText('Tipo de activo'), 'ETF')
    await usuario.selectOptions(screen.getByLabelText('Mercado'), '')
    await usuario.selectOptions(screen.getByLabelText('Moneda'), 'ARS')
    await usuario.type(screen.getByLabelText('Ticker'), 'EJM')
    await usuario.type(screen.getByLabelText('Nombre'), 'Ejemplo')
    await completar(usuario, { cantidad: '1', precio: '10' })
    await usuario.click(guardar())
    expect(screen.getByLabelText('Mercado')).toHaveAttribute('aria-invalid', 'true')
    expect(screen.getByLabelText('Mercado')).toHaveAccessibleDescription(/Elegí el mercado/)
    expect(conjunto).not.toHaveBeenCalled()
  })

  it('una cripto sigue en dólares después de "Elegir el que ya está" y volver a "Nuevo"', async () => {
    const { usuario } = await abrirNueva()
    await usuario.selectOptions(await screen.findByLabelText('Tipo de activo'), 'CRIPTO')
    await usuario.selectOptions(screen.getByLabelText('Activo'), 'nuevo')
    await usuario.type(screen.getByLabelText('Ticker'), 'BTC')
    await usuario.click(await screen.findByRole('button', { name: 'Elegir el que ya está' }))
    await usuario.selectOptions(screen.getByLabelText('Activo'), 'nuevo')
    expect(screen.getByLabelText('Moneda')).toHaveValue('USD')
    expect(screen.getByLabelText('Moneda')).toBeDisabled()
  })
})

describe('filtros de operaciones (C15)', () => {
  /** Ana compró AAPL y AAPLD en su cuenta. Beto compró AAPL y la ON en la suya. */
  async function conVariasOperaciones() {
    const ejemplo = await conEjemplo()
    const { repositorio, beto, billetera, cuenta, aapl, aapld, on } = ejemplo
    const deBeto = await repositorio.crear('cuenta', { persona_id: beto.id, tipo_cuenta_id: billetera.id, entidad: 'Billetera Dos' })
    const compra = (cuentaId: string, instrumento: Fila<'instrumento'>, fecha: string) =>
      repositorio.crear('operacion', {
        cuenta_id: cuentaId,
        instrumento_id: instrumento.id,
        tipo: 'COMPRA',
        fecha,
        cantidad: '1',
        precio_unitario: '10',
        moneda: instrumento.moneda,
      })
    await compra(cuenta.id, aapl, '2026-03-01')
    await compra(cuenta.id, aapld, '2026-03-02')
    await compra(deBeto.id, aapl, '2026-03-03')
    await compra(deBeto.id, on, '2026-03-04')
    return { ...ejemplo, deBeto }
  }

  const titulos = () => tarjetas().map((tarjeta) => tarjeta.querySelector('.tarjeta-titulo')?.textContent)

  it('filtrar por persona, por cuenta o por instrumento deja solo esas operaciones', async () => {
    const { repositorio, beto, cuenta, aapl, on } = await conVariasOperaciones()
    const { usuario } = abrirApp('/operaciones', repositorio)

    await screen.findByRole('link', { name: /^Compra · ONX1D/ })
    expect(titulos()).toEqual(['Compra · ONX1D', 'Compra · AAPL', 'Compra · AAPLD', 'Compra · AAPL'])

    await usuario.selectOptions(screen.getByLabelText('Persona'), beto.id)
    expect(titulos()).toEqual(['Compra · ONX1D', 'Compra · AAPL'])
    // Con una persona elegida, solo se ofrecen sus cuentas.
    expect(within(screen.getByLabelText('Cuenta')).getAllByRole('option').map((o) => o.textContent)).toEqual([
      'Todas',
      'Billetera Dos (de Beto)',
    ])

    await usuario.selectOptions(screen.getByLabelText('Instrumento'), aapl.id)
    expect(titulos()).toEqual(['Compra · AAPL'])
    expect(tarjetas()[0]).toHaveTextContent('Billetera Dos (de Beto)')

    await usuario.click(screen.getByRole('button', { name: 'Sacar los filtros' }))
    expect(titulos()).toHaveLength(4)

    await usuario.selectOptions(screen.getByLabelText('Cuenta'), cuenta.id)
    expect(titulos()).toEqual(['Compra · AAPLD', 'Compra · AAPL'])

    await usuario.selectOptions(screen.getByLabelText('Instrumento'), on.id)
    expect(screen.getByText('No hay operaciones con estos filtros.')).toBeInTheDocument()
  })

  it('los filtros quedan en la dirección', async () => {
    const { repositorio, deBeto } = await conVariasOperaciones()
    abrirApp(`/operaciones?cuenta=${deBeto.id}`, repositorio)

    await screen.findByRole('link', { name: /^Compra · ONX1D/ })
    expect(titulos()).toEqual(['Compra · ONX1D', 'Compra · AAPL'])
    expect(screen.getByLabelText('Cuenta')).toHaveValue(deBeto.id)
  })

  it('desde cada cuenta del detalle de Inversiones se ven sus operaciones de ese instrumento (C129)', async () => {
    const { repositorio, cuenta, aapl } = await conVariasOperaciones()
    conPosicion(repositorio, async () => [
      {
        cuenta_id: cuenta.id,
        persona_id: cuenta.persona_id,
        instrumento_id: aapl.id,
        moneda: 'ARS',
        cantidad: 1,
        costo: 10,
        ...SIN_PRECIO,
      },
    ])
    const { usuario } = abrirApp('/inversiones', repositorio)

    const enLaCuenta = await cuentaEnInversiones(usuario, 'AAPL')
    await usuario.click(within(enLaCuenta).getByRole('link', { name: 'Ver las operaciones de AAPL en Banco Uno · Caja de ahorro' }))
    await screen.findByRole('link', { name: /^Compra · AAPL/ })
    expect(titulos()).toEqual(['Compra · AAPL'])
    expect(tarjetas()[0]).toHaveTextContent('Banco Uno · Caja de ahorro (de Ana)')
  })
})
