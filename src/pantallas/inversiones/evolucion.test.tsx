// T6 (menú e Inversiones). El botón "Ver evolución" de un FCI está en cada
// cuenta del detalle de Inversiones, no en la fila sumada ni en las compras
// (C137). El gráfico y el rinde son los de esa cuenta, como antes (C114).
import { screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { abrirApp, cargarEjemplo, TIPOS_DE_INSTRUMENTO } from '../../../tests/interfaz/abrir-app.tsx'
import { crearRepositorioFalso } from '../../../tests/interfaz/repositorio-falso.ts'
import type { FilaDeInversion, PuntoDeEvolucion, RindeDelFondo } from '../../datos/repositorio.ts'

const SIN_PRECIO = { fecha_valor: null, valor: null, rendimiento: null, rendimiento_pct: null }
const DIAS: PuntoDeEvolucion[] = [
  { fecha: '2026-10-20', valor: 2_000_000, invertido: 2_000_000 },
  { fecha: '2026-10-21', valor: 2_010_000, invertido: 2_000_000 },
  { fecha: '2026-10-22', valor: 2_020_000, invertido: 2_000_000 },
]
const RINDE: RindeDelFondo = { rinde_30_dias: 0.021, desde_30_dias: '2026-11-03', rinde_total: 0.03, desde_total: '2026-10-20' }

async function conFondos() {
  const evolucion: Record<string, PuntoDeEvolucion[]> = {}
  const rinde: Record<string, RindeDelFondo> = {}
  const posicion: unknown[] = []
  const inversiones: Record<string, FilaDeInversion[]> = {}
  const repositorio = crearRepositorioFalso({ tipo_instrumento: TIPOS_DE_INSTRUMENTO, evolucion, rinde, inversiones })
  const { cuenta } = await cargarEjemplo(repositorio)
  const aapl = await repositorio.crear('instrumento', { tipo: 'CEDEAR', ticker: 'AAPL', nombre: 'Apple', moneda: 'ARS' })
  const fondo = await repositorio.crear('instrumento', { tipo: 'FCI', ticker: 'FONDO', nombre: 'Fondo Ejemplo', moneda: 'ARS' })
  const sinCodigo = await repositorio.crear('instrumento', { tipo: 'FCI', ticker: 'SINCOD', nombre: 'Sin código', moneda: 'ARS' })
  const instrumentos = [
    { instrumento: aapl, tipo: 'CEDEAR', sin_codigo_cafci: false },
    { instrumento: fondo, tipo: 'FCI', sin_codigo_cafci: false },
    { instrumento: sinCodigo, tipo: 'FCI', sin_codigo_cafci: true },
  ]
  inversiones['|'] = instrumentos.map(({ instrumento, tipo, sin_codigo_cafci }) => ({
    instrumento_id: instrumento.id,
    tipo,
    moneda: 'ARS',
    cantidad: 1000,
    costo: 2_000_000,
    precio_promedio: 2000,
    precio_actual: null,
    ...SIN_PRECIO,
    sin_codigo_cafci,
  }))
  for (const { instrumento, sin_codigo_cafci } of instrumentos) {
    posicion.push({
      cuenta_id: cuenta.id,
      persona_id: cuenta.persona_id,
      instrumento_id: instrumento.id,
      moneda: 'ARS',
      cantidad: 1000,
      costo: 2_000_000,
      ...SIN_PRECIO,
      sin_codigo_cafci,
    })
  }
  const conPosicion = crearRepositorioFalso({
    tipo_instrumento: TIPOS_DE_INSTRUMENTO,
    persona: await repositorio.listar('persona'),
    tipo_cuenta: await repositorio.listar('tipo_cuenta'),
    cuenta: await repositorio.listar('cuenta'),
    instrumento: await repositorio.listar('instrumento'),
    posicion: posicion as never,
    evolucion,
    rinde,
    inversiones,
  })
  evolucion[`${cuenta.id}|${fondo.id}`] = DIAS
  rinde[fondo.id] = RINDE
  const { usuario } = abrirApp('/inversiones', conPosicion)
  const abrir = async (ticker: string) => {
    await usuario.click(await screen.findByRole('button', { name: `Ver el detalle de ${ticker}` }))
    return screen.findByRole('region', { name: 'Banco Uno · Caja de ahorro (de Ana)' })
  }
  return { usuario, abrir, fondo, cuenta, evolucion }
}

describe('evolución de un FCI en el detalle de Inversiones', () => {
  it('C137, C114. el botón está en la cuenta, y al abrirlo muestra el gráfico y el rinde del fondo', async () => {
    const { usuario, abrir } = await conFondos()
    const cuenta = await abrir('FONDO')
    const boton = within(cuenta).getByRole('button', { name: 'Ver evolución de FONDO' })
    expect(boton).toHaveAttribute('aria-expanded', 'false')
    await usuario.click(boton)
    expect(boton).toHaveAttribute('aria-expanded', 'true')
    expect(await screen.findByRole('img', { name: /Evolución de FONDO/ })).toBeInTheDocument()
    expect(screen.getByText('+2,1% desde el 03/11')).toBeInTheDocument()
  })

  it('C137. la fila sumada no tiene el botón de evolución', async () => {
    await conFondos()
    await screen.findByRole('button', { name: 'Ver el detalle de FONDO' })
    expect(screen.queryByRole('button', { name: 'Ver evolución de FONDO' })).not.toBeInTheDocument()
  })

  it('el botón vuelve a cerrar el gráfico', async () => {
    const { usuario, abrir } = await conFondos()
    const boton = within(await abrir('FONDO')).getByRole('button', { name: 'Ver evolución de FONDO' })
    await usuario.click(boton)
    await screen.findByRole('img', { name: /Evolución de FONDO/ })
    await usuario.click(boton)
    expect(screen.queryByRole('img', { name: /Evolución de FONDO/ })).not.toBeInTheDocument()
  })

  it('un instrumento que no es FCI no tiene el botón', async () => {
    const { abrir } = await conFondos()
    expect(within(await abrir('AAPL')).queryByRole('button', { name: /Ver evolución/ })).not.toBeInTheDocument()
  })

  it('un FCI sin código CAFCI no tiene el botón: ahí ya dice qué falta (C39)', async () => {
    const { abrir } = await conFondos()
    expect(within(await abrir('SINCOD')).queryByRole('button', { name: /Ver evolución/ })).not.toBeInTheDocument()
  })

  it('C117. con menos de dos días con valor no hay gráfico y dice cuándo aparece', async () => {
    const { usuario, abrir, evolucion, cuenta, fondo } = await conFondos()
    evolucion[`${cuenta.id}|${fondo.id}`] = [DIAS[0]!]
    await usuario.click(within(await abrir('FONDO')).getByRole('button', { name: 'Ver evolución de FONDO' }))
    expect(await screen.findByText('El gráfico aparece cuando haya dos días con valor')).toBeInTheDocument()
    expect(screen.queryByRole('img', { name: /Evolución de FONDO/ })).not.toBeInTheDocument()
  })
})
