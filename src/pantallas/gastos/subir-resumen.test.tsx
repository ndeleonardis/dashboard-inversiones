// T9 del resumen de tarjeta: subir el PDF, ver la vista previa y guardarlo.
// Se lee con los PDFs de prueba (T2), que son inventados, y con pdf.js para Node.
import { readFileSync } from 'node:fs'
import { screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { abrirApp, cargarEjemplo, leerPdfDeNode } from '../../../tests/interfaz/abrir-app.tsx'
import { crearRepositorioFalso } from '../../../tests/interfaz/repositorio-falso.ts'
import type { LeerPdf } from '../../datos/lector-de-pdf.tsx'
import { reconocer } from '../../dominio/resumenes/reconocer.ts'
import type { ResumenLeido } from '../../dominio/resumenes/resumen.ts'

const RUTA = '/gastos/resumenes/subir'

async function conTarjeta() {
  const repositorio = crearRepositorioFalso()
  const ejemplo = await cargarEjemplo(repositorio)
  const comida = await repositorio.crear('tipo_gasto', { nombre: 'Comida' })
  const deTarjeta = await repositorio.crear('tipo_gasto', { nombre: 'Tarjeta de crédito' })
  const visa = await repositorio.crear('tarjeta', { persona_id: ejemplo.ana.id, nombre: 'Visa Santander' })
  const master = await repositorio.crear('tarjeta', { persona_id: ejemplo.beto.id, nombre: 'Master Uno' })
  return { repositorio, ...ejemplo, comida, deTarjeta, visa, master }
}

const pdf = (nombre: string) =>
  new File([readFileSync(`tests/fixtures/resumenes/${nombre}`)], nombre, { type: 'application/pdf' })

type Usuario = ReturnType<typeof abrirApp>['usuario']

async function subir(usuario: Usuario, nombre: string, { tarjeta = 'Visa Santander, de Ana', categoria = 'Tarjeta de crédito' } = {}) {
  await usuario.selectOptions(await screen.findByLabelText('Tarjeta'), tarjeta)
  if (categoria) await usuario.selectOptions(screen.getByLabelText('Categoría'), categoria)
  await usuario.upload(screen.getByLabelText('Resumen en PDF'), pdf(nombre))
}

const guardar = () => screen.queryByRole('button', { name: 'Guardar resumen' })

/** Un resumen chico que deja un gasto en pesos, así su categoría cuenta. */
const conGasto = (cierre: string, vencimiento: string): ResumenLeido => ({
  formato: 'santander',
  cierre,
  vencimiento,
  lineas: [
    { seccion: 'consumos', fecha: cierre, descripcion: 'Kiosco Ejemplo', tarjeta: null, cuota: null, centavos: 100000n, moneda: 'ARS' },
  ],
  totales: { ARS: 100000n, USD: 0n },
})

describe('subir un resumen de tarjeta', () => {
  it('antes de guardar muestra la tarjeta, las fechas, cada línea y el total de cada moneda (C175)', async () => {
    const { repositorio } = await conTarjeta()
    const { usuario } = abrirApp(RUTA, repositorio)

    await subir(usuario, 'santander.pdf')

    const vista = await screen.findByRole('region', { name: 'Resumen de Visa Santander' })
    expect(vista).toHaveTextContent('Leído como Visa de Santander')
    expect(vista).toHaveTextContent('Cierre26/11/2026')
    expect(vista).toHaveTextContent('Vencimiento09/12/2026')

    const lineas = within(within(vista).getByRole('list', { name: 'Líneas del resumen' })).getAllByRole('listitem')
    expect(lineas).toHaveLength(7)
    expect(lineas[2]).toHaveTextContent('02/06/2026')
    expect(lineas[2]).toHaveTextContent('Libreria del Puerto')
    expect(lineas[2]).toHaveTextContent('cuota 6 de 6')
    expect(lineas[2]).toHaveTextContent('terminada en 3013')
    expect(lineas[2]).toHaveTextContent('$ 40.000,00')
    expect(lineas[1]).toHaveTextContent('Su pago en pesos')
    expect(lineas[1]).toHaveTextContent('-$ 96.120,00')
    expect(lineas[4]).toHaveTextContent('Servicio Nube Ejemplo')
    expect(lineas[4]).toHaveTextContent('US$ 12,00')

    const totales = within(vista).getByRole('list', { name: 'Total a pagar' })
    expect(totales).toHaveTextContent('En pesos$ 105.000,00')
    expect(totales).toHaveTextContent('En dólaresUS$ 12,00')
    expect(guardar()).toBeInTheDocument()
    // Nada se guarda hasta confirmar.
    expect(await repositorio.listar('resumen_tarjeta')).toEqual([])
  })

  it('al confirmar, Gastos del mes del vencimiento muestra un gasto por moneda con el total exacto (C176)', async () => {
    const { repositorio, deTarjeta, visa } = await conTarjeta()
    const { usuario } = abrirApp(RUTA, repositorio)

    await subir(usuario, 'santander.pdf')
    await usuario.click((await screen.findByRole('button', { name: 'Guardar resumen' })))

    expect(await screen.findByRole('heading', { name: 'Gastos' })).toBeInTheDocument()
    expect(window.location.search).toBe('?mes=2026-12')
    const gastos = await screen.findAllByRole('link', { name: /^Tarjeta de crédito/ })
    expect(gastos.map((gasto) => gasto.textContent)).toEqual(
      expect.arrayContaining([expect.stringMatching(/\$\s105\.000,00/), expect.stringMatching(/US\$\s12,00/)]),
    )
    expect(gastos).toHaveLength(2)
    const [resumen] = await repositorio.listar('resumen_tarjeta')
    expect(resumen).toMatchObject({ tarjeta_id: visa.id, fecha_cierre: '2026-11-26', fecha_vencimiento: '2026-12-09' })
    const guardados = await repositorio.listarDelMes('gasto', '2026-12-01')
    expect(guardados.map((gasto) => [gasto.fecha, gasto.tipo_gasto_id, gasto.persona_id])).toEqual([
      ['2026-12-09', deTarjeta.id, null],
      ['2026-12-09', deTarjeta.id, null],
    ])
  })

  it('un resumen que no cuadra dice la diferencia y no se puede guardar (C177)', async () => {
    const { repositorio } = await conTarjeta()
    // Un centavo de más en un consumo: el total del resumen ya no coincide.
    const conUnCentavoDeMas: LeerPdf = async (datos) => {
      const leido = await leerPdfDeNode(datos)
      if (!leido.ok) return leido
      const paginas = leido.paginas.map((piezas) =>
        piezas.map((pieza) => (pieza.texto === '$ 55.300,50' ? { ...pieza, texto: '$ 55.300,51' } : pieza)),
      )
      return { ok: true, paginas }
    }
    const { usuario } = abrirApp(RUTA, repositorio, { leerPdf: conUnCentavoDeMas })

    await subir(usuario, 'santander.pdf')

    const aviso = await screen.findByRole('alert')
    expect(aviso).toHaveTextContent('No se puede guardar: no cuadra')
    expect(aviso).toHaveTextContent('Las líneas suman $ 105.000,01 y el resumen dice $ 105.000,00')
    expect(screen.getByRole('list', { name: 'Líneas del resumen' })).toBeInTheDocument()
    expect(guardar()).not.toBeInTheDocument()
  })

  it.each([
    ['de otro banco', 'otro-banco.pdf', undefined, null],
    ['escaneado, sin texto', 'sin-texto.pdf', undefined, 'El PDF no tiene texto: parece escaneado.'],
    [
      'con contraseña',
      'santander.pdf',
      (async () => ({ ok: false, motivo: 'contraseña' })) satisfies LeerPdf,
      'El PDF tiene contraseña.',
    ],
  ])('un PDF %s dice "No puedo leer este resumen" y qué formatos sí se leen (C178)', async (_caso, nombre, leerPdf, motivo) => {
    const { repositorio } = await conTarjeta()
    const { usuario } = abrirApp(RUTA, repositorio, leerPdf ? { leerPdf } : {})

    await subir(usuario, nombre)

    const aviso = await screen.findByRole('alert')
    expect(aviso).toHaveTextContent('No puedo leer este resumen')
    expect(aviso).toHaveTextContent('Por ahora leo los resúmenes de Visa de Santander, Visa de ICBC y Mercado Pago')
    if (motivo) expect(aviso).toHaveTextContent(motivo)
    expect(screen.queryByRole('list', { name: 'Líneas del resumen' })).not.toBeInTheDocument()
    expect(guardar()).not.toBeInTheDocument()
  })

  it('un resumen reconocido al que le falta algo dice de qué banco parece y qué falta (C178)', async () => {
    const { repositorio } = await conTarjeta()
    const sinVencimiento: LeerPdf = async (datos) => {
      const leido = await leerPdfDeNode(datos)
      if (!leido.ok) return leido
      return { ok: true, paginas: leido.paginas.map((piezas) => piezas.filter((pieza) => !/^Vencimiento/.test(pieza.texto))) }
    }
    const { usuario } = abrirApp(RUTA, repositorio, { leerPdf: sinVencimiento })

    await subir(usuario, 'santander.pdf')

    const aviso = await screen.findByRole('alert')
    expect(aviso).toHaveTextContent('No puedo leer este resumen')
    expect(aviso).toHaveTextContent('Parece de Visa de Santander, pero no encuentro el vencimiento.')
    expect(guardar()).not.toBeInTheDocument()
  })

  it('el mismo resumen otra vez no se guarda: avisa y enlaza al que ya está (C179)', async () => {
    const { repositorio, visa, deTarjeta } = await conTarjeta()
    const leido = await leerPdfDeNode(readFileSync('tests/fixtures/resumenes/santander.pdf'))
    if (!leido.ok) throw new Error(leido.motivo)
    const reconocido = reconocer(leido.paginas, '2026-12-14')
    if (!reconocido.ok) throw new Error(reconocido.motivo)
    const id = await repositorio.guardarResumenDeTarjeta(visa.id, deTarjeta.id, reconocido.resumen)
    const { usuario } = abrirApp(RUTA, repositorio)

    await subir(usuario, 'santander.pdf')
    await usuario.click(await screen.findByRole('button', { name: 'Guardar resumen' }))

    const aviso = await screen.findByRole('alert')
    expect(aviso).toHaveTextContent('Este resumen ya está cargado')
    expect(within(aviso).getByRole('link', { name: 'Ver el resumen cargado' })).toHaveAttribute(
      'href',
      `/gastos/resumenes/${id}`,
    )
    expect(await repositorio.listar('resumen_tarjeta')).toHaveLength(1)
    expect(await repositorio.listarDelMes('gasto', '2026-12-01')).toHaveLength(2)
  })

  it('la categoría viene elegida con la del resumen anterior de esa tarjeta, aunque otra tenga uno más nuevo (C182)', async () => {
    const { repositorio, visa, master, deTarjeta, comida } = await conTarjeta()
    const leido = await leerPdfDeNode(readFileSync('tests/fixtures/resumenes/santander.pdf'))
    if (!leido.ok) throw new Error(leido.motivo)
    const reconocido = reconocer(leido.paginas, '2026-12-14')
    if (!reconocido.ok) throw new Error(reconocido.motivo)
    await repositorio.guardarResumenDeTarjeta(visa.id, deTarjeta.id, reconocido.resumen)
    await repositorio.guardarResumenDeTarjeta(master.id, comida.id, conGasto('2026-12-26', '2027-01-09'))
    const { usuario } = abrirApp(RUTA, repositorio)

    const categoria = await screen.findByLabelText('Categoría')
    await usuario.selectOptions(screen.getByLabelText('Tarjeta'), 'Visa Santander, de Ana')
    expect(await screen.findByDisplayValue('Tarjeta de crédito')).toBe(categoria)
    await usuario.selectOptions(screen.getByLabelText('Tarjeta'), 'Master Uno, de Beto')
    expect(await screen.findByDisplayValue('Comida')).toBe(categoria)
  })

  it('sin resúmenes de la tarjeta, viene con la del último resumen de cualquier tarjeta (C182)', async () => {
    const { repositorio, visa, deTarjeta } = await conTarjeta()
    await repositorio.guardarResumenDeTarjeta(visa.id, deTarjeta.id, conGasto('2026-11-26', '2026-12-09'))
    const { usuario } = abrirApp(RUTA, repositorio)

    // Ya al abrir, antes de elegir la tarjeta, y con una que no tiene resúmenes.
    const categoria = await screen.findByLabelText('Categoría')
    expect(await screen.findByDisplayValue('Tarjeta de crédito')).toBe(categoria)
    await usuario.selectOptions(screen.getByLabelText('Tarjeta'), 'Master Uno, de Beto')
    expect(categoria).toHaveDisplayValue('Tarjeta de crédito')

    // Una elegida a mano no se pisa al pasar a una tarjeta sin resúmenes.
    await usuario.selectOptions(screen.getByLabelText('Tarjeta'), 'Visa Santander, de Ana')
    await usuario.selectOptions(categoria, 'Comida')
    await usuario.selectOptions(screen.getByLabelText('Tarjeta'), 'Master Uno, de Beto')
    expect(categoria).toHaveDisplayValue('Comida')
  })

  it('una tarjeta cuyo resumen anterior no dejó gasto no cambia la categoría elegida (C182)', async () => {
    const { repositorio, visa, comida } = await conTarjeta()
    await repositorio.guardarResumenDeTarjeta(visa.id, comida.id, {
      formato: 'santander',
      cierre: '2026-10-26',
      vencimiento: '2026-11-09',
      lineas: [],
      totales: { ARS: 0n, USD: 0n },
    })
    const { usuario } = abrirApp(RUTA, repositorio)

    // Un resumen sin gasto no tiene categoría: no elige nada.
    expect(await screen.findByLabelText('Categoría')).toHaveDisplayValue('Elegí la categoría')
    await usuario.selectOptions(screen.getByLabelText('Categoría'), 'Tarjeta de crédito')
    await usuario.selectOptions(screen.getByLabelText('Tarjeta'), 'Visa Santander, de Ana')
    expect(screen.getByLabelText('Categoría')).toHaveDisplayValue('Tarjeta de crédito')
  })

  it('si se elige otro PDF antes de que termine de leerse el primero, queda el último', async () => {
    const { repositorio } = await conTarjeta()
    let soltarElPrimero = () => {}
    const primeroLento: LeerPdf = async (datos) => {
      if (datos.byteLength === readFileSync('tests/fixtures/resumenes/santander.pdf').byteLength) {
        await new Promise<void>((soltar) => (soltarElPrimero = soltar))
      }
      return leerPdfDeNode(datos)
    }
    const { usuario } = abrirApp(RUTA, repositorio, { leerPdf: primeroLento })

    await subir(usuario, 'santander.pdf')
    await usuario.upload(screen.getByLabelText('Resumen en PDF'), pdf('icbc.pdf'))
    expect(await screen.findByText('Leído como Visa de ICBC. Revisá cada línea antes de guardar.')).toBeInTheDocument()
    soltarElPrimero()
    await new Promise((listo) => setTimeout(listo, 50))
    expect(screen.getByText('Leído como Visa de ICBC. Revisá cada línea antes de guardar.')).toBeInTheDocument()
    expect(screen.queryByText(/Leído como Visa de Santander/)).not.toBeInTheDocument()
  })

  it('sin tarjeta ni categoría elegidas no guarda y dice qué falta', async () => {
    const { repositorio } = await conTarjeta()
    const { usuario } = abrirApp(RUTA, repositorio)

    await usuario.upload(await screen.findByLabelText('Resumen en PDF'), pdf('santander.pdf'))
    await usuario.click(await screen.findByRole('button', { name: 'Guardar resumen' }))

    expect(screen.getByLabelText('Tarjeta')).toHaveAccessibleDescription('Elegí la tarjeta')
    expect(screen.getByLabelText('Categoría')).toHaveAccessibleDescription(/Elegí la categoría$/)
    expect(await repositorio.listar('resumen_tarjeta')).toEqual([])
  })

  it('sin tarjetas cargadas lleva a cargar una', async () => {
    const repositorio = crearRepositorioFalso()
    await cargarEjemplo(repositorio)
    abrirApp(RUTA, repositorio)

    expect(await screen.findByText(/Todavía no hay tarjetas/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Cargar una tarjeta' })).toHaveAttribute('href', '/cuentas/tarjetas/nueva')
  })
})
