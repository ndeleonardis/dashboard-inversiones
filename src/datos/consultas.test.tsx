import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { crearRepositorioFalso } from '../../tests/interfaz/repositorio-falso.ts'
import { useCambios, useInversiones, useListas, useOperacionesVigentes, useResumenMes } from './consultas.ts'
import { ProveedorDeRepositorio } from './contexto.tsx'

function Resumen() {
  const cargado = useResumenMes('2026-10-01')
  return <p>{cargado.estado === 'listo' ? 'Resumen a la vista' : 'Cargando'}</p>
}

function Cambios({ id }: { id: string }) {
  const { editar, borrar } = useCambios()
  return (
    <>
      <button type="button" onClick={() => void editar('gasto', id, { monto: '200' })}>
        Editar
      </button>
      <button type="button" onClick={() => void borrar('gasto', id)}>
        Borrar
      </button>
    </>
  )
}

describe('consultas', () => {
  it('después de editar o borrar un gasto, el resumen se vuelve a pedir (C19)', async () => {
    const repositorio = crearRepositorioFalso()
    const gasto = await repositorio.crear('gasto', {
      tipo_gasto_id: crypto.randomUUID(),
      fecha: '2026-10-05',
      monto: '100',
      moneda: 'ARS',
    })
    const resumenMes = vi.spyOn(repositorio, 'resumenMes')
    const usuario = userEvent.setup()
    render(
      <QueryClientProvider client={new QueryClient()}>
        <ProveedorDeRepositorio repositorio={repositorio}>
          <Resumen />
          <Cambios id={gasto.id} />
        </ProveedorDeRepositorio>
      </QueryClientProvider>,
    )

    await screen.findByText('Resumen a la vista')
    expect(resumenMes).toHaveBeenCalledTimes(1)
    expect(resumenMes).toHaveBeenCalledWith('2026-10-01')

    await usuario.click(screen.getByRole('button', { name: 'Editar' }))
    await waitFor(() => expect(resumenMes).toHaveBeenCalledTimes(2))

    await usuario.click(screen.getByRole('button', { name: 'Borrar' }))
    await waitFor(() => expect(resumenMes).toHaveBeenCalledTimes(3))
  })
})

function Inversiones() {
  const cargado = useInversiones({ persona: 'p1' })
  const vigentes = useOperacionesVigentes('i1')
  return <p>{cargado.estado === 'listo' && vigentes.estado === 'listo' ? 'Inversiones a la vista' : 'Cargando'}</p>
}

function NuevaOperacion() {
  const { crear } = useCambios()
  return (
    <button
      type="button"
      onClick={() =>
        void crear('operacion', {
          cuenta_id: 'c1',
          instrumento_id: 'i1',
          tipo: 'COMPRA',
          fecha: '2026-10-05',
          cantidad: '1',
          precio_unitario: '10',
          moneda: 'ARS',
        })
      }
    >
      Comprar
    </button>
  )
}

describe('Inversiones', () => {
  it('después de cargar una operación, Inversiones, sus totales y el detalle se vuelven a pedir (C13)', async () => {
    const repositorio = crearRepositorioFalso()
    const inversiones = vi.spyOn(repositorio, 'inversiones')
    const totales = vi.spyOn(repositorio, 'totalesDeInversiones')
    const vigentes = vi.spyOn(repositorio, 'operacionesVigentes')
    const usuario = userEvent.setup()
    render(
      <QueryClientProvider client={new QueryClient()}>
        <ProveedorDeRepositorio repositorio={repositorio}>
          <Inversiones />
          <NuevaOperacion />
        </ProveedorDeRepositorio>
      </QueryClientProvider>,
    )

    await screen.findByText('Inversiones a la vista')
    expect(inversiones).toHaveBeenCalledWith({ persona: 'p1' })
    expect(totales).toHaveBeenCalledWith({ persona: 'p1' })
    expect(vigentes).toHaveBeenCalledWith('i1')

    await usuario.click(screen.getByRole('button', { name: 'Comprar' }))
    await waitFor(() => {
      expect(inversiones).toHaveBeenCalledTimes(2)
      expect(totales).toHaveBeenCalledTimes(2)
      expect(vigentes).toHaveBeenCalledTimes(2)
    })
  })
})

describe('cuando falla la conexión', () => {
  function Gastos() {
    const cargado = useListas({ gastos: 'gasto' })
    return <p>{cargado.estado === 'listo' ? `Gastos: ${cargado.datos.gastos.length}` : cargado.estado}</p>
  }

  async function abrir() {
    const repositorio = crearRepositorioFalso()
    await repositorio.crear('gasto', { tipo_gasto_id: crypto.randomUUID(), fecha: '2026-10-05', monto: '100', moneda: 'ARS' })
    // Sin reintentos, para no esperar los de TanStack.
    const consultas = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(
      <QueryClientProvider client={consultas}>
        <ProveedorDeRepositorio repositorio={repositorio}>
          <Gastos />
        </ProveedorDeRepositorio>
      </QueryClientProvider>,
    )
    return { repositorio, consultas }
  }

  it('si falla una recarga, siguen los datos que ya había, así un formulario no pierde lo escrito', async () => {
    const { repositorio, consultas } = await abrir()
    await screen.findByText('Gastos: 1')

    vi.spyOn(repositorio, 'listar').mockRejectedValue(new TypeError('Failed to fetch'))
    await act(() => consultas.invalidateQueries())
    await waitFor(() => expect(consultas.getQueryState(['listar', 'gasto'])?.status).toBe('error'))
    // TanStack avisa del error a la pantalla en la vuelta siguiente.
    await act(() => new Promise((listo) => setTimeout(listo, 20)))
    expect(screen.getByText('Gastos: 1')).toBeInTheDocument()
  })

  it('si falla la primera carga, avisa el error', async () => {
    const repositorio = crearRepositorioFalso()
    vi.spyOn(repositorio, 'listar').mockRejectedValue(new TypeError('Failed to fetch'))
    render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <ProveedorDeRepositorio repositorio={repositorio}>
          <Gastos />
        </ProveedorDeRepositorio>
      </QueryClientProvider>,
    )
    expect(await screen.findByText('error')).toBeInTheDocument()
  })
})
