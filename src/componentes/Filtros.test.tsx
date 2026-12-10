// T4 (menú e Inversiones). Los filtros de persona y cuenta, compartidos por
// Operaciones e Inversiones. Van en la dirección (C134), con una persona solo
// se ofrecen sus cuentas (C130), y un id que ya no existe se ignora y se avisa.
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, useLocation } from 'react-router'
import { describe, expect, it } from 'vitest'
import type { Fila } from '../datos/repositorio.ts'
import { FiltrosDePersonaYCuenta, useFiltros } from './Filtros.tsx'

const persona = (id: string, nombre: string) => ({ id, nombre }) as Fila<'persona'>
const cuenta = (id: string, personaId: string, entidad: string) =>
  ({ id, persona_id: personaId, entidad, nombre: null }) as Fila<'cuenta'>

const PERSONAS = [persona('ana', 'Ana'), persona('beto', 'Beto')]
const CUENTAS = [cuenta('c-ana', 'ana', 'Banco Uno'), cuenta('c-beto', 'beto', 'Billetera Dos')]

function Prueba() {
  const { filtro: pedido, cambiar } = useFiltros(['persona', 'cuenta'])
  const { pathname, search } = useLocation()
  return (
    <>
      <FiltrosDePersonaYCuenta pedido={pedido} cambiar={cambiar} personas={PERSONAS} cuentas={CUENTAS}>
        {(filtro) => <p data-testid="vale">{`${filtro.persona}|${filtro.cuenta}`}</p>}
      </FiltrosDePersonaYCuenta>
      <p data-testid="direccion">{pathname + search}</p>
    </>
  )
}

function abrir(direccion: string) {
  const usuario = userEvent.setup()
  render(
    <MemoryRouter initialEntries={[direccion]}>
      <Prueba />
    </MemoryRouter>,
  )
  return usuario
}

const vale = () => screen.getByTestId('vale').textContent
const direccion = () => screen.getByTestId('direccion').textContent

describe('filtros de persona y cuenta', () => {
  it('arrancan con lo que dice la dirección (C134)', () => {
    abrir('/inversiones?persona=beto')
    expect(screen.getByLabelText('Persona')).toHaveValue('beto')
    expect(vale()).toBe('beto|')
  })

  it('elegir una persona la pone en la dirección y deja solo sus cuentas (C130)', async () => {
    const usuario = abrir('/inversiones')
    await usuario.selectOptions(screen.getByLabelText('Persona'), 'ana')

    expect(direccion()).toBe('/inversiones?persona=ana')
    expect(within(screen.getByLabelText('Cuenta')).getAllByRole('option').map((o) => o.textContent)).toEqual([
      'Todas',
      'Banco Uno (de Ana)',
    ])
  })

  it('al cambiar de persona, la cuenta elegida se suelta si no es suya', async () => {
    const usuario = abrir('/inversiones?cuenta=c-ana')
    await usuario.selectOptions(screen.getByLabelText('Persona'), 'beto')
    expect(vale()).toBe('beto|')
  })

  it('una persona que ya no existe se ignora y se avisa', () => {
    abrir('/inversiones?persona=borrada')
    expect(vale()).toBe('|')
    expect(screen.getByRole('status')).toHaveTextContent('Esa persona ya no existe. Se ve todo.')
    expect(screen.getByLabelText('Persona')).toHaveValue('')
  })

  it('una cuenta que ya no existe se ignora y se avisa', () => {
    abrir('/inversiones?persona=ana&cuenta=borrada')
    expect(vale()).toBe('ana|')
    expect(screen.getByRole('status')).toHaveTextContent('Esa cuenta ya no existe. Se ve todo.')
  })

  it('después de avisar, elegir otro filtro saca de la dirección lo que ya no existe', async () => {
    const usuario = abrir('/inversiones?persona=borrada')
    await usuario.selectOptions(screen.getByLabelText('Cuenta'), 'c-beto')
    expect(direccion()).toBe('/inversiones?cuenta=c-beto')
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
  })

  it('una cuenta que no es de la persona elegida se suelta, como al cambiar de persona (C130)', () => {
    abrir('/inversiones?persona=ana&cuenta=c-beto')
    expect(vale()).toBe('ana|')
    expect(screen.getByLabelText('Cuenta')).toHaveValue('')
  })

  it('con filtros, se pueden sacar todos de una vez', async () => {
    const usuario = abrir('/inversiones?persona=ana&cuenta=c-ana')
    await usuario.click(screen.getByRole('button', { name: 'Sacar los filtros' }))
    expect(direccion()).toBe('/inversiones')
    expect(screen.queryByRole('button', { name: 'Sacar los filtros' })).not.toBeInTheDocument()
  })
})
