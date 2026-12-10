// T5 (menú e Inversiones). La pantalla Inversiones: una fila por instrumento
// sumada entre cuentas (C127, C139), agrupada por tipo con su encabezado
// (C128, C140), los totales por moneda (C131, C132), los filtros en la
// dirección (C134) y los vacíos (C133). Las cuentas las hace la base: acá se
// carga lo que devolvería.
import { screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { abrirApp, cargarEjemplo, TIPOS_DE_INSTRUMENTO } from '../../../tests/interfaz/abrir-app.tsx'
import { crearRepositorioFalso } from '../../../tests/interfaz/repositorio-falso.ts'
import type { Fila, FilaDeInversion, TotalDeInversiones } from '../../datos/repositorio.ts'

// Intl separa el símbolo del número con un espacio duro (U+00A0).
const texto = (elemento: Element) => (elemento.textContent ?? '').replace(/ /g, ' ')

const SIN_PRECIO = { precio_actual: null, fecha_valor: null, valor: null, rendimiento: null, rendimiento_pct: null }

type Datos = { inversiones?: Record<string, FilaDeInversion[]>; totales?: Record<string, TotalDeInversiones[]> }

async function conInversiones(armar: (ids: Awaited<ReturnType<typeof crearEjemplo>>) => Datos) {
  const inversiones: Record<string, FilaDeInversion[]> = {}
  const totales: Record<string, TotalDeInversiones[]> = {}
  const repositorio = crearRepositorioFalso({ tipo_instrumento: TIPOS_DE_INSTRUMENTO, inversiones, totales })
  const ids = await crearEjemplo(repositorio)
  const datos = armar(ids)
  Object.assign(inversiones, datos.inversiones)
  Object.assign(totales, datos.totales)
  return { repositorio, ...ids }
}

async function crearEjemplo(repositorio: ReturnType<typeof crearRepositorioFalso>) {
  const ejemplo = await cargarEjemplo(repositorio)
  const instrumento = (tipo: string, ticker: string, nombre: string, moneda: 'ARS' | 'USD') =>
    repositorio.crear('instrumento', { tipo, ticker, nombre, moneda })
  return {
    ...ejemplo,
    crm: await instrumento('CEDEAR', 'CRM', 'Salesforce', 'ARS'),
    aapl: await instrumento('CEDEAR', 'AAPL', 'Apple', 'ARS'),
    fondo: await instrumento('FCI', 'IOLDOLD', 'IOL Dólar Ahorro Plus', 'USD'),
    on: await instrumento('ON', 'ONX1D', 'ON Ejemplo', 'USD'),
  }
}

const fila = (instrumento_id: string, tipo: string, moneda: 'ARS' | 'USD', resto: Partial<FilaDeInversion> = {}): FilaDeInversion => ({
  instrumento_id,
  tipo,
  moneda,
  cantidad: 1,
  costo: 1,
  precio_promedio: 1,
  ...SIN_PRECIO,
  sin_codigo_cafci: false,
  ...resto,
})

const filaDe = (ticker: string) => screen.getByText(ticker, { selector: '.inversion-ticker' }).closest<HTMLElement>('[role="row"]')!
const celdas = (ticker: string) => within(filaDe(ticker)).getAllByRole('cell').map(texto)

describe('la lista de Inversiones', () => {
  it('C139. cada instrumento muestra ticker y nombre, cantidad, precio promedio, invertido, precio actual con su fecha, valor y rendimiento', async () => {
    const { repositorio } = await conInversiones(({ crm }) => ({
      inversiones: {
        '|': [
          fila(crm.id, 'CEDEAR', 'ARS', {
            cantidad: 15,
            costo: 1400,
            precio_promedio: 93.3333333333,
            precio_actual: 90,
            fecha_valor: '2026-12-08',
            valor: 1350,
            rendimiento: -50,
            rendimiento_pct: -0.0357142857,
          }),
        ],
      },
    }))
    abrirApp('/inversiones', repositorio)

    await screen.findByText('CRM', { selector: '.inversion-ticker' })
    const [instrumento, cantidad, promedio, invertido, actual, valor, rendimiento] = celdas('CRM')
    expect(instrumento).toContain('CRM')
    expect(instrumento).toContain('Salesforce')
    expect(cantidad).toContain('15')
    expect(promedio).toContain('$ 93,33')
    expect(invertido).toContain('$ 1.400,00')
    expect(actual).toContain('$ 90,00')
    expect(actual).toMatch(/al \d\d\/\d\d/)
    expect(valor).toContain('$ 1.350,00')
    expect(rendimiento).toContain('-$ 50,00 (-3,6%)')
  })

  it('C128. las filas van agrupadas por tipo, con su título, ordenadas por ticker, y un tipo sin nada no aparece', async () => {
    const { repositorio } = await conInversiones(({ crm, aapl, fondo }) => ({
      inversiones: { '|': [fila(crm.id, 'CEDEAR', 'ARS'), fila(fondo.id, 'FCI', 'USD'), fila(aapl.id, 'CEDEAR', 'ARS')] },
    }))
    abrirApp('/inversiones', repositorio)

    const cedears = await screen.findByRole('table', { name: 'CEDEAR' })
    expect(within(cedears).getAllByText(/./, { selector: '.inversion-ticker' }).map(texto)).toEqual(['AAPL', 'CRM'])
    expect(screen.getByRole('table', { name: 'FCI' })).toBeInTheDocument()
    expect(screen.queryByRole('table', { name: 'ON' })).not.toBeInTheDocument()
    expect(screen.getAllByRole('table').map((tabla) => tabla.getAttribute('aria-label'))).toEqual(['CEDEAR', 'FCI'])
  })

  it('C140. cada tipo nombra sus columnas: cuotapartes en los FCI y cada 100 de valor nominal en las ON', async () => {
    const { repositorio } = await conInversiones(({ crm, fondo, on }) => ({
      inversiones: { '|': [fila(crm.id, 'CEDEAR', 'ARS'), fila(fondo.id, 'FCI', 'USD'), fila(on.id, 'ON', 'USD')] },
    }))
    abrirApp('/inversiones', repositorio)

    const encabezados = async (tipo: string) =>
      within(await screen.findByRole('table', { name: tipo })).getAllByRole('columnheader').map(texto)
    expect(await encabezados('FCI')).toEqual([
      'Fondo',
      'Cuotapartes',
      'VCP promedio',
      'Invertido',
      'VCP actual',
      'Valor actual',
      'Rendimiento',
    ])
    expect(await encabezados('ON')).toEqual([
      'Instrumento',
      'Cantidad',
      'P. promedio c/100 VN',
      'Invertido',
      'Precio c/100 VN',
      'Valor actual',
      'Rendimiento',
    ])
    expect(await encabezados('CEDEAR')).toEqual([
      'Instrumento',
      'Cantidad',
      'P. promedio',
      'Invertido',
      'Precio actual',
      'Valor actual',
      'Rendimiento',
    ])
  })

  it('C140. el valor de la cuotaparte se lee con 4 decimales', async () => {
    const { repositorio } = await conInversiones(({ fondo }) => ({
      inversiones: {
        '|': [fila(fondo.id, 'FCI', 'USD', { cantidad: 5785.9, precio_promedio: 1.09, precio_actual: 1.102, fecha_valor: '2026-12-08', valor: 6376.06 })],
      },
    }))
    abrirApp('/inversiones', repositorio)

    await screen.findByText('IOLDOLD', { selector: '.inversion-ticker' })
    const [, cantidad, promedio, , actual] = celdas('IOLDOLD')
    expect(cantidad).toContain('5.785,9')
    expect(promedio).toContain('US$ 1,0900')
    expect(actual).toContain('US$ 1,1020')
  })

  it('C136, C37. sin precio dice "Sin precio", sin rendimiento, y un FCI sin código lleva a cargarlo', async () => {
    const { repositorio, fondo } = await conInversiones(({ crm, fondo }) => ({
      inversiones: { '|': [fila(crm.id, 'CEDEAR', 'ARS', { costo: 1000 }), fila(fondo.id, 'FCI', 'USD', { sin_codigo_cafci: true })] },
    }))
    abrirApp('/inversiones', repositorio)

    await screen.findByText('CRM', { selector: '.inversion-ticker' })
    const [, , , invertido, actual, valor, rendimiento] = celdas('CRM')
    expect(invertido).toContain('$ 1.000,00')
    expect(actual).toBe('Sin precio')
    expect(valor).toBe('Sin precio')
    expect(rendimiento).toBe('')
    expect(within(filaDe('IOLDOLD')).getByRole('link', { name: 'Falta el código CAFCI' })).toHaveAttribute(
      'href',
      `/instrumentos/${fondo.id}`,
    )
  })
})

describe('la tarjeta del celular (C144)', () => {
  it('cerrada muestra ticker, invertido, valor y rendimiento; cantidad, promedio y precio actual quedan para cuando se abre', async () => {
    const { repositorio } = await conInversiones(({ crm }) => ({ inversiones: { '|': [fila(crm.id, 'CEDEAR', 'ARS')] } }))
    const { usuario } = abrirApp('/inversiones', repositorio)

    await screen.findByText('CRM', { selector: '.inversion-ticker' })
    const secundarias = within(filaDe('CRM'))
      .getAllByRole('cell')
      .map((celda) => celda.classList.contains('inversion-secundario'))
    expect(secundarias).toEqual([false, true, true, false, true, false, false])
    // Cada celda dice su columna, para la tarjeta, sin sumarlo al texto que se lee.
    expect(within(filaDe('CRM')).getAllByRole('cell').slice(1).map((celda) => celda.dataset.etiqueta)).toEqual([
      'Cantidad',
      'P. promedio',
      'Invertido',
      'Precio actual',
      'Valor actual',
      'Rendimiento',
    ])

    // Al abrirla, la fila lo dice, y el CSS muestra lo que faltaba.
    expect(filaDe('CRM')).toHaveAttribute('data-abierta', 'false')
    await usuario.click(screen.getByRole('button', { name: 'Ver el detalle de CRM' }))
    expect(filaDe('CRM')).toHaveAttribute('data-abierta', 'true')
  })
})

describe('los totales (C131, C132)', () => {
  it('un renglón por moneda, con invertido, valor y rendimiento, sin sumar pesos con dólares', async () => {
    const { repositorio } = await conInversiones(({ crm }) => ({
      inversiones: { '|': [fila(crm.id, 'CEDEAR', 'ARS')] },
      totales: {
        '|': [
          { moneda: 'ARS', costo: 1000, valor: 1100, instrumentos_sin_precio: 0, rendimiento: 100, rendimiento_pct: 0.1 },
          { moneda: 'USD', costo: 100, valor: 80, instrumentos_sin_precio: 0, rendimiento: -20, rendimiento_pct: -0.2 },
        ],
      },
    }))
    abrirApp('/inversiones', repositorio)

    const totales = await screen.findByRole('table', { name: 'Totales' })
    const renglones = within(totales).getAllByRole('row').slice(1).map((r) => within(r).getAllByRole('cell').map(texto))
    expect(renglones).toEqual([
      ['Pesos', '$ 1.000,00', '$ 1.100,00', '+$ 100,00 (+10%)'],
      ['Dólares', 'US$ 100,00', 'US$ 80,00', '-US$ 20,00 (-20%)'],
    ])
  })

  it('con algún instrumento sin precio, el valor es parcial, dice cuántos y no hay rendimiento', async () => {
    const { repositorio } = await conInversiones(({ crm }) => ({
      inversiones: { '|': [fila(crm.id, 'CEDEAR', 'ARS')] },
      totales: {
        '|': [{ moneda: 'ARS', costo: 2500, valor: 1200, instrumentos_sin_precio: 1, rendimiento: null, rendimiento_pct: null }],
      },
    }))
    abrirApp('/inversiones', repositorio)

    const totales = await screen.findByRole('table', { name: 'Totales' })
    const [, invertido, valor, rendimiento] = within(within(totales).getAllByRole('row')[1] as HTMLElement).getAllByRole('cell').map(texto)
    expect(invertido).toBe('$ 2.500,00')
    expect(valor).toContain('$ 1.200,00')
    expect(valor).toContain('Parcial: 1 instrumento sin precio')
    expect(rendimiento).toBe('')
  })
})

describe('filtros y vacíos (C130, C133, C134)', () => {
  it('C134. al abrir la dirección con una persona, ya está filtrado', async () => {
    const { repositorio, beto } = await conInversiones(({ crm, aapl, beto }) => ({
      inversiones: { '|': [fila(crm.id, 'CEDEAR', 'ARS'), fila(aapl.id, 'CEDEAR', 'ARS')], [`${beto.id}|`]: [fila(aapl.id, 'CEDEAR', 'ARS')] },
    }))
    abrirApp(`/inversiones?persona=${beto.id}`, repositorio)

    await screen.findByText('AAPL', { selector: '.inversion-ticker' })
    expect(screen.queryByText('CRM', { selector: '.inversion-ticker' })).not.toBeInTheDocument()
    expect(screen.getByLabelText('Persona')).toHaveValue(beto.id)
  })

  it('C130. elegir una cuenta pide lo de esa cuenta', async () => {
    const { repositorio, cuenta } = await conInversiones(({ crm, aapl, cuenta }) => ({
      inversiones: { '|': [fila(crm.id, 'CEDEAR', 'ARS'), fila(aapl.id, 'CEDEAR', 'ARS')], [`|${cuenta.id}`]: [fila(crm.id, 'CEDEAR', 'ARS')] },
    }))
    const { usuario } = abrirApp('/inversiones', repositorio)

    await screen.findByText('AAPL', { selector: '.inversion-ticker' })
    await usuario.selectOptions(screen.getByLabelText('Cuenta'), cuenta.id)
    await screen.findByText('CRM', { selector: '.inversion-ticker' })
    expect(screen.queryByText('AAPL', { selector: '.inversion-ticker' })).not.toBeInTheDocument()
  })

  it('C133. un filtro que no deja nada lo dice con el nombre, y se puede sacar', async () => {
    const { repositorio, beto } = await conInversiones(({ crm }) => ({ inversiones: { '|': [fila(crm.id, 'CEDEAR', 'ARS')] } }))
    const { usuario } = abrirApp(`/inversiones?persona=${beto.id}`, repositorio)

    expect(await screen.findByText('Sin inversiones de Beto.')).toBeInTheDocument()
    await usuario.click(screen.getByRole('button', { name: 'Sacar los filtros' }))
    await screen.findByText('CRM', { selector: '.inversion-ticker' })
  })

  it('C133. con una cuenta sin inversiones, lo dice con el nombre de la cuenta', async () => {
    const { repositorio, cuenta } = await conInversiones(({ crm }) => ({ inversiones: { '|': [fila(crm.id, 'CEDEAR', 'ARS')] } }))
    abrirApp(`/inversiones?cuenta=${cuenta.id}`, repositorio)

    expect(await screen.findByText('Sin inversiones en Banco Uno · Caja de ahorro.')).toBeInTheDocument()
  })

  it('C133. sin ninguna inversión, invita a cargar una operación', async () => {
    const { repositorio } = await conInversiones(() => ({}))
    abrirApp('/inversiones', repositorio)

    expect(await screen.findByText(/Todavía no hay inversiones/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Nueva operación' })).toHaveAttribute('href', '/operaciones/nueva')
    expect(screen.queryByRole('table', { name: 'Totales' })).not.toBeInTheDocument()
  })
})

// T6. El detalle de un instrumento: cada cuenta con su subtotal (C129), y
// debajo sus compras y ventas de la tenencia actual (C141, C142).
describe('el detalle de un instrumento', () => {
  const SIN_VALOR = { valor: null, rendimiento: null, rendimiento_pct: null }

  async function conDetalle({ conVenta = false, sinPrecio = false } = {}) {
    const repositorio = crearRepositorioFalso({ tipo_instrumento: TIPOS_DE_INSTRUMENTO })
    const ids = await crearEjemplo(repositorio)
    const { ana, beto, cuenta, billetera, crm } = ids
    const deBeto = await repositorio.crear('cuenta', { persona_id: beto.id, tipo_cuenta_id: billetera.id, entidad: 'Billetera Dos' })
    const precio = sinPrecio ? SIN_VALOR : null
    const posicion = (cuentaId: string, personaId: string, cantidad: number, costo: number, valor: number) => ({
      cuenta_id: cuentaId,
      persona_id: personaId,
      instrumento_id: crm.id,
      moneda: 'ARS' as const,
      cantidad,
      costo,
      fecha_valor: sinPrecio ? null : '2026-12-08',
      valor,
      rendimiento: valor - costo,
      rendimiento_pct: (valor - costo) / costo,
      sin_codigo_cafci: false,
      ...precio,
    })
    const operacion = (cuentaId: string, personaId: string, orden: number, resto: Record<string, unknown>) => ({
      id: `op-${orden}`,
      cuenta_id: cuentaId,
      persona_id: personaId,
      instrumento_id: crm.id,
      orden,
      moneda: 'ARS' as const,
      comision: 0,
      ...resto,
    })
    const compra = (cuentaId: string, personaId: string, orden: number, fecha: string, cantidad: number, precioUnitario: number, valor: number) =>
      operacion(cuentaId, personaId, orden, {
        tipo: 'COMPRA',
        fecha,
        cantidad,
        precio_unitario: precioUnitario,
        invertido: cantidad * precioUnitario,
        valor,
        rendimiento: valor - cantidad * precioUnitario,
        rendimiento_pct: (valor - cantidad * precioUnitario) / (cantidad * precioUnitario),
        ...precio,
      })
    const datos = {
      posicion: [posicion(cuenta.id, ana.id, conVenta ? 7 : 15, conVenta ? 653.33 : 1400, conVenta ? 630 : 1350), posicion(deBeto.id, beto.id, 2, 180, 180)],
      operacion_vigente: [
        compra(cuenta.id, ana.id, 1, '2026-05-10', 10, 100, 900),
        ...(conVenta
          ? [operacion(cuenta.id, ana.id, 2, { tipo: 'VENTA', fecha: '2026-06-01', cantidad: 8, precio_unitario: 110, invertido: null, ...SIN_VALOR })]
          : []),
        compra(cuenta.id, ana.id, 3, '2026-06-12', 5, 80, 450),
        compra(deBeto.id, beto.id, 4, '2026-07-01', 2, 90, 180),
      ],
    }
    // El ejemplo se armó en un repositorio aparte: este lleva además lo que calcularía la base.
    const conDatos = crearRepositorioFalso({
      tipo_instrumento: TIPOS_DE_INSTRUMENTO,
      persona: [ana, beto],
      tipo_cuenta: [ids.banco, billetera],
      cuenta: [cuenta, deBeto],
      instrumento: [crm, ids.aapl, ids.fondo, ids.on],
      posicion: datos.posicion,
      // Una venta trae invertido en null, que el tipo de la vista no admite (C142).
      operacion_vigente: datos.operacion_vigente as unknown as Fila<'operacion_vigente'>[],
      inversiones: {
        '|': [fila(crm.id, 'CEDEAR', 'ARS', { cantidad: conVenta ? 9 : 17, costo: 1580 })],
        [`|${cuenta.id}`]: [fila(crm.id, 'CEDEAR', 'ARS')],
      },
    })
    return { repositorio: conDatos, ...ids, deBeto }
  }

  const abrirDetalle = async (usuario: ReturnType<typeof abrirApp>['usuario']) => {
    const boton = await screen.findByRole('button', { name: 'Ver el detalle de CRM' })
    expect(boton).toHaveAttribute('aria-expanded', 'false')
    // Cerrada, el detalle no está en la página: el botón no apunta a nada.
    expect(boton).not.toHaveAttribute('aria-controls')
    await usuario.click(boton)
    expect(boton).toHaveAttribute('aria-expanded', 'true')
    // Abierta, el detalle es un renglón que ocupa las siete columnas.
    const detalle = document.getElementById(boton.getAttribute('aria-controls') ?? '')!
    expect(within(detalle).getAllByRole('cell')[0]).toHaveAttribute('aria-colspan', '7')
    return boton
  }

  const cuentaDelDetalle = (nombre: string) => screen.findByRole('region', { name: nombre })

  it('C129. al abrir la fila se ve cada cuenta con su dueño, su subtotal y el enlace a sus operaciones, y se cierra', async () => {
    const { repositorio, cuenta, crm } = await conDetalle()
    const { usuario } = abrirApp('/inversiones', repositorio)
    const boton = await abrirDetalle(usuario)

    const deAna = await cuentaDelDetalle('Banco Uno · Caja de ahorro (de Ana)')
    expect(await cuentaDelDetalle('Billetera Dos (de Beto)')).toBeInTheDocument()
    const titulo = texto(within(deAna).getByRole('heading'))
    expect(titulo).toContain('Banco Uno · Caja de ahorro (de Ana)')
    const subtotal = texto(deAna.querySelector('.inversion-cuenta-subtotal')!)
    expect(subtotal).toContain('15')
    expect(subtotal).toContain('$ 1.400,00')
    expect(subtotal).toContain('$ 1.350,00')
    expect(subtotal).toContain('-$ 50,00')
    expect(within(deAna).getByRole('link', { name: 'Ver las operaciones de CRM en Banco Uno · Caja de ahorro' })).toHaveAttribute(
      'href',
      `/operaciones?cuenta=${cuenta.id}&instrumento=${crm.id}`,
    )

    await usuario.click(boton)
    expect(screen.queryByRole('region', { name: 'Billetera Dos (de Beto)' })).not.toBeInTheDocument()
  })

  it('C141. cada compra muestra fecha, cantidad, precio, invertido, valor y rendimiento, sin repetir el ticker', async () => {
    const { repositorio } = await conDetalle()
    const { usuario } = abrirApp('/inversiones', repositorio)
    await abrirDetalle(usuario)

    const deAna = await cuentaDelDetalle('Banco Uno · Caja de ahorro (de Ana)')
    const compras = within(deAna).getAllByRole('listitem').map(texto)
    expect(compras).toHaveLength(2)
    expect(compras[0]).toContain('10/05/2026 · 10 a $ 100,00')
    expect(compras[0]).toContain('Invertido $ 1.000,00')
    expect(compras[0]).toContain('$ 900,00')
    expect(compras[0]).toContain('-$ 100,00 (-10%)')
    expect(compras[1]).toContain('12/06/2026 · 5 a $ 80,00')
    expect(compras[1]).toContain('+$ 50,00 (+12,5%)')
    expect(compras.join(' ')).not.toContain('CRM')
    // Sin ventas, las compras suman la tenencia y no hace falta la nota.
    expect(within(deAna).queryByText(/no suman la tenencia/)).not.toBeInTheDocument()
  })

  it('C142. una venta va en su lugar, marcada, sin valor ni rendimiento, y con la nota de por qué no suman', async () => {
    const { repositorio } = await conDetalle({ conVenta: true })
    const { usuario } = abrirApp('/inversiones', repositorio)
    await abrirDetalle(usuario)

    const deAna = await cuentaDelDetalle('Banco Uno · Caja de ahorro (de Ana)')
    const operaciones = within(deAna).getAllByRole('listitem').map(texto)
    expect(operaciones).toHaveLength(3)
    expect(operaciones[1]).toBe('Venta · 01/06/2026 · 8 a $ 110,00')
    expect(operaciones[2]).toContain('12/06/2026 · 5 a $ 80,00')
    expect(
      within(deAna).getByText('Las compras no suman la tenencia porque hubo ventas. La fila de arriba usa el precio promedio.'),
    ).toBeInTheDocument()
    // La otra cuenta no vendió: no lleva la nota.
    const deBeto = await cuentaDelDetalle('Billetera Dos (de Beto)')
    expect(within(deBeto).queryByText(/no suman la tenencia/)).not.toBeInTheDocument()
  })

  it('C37. sin precio, cada compra dice "Sin precio" y no tiene rendimiento', async () => {
    const { repositorio } = await conDetalle({ sinPrecio: true })
    const { usuario } = abrirApp('/inversiones', repositorio)
    await abrirDetalle(usuario)

    const deAna = await cuentaDelDetalle('Banco Uno · Caja de ahorro (de Ana)')
    const [primera] = within(deAna).getAllByRole('listitem').map(texto)
    expect(primera).toContain('Invertido $ 1.000,00')
    expect(primera).toContain('Sin precio')
    expect(primera).not.toContain('%')
  })

  it('C130. con el filtro de cuenta, el detalle muestra solo esa cuenta', async () => {
    const { repositorio, cuenta } = await conDetalle()
    const { usuario } = abrirApp(`/inversiones?cuenta=${cuenta.id}`, repositorio)
    await abrirDetalle(usuario)

    expect(await cuentaDelDetalle('Banco Uno · Caja de ahorro (de Ana)')).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Billetera Dos (de Beto)' })).not.toBeInTheDocument()
  })

  it('C130. con el filtro de persona, el detalle muestra solo sus cuentas', async () => {
    const { repositorio, beto, crm } = await conDetalle()
    const conPersona = repositorio as ReturnType<typeof crearRepositorioFalso>
    const inversiones = conPersona.inversiones.bind(conPersona)
    conPersona.inversiones = async (filtro) => (filtro.persona === beto.id ? [fila(crm.id, 'CEDEAR', 'ARS')] : inversiones(filtro))
    const { usuario } = abrirApp(`/inversiones?persona=${beto.id}`, repositorio)
    await abrirDetalle(usuario)

    expect(await cuentaDelDetalle('Billetera Dos (de Beto)')).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Banco Uno · Caja de ahorro (de Ana)' })).not.toBeInTheDocument()
  })
})
