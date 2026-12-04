// T8 (precio de los FCI). Cada FCI de la posición de una cuenta abre su
// evolución: el gráfico de la tenencia contra lo invertido y el rinde del fondo.
import { screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { abrirApp, cargarEjemplo } from '../../../tests/interfaz/abrir-app.tsx'
import { crearRepositorioFalso } from '../../../tests/interfaz/repositorio-falso.ts'
import type { Fila, Origen, PuntoDeEvolucion, Repositorio, RindeDelFondo } from '../../datos/repositorio.ts'

const SIN_PRECIO = { fecha_valor: null, valor: null, rendimiento: null, rendimiento_pct: null, sin_codigo_cafci: false }
const DIAS: PuntoDeEvolucion[] = [
  { fecha: '2026-10-20', valor: 2_000_000, invertido: 2_000_000 },
  { fecha: '2026-10-21', valor: 2_010_000, invertido: 2_000_000 },
  { fecha: '2026-10-22', valor: 2_020_000, invertido: 2_000_000 },
]
const RINDE: RindeDelFondo = { rinde_30_dias: 0.021, desde_30_dias: '2026-11-03', rinde_total: 0.03, desde_total: '2026-10-20' }

const filaDe = (tabla: HTMLElement, ticker: string) => within(tabla).getByText(ticker).closest('tr')!

async function conFondos() {
  const evolucion: Record<string, PuntoDeEvolucion[]> = {}
  const rinde: Record<string, RindeDelFondo> = {}
  const repositorio = crearRepositorioFalso({ evolucion, rinde })
  const ejemplo = await cargarEjemplo(repositorio)
  const { cuenta } = ejemplo
  const aapl = await repositorio.crear('instrumento', { tipo: 'CEDEAR', ticker: 'AAPL', nombre: 'Apple', moneda: 'ARS' })
  const fondo = await repositorio.crear('instrumento', { tipo: 'FCI', ticker: 'FONDO', nombre: 'Fondo Ejemplo', moneda: 'ARS' })
  const sinCodigo = await repositorio.crear('instrumento', { tipo: 'FCI', ticker: 'SINCOD', nombre: 'Sin código', moneda: 'ARS' })
  const base = { cuenta_id: cuenta.id, persona_id: cuenta.persona_id, cantidad: 1000, costo: 2_000_000, ...SIN_PRECIO, moneda: 'ARS' as const }
  const listar = repositorio.listar.bind(repositorio)
  vi.spyOn(repositorio, 'listar').mockImplementation((async (origen: Origen) =>
    origen === 'posicion'
      ? ([
          { ...base, instrumento_id: aapl.id },
          { ...base, instrumento_id: fondo.id },
          { ...base, instrumento_id: sinCodigo.id, sin_codigo_cafci: true },
        ] satisfies Fila<'posicion'>[])
      : listar(origen)) as Repositorio['listar'])
  evolucion[`${cuenta.id}|${fondo.id}`] = DIAS
  rinde[fondo.id] = RINDE
  const { usuario } = abrirApp(`/cuentas/${cuenta.id}`, repositorio)
  const posicion = await screen.findByRole('table', { name: 'Posición' })
  return { usuario, posicion, fondo, cuenta, evolucion, repositorio }
}

describe('evolución de un FCI en la posición de la cuenta', () => {
  it('C114. un FCI con código tiene "Ver evolución", y al abrirla muestra el gráfico y el rinde del fondo', async () => {
    const { usuario, posicion } = await conFondos()
    const boton = within(filaDe(posicion, 'FONDO')).getByRole('button', { name: 'Ver evolución de FONDO' })
    expect(boton).toHaveAttribute('aria-expanded', 'false')
    await usuario.click(boton)
    expect(boton).toHaveAttribute('aria-expanded', 'true')
    expect(await screen.findByRole('img', { name: /Evolución de FONDO/ })).toBeInTheDocument()
    expect(screen.getByText('+2,1% desde el 03/11')).toBeInTheDocument()
    expect(screen.getByText('Valor de la tenencia')).toBeInTheDocument()
  })

  it('el botón vuelve a cerrar el gráfico', async () => {
    const { usuario, posicion } = await conFondos()
    const boton = within(filaDe(posicion, 'FONDO')).getByRole('button', { name: 'Ver evolución de FONDO' })
    await usuario.click(boton)
    await screen.findByRole('img', { name: /Evolución de FONDO/ })
    await usuario.click(boton)
    expect(screen.queryByRole('img', { name: /Evolución de FONDO/ })).not.toBeInTheDocument()
    expect(boton).toHaveAttribute('aria-expanded', 'false')
  })

  it('un instrumento que no es FCI no tiene el botón', async () => {
    const { posicion } = await conFondos()
    expect(within(filaDe(posicion, 'AAPL')).queryByRole('button')).not.toBeInTheDocument()
  })

  it('un FCI sin código CAFCI no tiene el botón: ahí ya dice qué falta (C39)', async () => {
    const { posicion } = await conFondos()
    const fila = filaDe(posicion, 'SINCOD')
    expect(within(fila).queryByRole('button')).not.toBeInTheDocument()
    expect(within(fila).getByRole('link', { name: 'Falta el código CAFCI' })).toBeInTheDocument()
  })

  it('C117. con menos de dos días con valor no hay gráfico y dice cuándo aparece', async () => {
    const { usuario, posicion, evolucion, cuenta, fondo } = await conFondos()
    evolucion[`${cuenta.id}|${fondo.id}`] = [DIAS[0]!]
    await usuario.click(within(filaDe(posicion, 'FONDO')).getByRole('button', { name: 'Ver evolución de FONDO' }))
    expect(await screen.findByText('El gráfico aparece cuando haya dos días con valor')).toBeInTheDocument()
    expect(screen.queryByRole('img', { name: /Evolución de FONDO/ })).not.toBeInTheDocument()
  })
})
