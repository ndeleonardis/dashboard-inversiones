import { screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { abrirApp, cargarEjemplo, irALaTabla } from '../../../tests/interfaz/abrir-app.tsx'
import { crearRepositorioFalso } from '../../../tests/interfaz/repositorio-falso.ts'
import type { ResumenLeido } from '../../dominio/resumenes/resumen.ts'

async function conEjemplo() {
  const repositorio = crearRepositorioFalso()
  return { repositorio, ...(await cargarEjemplo(repositorio)) }
}

// Un resumen inventado, para la tarjeta que no se puede borrar.
const RESUMEN: ResumenLeido = {
  formato: 'icbc',
  cierre: '2026-11-26',
  vencimiento: '2026-12-09',
  lineas: [
    { seccion: 'consumos', fecha: '2026-11-10', descripcion: 'COMERCIO', tarjeta: null, cuota: null, centavos: 100n, moneda: 'ARS' },
  ],
  totales: { ARS: 100n, USD: 0n },
}


describe('cuentas', () => {
  it('cada cuenta muestra su tipo y su dueño', async () => {
    const { repositorio } = await conEjemplo()
    abrirApp('/cuentas', repositorio)
    const tarjeta = await screen.findByRole('link', { name: /Banco Uno/ })
    expect(tarjeta).toHaveTextContent('Caja de ahorro')
    expect(tarjeta).toHaveTextContent('Banco')
    expect(tarjeta).toHaveTextContent('De Ana')
  })

  it('el formulario pide dueño, tipo y entidad antes de enviar (C6)', async () => {
    const { repositorio } = await conEjemplo()
    const crear = vi.spyOn(repositorio, 'crear')
    const { usuario } = abrirApp('/cuentas/nueva', repositorio)

    await usuario.click(await screen.findByRole('button', { name: 'Guardar' }))

    expect(screen.getByLabelText('Dueño')).toHaveAccessibleDescription('Elegí una persona')
    expect(screen.getByLabelText('Tipo')).toHaveAccessibleDescription('Elegí el tipo de cuenta')
    expect(screen.getByLabelText('Entidad')).toHaveAccessibleDescription(/Poné el banco o broker/)
    expect(crear).not.toHaveBeenCalled()
  })

  it('se carga una cuenta y aparece con su dueño, sin nombre si no se pone', async () => {
    const { repositorio } = await conEjemplo()
    const { usuario } = abrirApp('/cuentas/nueva', repositorio)

    await usuario.selectOptions(await screen.findByLabelText('Dueño'), 'Beto')
    await usuario.selectOptions(screen.getByLabelText('Tipo'), 'Billetera')
    await usuario.type(screen.getByLabelText('Entidad'), '  Billetera Dos ')
    await usuario.click(screen.getByRole('button', { name: 'Guardar' }))

    const tarjeta = await screen.findByRole('link', { name: /Billetera Dos/ })
    expect(tarjeta).toHaveTextContent('De Beto')
    expect((await repositorio.listar('cuenta')).find((c) => c.entidad === 'Billetera Dos')).toMatchObject({ nombre: null })
  })

  it('se edita, y el detalle dice quién la cargó (C27)', async () => {
    const { repositorio, cuenta } = await conEjemplo()
    const { usuario } = abrirApp(`/cuentas/${cuenta.id}`, repositorio)

    expect(await screen.findByText(/^Cargado por Ana el /)).toBeInTheDocument()
    expect(screen.getByLabelText('Dueño')).toHaveDisplayValue('Ana')
    const entidad = screen.getByLabelText('Entidad')
    await usuario.clear(entidad)
    await usuario.type(entidad, 'Banco Tres')
    await usuario.click(screen.getByRole('button', { name: 'Guardar' }))

    expect(await screen.findByRole('link', { name: /Banco Tres/ })).toBeInTheDocument()
  })

  it('al borrar una cuenta en uso, muestra qué la usa y la cuenta sigue en la lista (C7)', async () => {
    const { repositorio, cuenta } = await conEjemplo()
    vi.spyOn(repositorio, 'borrar').mockRejectedValueOnce({
      code: '23503',
      message: 'update or delete on table "cuenta" violates foreign key constraint "operacion_cuenta_fk" on table "operacion"',
    })
    const { usuario } = abrirApp(`/cuentas/${cuenta.id}`, repositorio)

    await usuario.click(await screen.findByRole('button', { name: 'Borrar' }))
    await usuario.click(screen.getByRole('button', { name: 'Sí, borrar' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('No se puede borrar: esta cuenta tiene operaciones cargadas')
    await irALaTabla(usuario, 'Cuentas')
    expect(await screen.findByRole('link', { name: /Banco Uno/ })).toBeInTheDocument()
  })

  it('sin personas, pide cargar una antes', async () => {
    abrirApp('/cuentas/nueva')
    expect(await screen.findByText(/primero cargá a su dueño/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Nueva persona' })).toHaveAttribute('href', '/personas/nueva')
  })

  it('si la cuenta ya no existe, lo dice', async () => {
    abrirApp('/cuentas/no-existe')
    expect(await screen.findByRole('alert')).toHaveTextContent('No se encontró. Puede que alguien lo haya borrado')
  })

  it('C138. el detalle ya no muestra la posición: lleva a Inversiones filtrada por la cuenta y a cargar una operación', async () => {
    const { repositorio, cuenta } = await conEjemplo()
    const listar = vi.spyOn(repositorio, 'listar')
    abrirApp(`/cuentas/${cuenta.id}`, repositorio)

    expect(await screen.findByRole('link', { name: 'Ver sus inversiones' })).toHaveAttribute('href', `/inversiones?cuenta=${cuenta.id}`)
    expect(screen.getByRole('link', { name: 'Nueva operación' })).toHaveAttribute('href', `/operaciones/nueva?cuenta=${cuenta.id}`)
    expect(screen.queryByRole('heading', { name: 'Posición' })).not.toBeInTheDocument()
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
    expect(listar).not.toHaveBeenCalledWith('posicion')
  })
})

describe('tarjetas de crédito (resumen de tarjeta T8)', () => {
  it('se ven debajo de las cuentas, con su dueño', async () => {
    const { repositorio, beto } = await conEjemplo()
    await repositorio.crear('tarjeta', { persona_id: beto.id, nombre: 'Visa de ejemplo' })
    abrirApp('/cuentas', repositorio)

    expect(await screen.findByRole('heading', { name: 'Tarjetas de crédito' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Visa de ejemplo/ })).toHaveTextContent('De Beto')
  })

  it('sin tarjetas lo dice, y se llega a cargar una aunque no haya cuentas', async () => {
    const repositorio = crearRepositorioFalso()
    abrirApp('/cuentas', repositorio)
    expect(await screen.findByText('Todavía no hay tarjetas cargadas.')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Nueva tarjeta' })).toHaveAttribute('href', '/cuentas/tarjetas/nueva')
  })

  it('no se guarda sin dueño ni nombre (C181)', async () => {
    const { repositorio } = await conEjemplo()
    const crear = vi.spyOn(repositorio, 'crear')
    const { usuario } = abrirApp('/cuentas/tarjetas/nueva', repositorio)

    await usuario.click(await screen.findByRole('button', { name: 'Guardar' }))

    expect(screen.getByLabelText('Dueño')).toHaveAccessibleDescription('Elegí una persona')
    expect(screen.getByLabelText('Nombre')).toHaveAccessibleDescription(/Poné un nombre/)
    expect(crear).not.toHaveBeenCalled()
  })

  it('se carga una tarjeta y aparece en la lista con su dueño', async () => {
    const { repositorio } = await conEjemplo()
    const { usuario } = abrirApp('/cuentas/tarjetas/nueva', repositorio)

    await usuario.selectOptions(await screen.findByLabelText('Dueño'), 'Ana')
    await usuario.type(screen.getByLabelText('Nombre'), ' Master de ejemplo ')
    await usuario.click(screen.getByRole('button', { name: 'Guardar' }))

    expect(await screen.findByRole('link', { name: /Master de ejemplo/ })).toHaveTextContent('De Ana')
    expect(await repositorio.listar('tarjeta')).toEqual([expect.objectContaining({ nombre: 'Master de ejemplo' })])
  })

  it('se edita desde su detalle', async () => {
    const { repositorio, ana } = await conEjemplo()
    const tarjeta = await repositorio.crear('tarjeta', { persona_id: ana.id, nombre: 'Visa de ejemplo' })
    const { usuario } = abrirApp(`/cuentas/tarjetas/${tarjeta.id}`, repositorio)

    const nombre = await screen.findByLabelText('Nombre')
    await usuario.clear(nombre)
    await usuario.type(nombre, 'Visa nueva')
    await usuario.click(screen.getByRole('button', { name: 'Guardar' }))

    expect(await screen.findByRole('link', { name: /Visa nueva/ })).toBeInTheDocument()
  })

  it('una tarjeta con resúmenes muestra por qué no se puede borrar', async () => {
    const { repositorio, ana } = await conEjemplo()
    const tarjeta = await repositorio.crear('tarjeta', { persona_id: ana.id, nombre: 'Visa de ejemplo' })
    const categoria = await repositorio.crear('tipo_gasto', { nombre: 'Tarjeta' })
    await repositorio.guardarResumenDeTarjeta(tarjeta.id, categoria.id, RESUMEN)
    const { usuario } = abrirApp(`/cuentas/tarjetas/${tarjeta.id}`, repositorio)

    await usuario.click(await screen.findByRole('button', { name: 'Borrar' }))
    await usuario.click(screen.getByRole('button', { name: 'Sí, borrar' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('No se puede borrar: esta tarjeta tiene resúmenes cargados')
    expect(await repositorio.listar('tarjeta')).toHaveLength(1)
  })

  it('si la tarjeta ya no existe, lo dice', async () => {
    abrirApp('/cuentas/tarjetas/no-existe')
    expect(await screen.findByRole('alert')).toHaveTextContent('No se encontró. Puede que alguien lo haya borrado')
  })
})
