// T10 del resumen de tarjeta: la lista de resúmenes, su detalle y el gasto que
// sale de un resumen. Datos inventados.
import { screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { abrirApp, cargarEjemplo } from '../../../tests/interfaz/abrir-app.tsx'
import { crearRepositorioFalso } from '../../../tests/interfaz/repositorio-falso.ts'
import type { LineaDelResumen, ResumenLeido } from '../../dominio/resumenes/resumen.ts'

type Linea = Partial<LineaDelResumen> & Pick<LineaDelResumen, 'descripcion' | 'centavos'>
const linea = (datos: Linea): LineaDelResumen => ({
  seccion: 'consumos',
  fecha: '2026-11-10',
  tarjeta: null,
  cuota: null,
  moneda: 'ARS',
  ...datos,
})

/** Con el resumen anterior pagado entero, dos tarjetas, impuestos, una devolución y un consumo en dólares. */
function resumen({ pagado = 5000000n, cierre = '2026-11-26', vencimiento = '2026-12-09' } = {}): ResumenLeido {
  const lineas = [
    linea({ seccion: 'saldo_anterior', fecha: null, descripcion: 'Saldo anterior', centavos: 5000000n }),
    linea({ seccion: 'pagos', fecha: '2026-11-10', descripcion: 'Su pago en pesos', centavos: -pagado }),
    linea({ fecha: '2026-11-20', descripcion: 'Kiosco La Esquina', tarjeta: 'terminada en 2222', centavos: 45000n }),
    linea({
      fecha: '2026-10-01',
      descripcion: 'Club Atletico Ficticio',
      tarjeta: 'terminada en 1111',
      cuota: { numero: 2, de: 12 },
      centavos: 550000n,
    }),
    linea({ fecha: '2026-06-02', descripcion: 'Libreria del Puerto', tarjeta: 'terminada en 1111', centavos: 400000n }),
    linea({ seccion: 'impuestos', fecha: '2026-11-26', descripcion: 'Impuesto de sellos', centavos: 12500n }),
    linea({ seccion: 'ajustes', fecha: '2026-11-15', descripcion: 'Devolucion de ejemplo', centavos: -7500n }),
    linea({ fecha: '2026-11-20', descripcion: 'Nube Ejemplo', tarjeta: 'terminada en 1111', centavos: 1200n, moneda: 'USD' }),
  ]
  const pesos = lineas.filter((l) => l.moneda === 'ARS').reduce((suma, l) => suma + l.centavos, 0n)
  return { formato: 'santander', cierre, vencimiento, lineas, totales: { ARS: pesos, USD: 1200n } }
}

async function conResumen(datos = resumen()) {
  const repositorio = crearRepositorioFalso()
  const ejemplo = await cargarEjemplo(repositorio)
  const deTarjeta = await repositorio.crear('tipo_gasto', { nombre: 'Tarjeta de crédito' })
  await repositorio.crear('tipo_gasto', { nombre: 'Servicios' })
  const visa = await repositorio.crear('tarjeta', { persona_id: ejemplo.ana.id, nombre: 'Visa Santander' })
  const id = await repositorio.guardarResumenDeTarjeta(visa.id, deTarjeta.id, datos)
  const gastos = await repositorio.listarDelMes('gasto', '2026-12-01')
  const gastoEn = (moneda: string) => gastos.find((gasto) => gasto.moneda === moneda)!
  return { repositorio, ...ejemplo, deTarjeta, visa, id, gastoEn }
}

const grupos = (lugar: HTMLElement) =>
  within(lugar)
    .getAllByRole('region')
    .map((grupo) => [
      within(grupo).getByRole('heading').textContent,
      within(grupo)
        .getAllByRole('listitem')
        .map((item) => item.querySelector('.linea-descripcion')!.textContent),
    ])

describe('la lista de resúmenes', () => {
  it('Gastos lleva a los resúmenes, y desde ahí se sube uno', async () => {
    const { repositorio } = await conResumen()
    const { usuario } = abrirApp('/gastos?mes=2026-12', repositorio)

    await usuario.click(await screen.findByRole('link', { name: 'Resúmenes de tarjeta' }))

    expect(await screen.findByRole('heading', { name: 'Resúmenes de tarjeta' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Subir resumen' })).toHaveAttribute('href', '/gastos/resumenes/subir')
  })

  it('muestra cada resumen, del más nuevo al más viejo, con vencimiento y total; uno sin nada que pagar también', async () => {
    const { repositorio, visa, deTarjeta } = await conResumen()
    await repositorio.guardarResumenDeTarjeta(visa.id, deTarjeta.id, {
      formato: 'santander',
      cierre: '2026-12-26',
      vencimiento: '2027-01-08',
      lineas: [
        linea({ seccion: 'saldo_anterior', fecha: null, descripcion: 'Saldo anterior', centavos: 100000n }),
        linea({ seccion: 'pagos', descripcion: 'Su pago en pesos', centavos: -150000n }),
      ],
      totales: { ARS: -50000n, USD: 0n },
    })
    abrirApp('/gastos/resumenes', repositorio)

    const resumenes = await screen.findAllByRole('link', { name: /^Visa Santander/ })
    expect(resumenes).toHaveLength(2)
    expect(resumenes[0]).toHaveTextContent('Vence el 08/01/2027')
    expect(resumenes[0]).toHaveTextContent('A favor -$ 500,00')
    expect(resumenes[1]).toHaveTextContent('Vence el 09/12/2026')
    expect(resumenes[1]).toHaveTextContent('$ 10.000,00')
    expect(resumenes[1]).toHaveTextContent('US$ 12,00')
  })

  it('sin resúmenes, lo dice', async () => {
    const repositorio = crearRepositorioFalso()
    await cargarEjemplo(repositorio)
    abrirApp('/gastos/resumenes', repositorio)

    expect(await screen.findByText('Todavía no hay resúmenes cargados.')).toBeInTheDocument()
  })
})

describe('el detalle de un resumen', () => {
  it('muestra la tarjeta, las fechas y el total de cada moneda (C183)', async () => {
    const { repositorio, id } = await conResumen()
    abrirApp(`/gastos/resumenes/${id}`, repositorio)

    expect(await screen.findByRole('heading', { name: 'Resumen de Visa Santander' })).toBeInTheDocument()
    const fechas = screen.getByText('Cierre').closest('dl')!
    expect(fechas).toHaveTextContent('Cierre26/11/2026')
    expect(fechas).toHaveTextContent('Vencimiento09/12/2026')
    expect(fechas).toHaveTextContent('De Ana')
    const pesos = await screen.findByRole('region', { name: 'En pesos' })
    expect(within(pesos).getByText('Total a pagar').parentElement).toHaveTextContent('$ 10.000,00')
    const dolares = screen.getByRole('region', { name: 'En dólares' })
    expect(within(dolares).getByText('Total a pagar').parentElement).toHaveTextContent('US$ 12,00')
  })

  it('agrupa los consumos por tarjeta con su subtotal, por fecha y con la cuota, y sin saldo ni pago si se cancelan (C184, C185, C186)', async () => {
    const { repositorio, id } = await conResumen()
    abrirApp(`/gastos/resumenes/${id}`, repositorio)

    const pesos = await screen.findByRole('region', { name: 'En pesos' })
    expect(grupos(pesos)).toEqual([
      ['Tarjeta terminada en 2222', ['Kiosco La Esquina']],
      ['Tarjeta terminada en 1111', ['Libreria del Puerto', 'Club Atletico Ficticio']],
      ['Impuestos y cargos', ['Impuesto de sellos']],
      ['Ajustes y devoluciones', ['Devolucion de ejemplo']],
    ])
    const tarjeta1111 = within(pesos).getByRole('region', { name: 'Tarjeta terminada en 1111' })
    expect(within(tarjeta1111).getByText('Subtotal').parentElement).toHaveTextContent('$ 9.500,00')
    const club = within(tarjeta1111).getAllByRole('listitem')[1]!
    expect(club).toHaveTextContent('01/10/2026')
    expect(club).toHaveTextContent('cuota 2 de 12')
    expect(club).toHaveTextContent('$ 5.500,00')
    expect(within(pesos).queryByText('Saldo anterior')).not.toBeInTheDocument()
    expect(grupos(screen.getByRole('region', { name: 'En dólares' }))).toEqual([['Tarjeta terminada en 1111', ['Nube Ejemplo']]])
  })

  it('con algo sin pagar del resumen anterior, el saldo y el pago se ven, porque son parte del total (C184)', async () => {
    const { repositorio, id } = await conResumen(resumen({ pagado: 4000000n }))
    abrirApp(`/gastos/resumenes/${id}`, repositorio)

    const pesos = await screen.findByRole('region', { name: 'En pesos' })
    expect(grupos(pesos)[0]).toEqual(['Saldo anterior y pagos', ['Saldo anterior', 'Su pago en pesos']])
    expect(within(pesos).getByText('Total a pagar').parentElement).toHaveTextContent('$ 20.000,00')
  })

  it('borrar el resumen, con confirmación, saca sus gastos del mes (C188)', async () => {
    const { repositorio, id } = await conResumen()
    const { usuario } = abrirApp(`/gastos/resumenes/${id}`, repositorio)

    await usuario.click(await screen.findByRole('button', { name: 'Borrar resumen' }))
    expect(screen.getByText('¿Borrar el resumen de Visa Santander que vence el 09/12/2026? Se borran sus líneas y sus gastos.')).toBeInTheDocument()
    await usuario.click(screen.getByRole('button', { name: 'Sí, borrar' }))

    expect(await screen.findByText('Todavía no hay resúmenes cargados.')).toBeInTheDocument()
    expect(await repositorio.listarDelMes('gasto', '2026-12-01')).toEqual([])
    expect(await repositorio.listar('resumen_tarjeta_linea')).toEqual([])
  })

  it('un resumen que ya no existe lo dice', async () => {
    const { repositorio } = await conResumen()
    abrirApp('/gastos/resumenes/00000000-0000-0000-0000-000000000000', repositorio)

    expect(await screen.findByRole('alert')).toHaveTextContent('No se encontró')
  })
})

describe('el gasto que sale de un resumen', () => {
  it('Gastos cuenta el resumen en el mes del vencimiento, en su categoría (C187)', async () => {
    const { repositorio } = await conResumen()
    abrirApp('/gastos?mes=2026-12', repositorio)

    expect(await screen.findByRole('link', { name: /^Tarjeta de crédito.*\$\s10\.000,00/ })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /^Tarjeta de crédito, \$\s10\.000,00, 100/ })).toBeInTheDocument()
  })

  it('tocarlo muestra las líneas de su moneda, que suman el total (C183)', async () => {
    const { repositorio, gastoEn } = await conResumen()
    abrirApp(`/gastos/${gastoEn('ARS').id}`, repositorio)

    const detalle = await screen.findByRole('region', { name: 'En pesos' })
    expect(within(detalle).getByText('Total a pagar').parentElement).toHaveTextContent('$ 10.000,00')
    expect(grupos(detalle).flatMap(([, lineas]) => lineas)).toHaveLength(5)
    expect(screen.queryByRole('region', { name: 'En dólares' })).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Ver el resumen' })).toBeInTheDocument()
  })

  it('dice cuánto dejó el resumen en la otra moneda, con un enlace a ese gasto (C192)', async () => {
    const { repositorio, gastoEn } = await conResumen()
    const { usuario } = abrirApp(`/gastos/${gastoEn('ARS').id}`, repositorio)

    const enDolares = await screen.findByRole('link', { name: /^US\$\s12,00 en otro gasto$/ })
    expect(enDolares.parentElement).toHaveTextContent(/^Este resumen también tiene US\$\s12,00 en otro gasto\.$/)
    // Aparte del total en pesos, que no cambia (regla 2).
    const enPesos = screen.getByRole('region', { name: 'En pesos' })
    expect(within(enPesos).getByText('Total a pagar').parentElement).toHaveTextContent('$ 10.000,00')

    await usuario.click(enDolares)
    expect(await screen.findByRole('region', { name: 'En dólares' })).toBeInTheDocument()
    expect(await screen.findByRole('link', { name: /^\$\s10\.000,00 en otro gasto$/ })).toBeInTheDocument()
  })

  it('sin gasto en la otra moneda no dice nada (C192)', async () => {
    const completo = resumen()
    const soloPesos = completo.lineas.filter((l) => l.moneda === 'ARS')
    const { repositorio, gastoEn } = await conResumen({ ...completo, lineas: soloPesos, totales: { ARS: completo.totales.ARS, USD: 0n } })
    abrirApp(`/gastos/${gastoEn('ARS').id}`, repositorio)

    expect(await screen.findByRole('region', { name: 'En pesos' })).toBeInTheDocument()
    expect(screen.queryByText(/en otro gasto/)).not.toBeInTheDocument()
  })

  it('el monto, la moneda y la fecha no se editan, y dice que vienen del resumen; la categoría y la persona sí (C189)', async () => {
    const { repositorio, gastoEn, beto } = await conResumen()
    const { usuario } = abrirApp(`/gastos/${gastoEn('USD').id}`, repositorio)

    expect(await screen.findByText(/El monto, la moneda y la fecha salen del resumen de Visa Santander/)).toBeInTheDocument()
    expect(screen.queryByLabelText('Monto')).not.toBeInTheDocument()
    expect(screen.queryByLabelText('Moneda')).not.toBeInTheDocument()
    expect(screen.queryByLabelText('Fecha')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Borrar' })).not.toBeInTheDocument()

    await usuario.selectOptions(screen.getByLabelText('Categoría'), 'Servicios')
    await usuario.selectOptions(screen.getByLabelText('Persona (opcional)'), 'Beto')
    await usuario.click(screen.getByRole('button', { name: 'Guardar' }))

    expect(await screen.findByRole('heading', { name: 'Gastos' })).toBeInTheDocument()
    const [gasto] = (await repositorio.listarDelMes('gasto', '2026-12-01')).filter((g) => g.moneda === 'USD')
    expect(gasto).toMatchObject({ monto: 12, moneda: 'USD', fecha: '2026-12-09', persona_id: beto.id })
  })
})
