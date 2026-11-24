import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import type { Moneda } from '../dominio/moneda.ts'
import type { ParteDelReparto } from '../dominio/reparto.ts'
import { RepartoDeGastos } from './RepartoDeGastos.tsx'

// Intl separa el símbolo del número con un espacio duro (U+00A0).
const sinEspacioDuro = (texto: string | null) => (texto ?? '').replace(/ /g, ' ')

const REPARTO: ParteDelReparto[] = [
  { categoriaId: 'comida', nombre: 'Comida', total: '500.00', fraccion: 0.5 },
  { categoriaId: 'nafta', nombre: 'Nafta', total: '300.00', fraccion: 0.3 },
  { categoriaId: 'servicios', nombre: 'Servicios', total: '200.00', fraccion: 0.2 },
]

type Opciones = { reparto?: ParteDelReparto[]; moneda?: Moneda; monedas?: Moneda[]; categoria?: string }

function dibujar({ reparto = REPARTO, moneda = 'ARS', monedas = ['ARS', 'USD'], categoria = '' }: Opciones = {}) {
  const alElegirMoneda = vi.fn()
  const alElegirCategoria = vi.fn()
  const usuario = userEvent.setup()
  const { container } = render(
    <RepartoDeGastos
      reparto={reparto}
      moneda={moneda}
      monedas={monedas}
      categoria={categoria}
      alElegirMoneda={alElegirMoneda}
      alElegirCategoria={alElegirCategoria}
    />,
  )
  return { container, usuario, alElegirMoneda, alElegirCategoria }
}

const barras = () => within(screen.getByRole('list', { name: 'Gastos por categoría' })).getAllByRole('button')
const relleno = (barra: HTMLElement) => barra.querySelector<HTMLElement>('.reparto-relleno')!

describe('RepartoDeGastos (C90)', () => {
  it('muestra una barra por categoría, en orden, con su nombre, su monto y su parte', () => {
    dibujar()
    const [comida, nafta, servicios] = barras()
    expect(barras()).toHaveLength(3)
    expect(sinEspacioDuro(comida!.textContent)).toContain('Comida')
    expect(sinEspacioDuro(comida!.textContent)).toContain('$ 500,00')
    expect(sinEspacioDuro(comida!.textContent)).toContain('50%')
    expect(sinEspacioDuro(nafta!.textContent)).toContain('Nafta')
    expect(sinEspacioDuro(nafta!.textContent)).toContain('30%')
    expect(sinEspacioDuro(servicios!.textContent)).toContain('$ 200,00')
    expect(sinEspacioDuro(servicios!.textContent)).toContain('20%')
  })

  it('un lector de pantalla lee cada barra con su nombre, su monto y su parte, separados', () => {
    dibujar()
    expect(sinEspacioDuro(barras()[0]!.getAttribute('aria-label'))).toBe('Comida, $ 500,00, 50%')
  })

  it('la barra más grande ocupa todo el riel y las demás, su parte de la más grande', () => {
    dibujar()
    const [comida, nafta] = barras()
    expect(relleno(comida!).style.width).toBe('100%')
    expect(relleno(nafta!).style.width).toBe('60%')
  })
})

describe('una moneda a la vez (C91, regla 2)', () => {
  it('con las dos monedas, se elige con Pesos y Dólares', async () => {
    const { usuario, alElegirMoneda } = dibujar()
    const selector = screen.getByRole('group', { name: 'Moneda del gráfico' })
    expect(within(selector).getByRole('button', { name: 'Pesos' })).toHaveAttribute('aria-pressed', 'true')
    expect(within(selector).getByRole('button', { name: 'Dólares' })).toHaveAttribute('aria-pressed', 'false')

    await usuario.click(within(selector).getByRole('button', { name: 'Dólares' }))
    expect(alElegirMoneda).toHaveBeenCalledWith('USD')
  })

  it('en pesos, ningún monto del gráfico está en dólares', () => {
    const { container } = dibujar({ moneda: 'ARS' })
    expect(container.textContent).not.toContain('US$')
  })

  it('en dólares, los montos llevan US$', () => {
    dibujar({ moneda: 'USD' })
    expect(sinEspacioDuro(barras()[0]!.textContent)).toContain('US$ 500,00')
  })
})

describe('con una sola moneda (C92)', () => {
  it('no hay botones de moneda y se lee cuál es', () => {
    dibujar({ moneda: 'USD', monedas: ['USD'] })
    expect(screen.queryByRole('group', { name: 'Moneda del gráfico' })).not.toBeInTheDocument()
    expect(screen.getByText('En dólares')).toBeInTheDocument()
  })
})

describe('una categoría chica (C97)', () => {
  it('dice "menos de 1%" y su barra tiene ancho', () => {
    dibujar({
      reparto: [
        { categoriaId: 'comida', nombre: 'Comida', total: '996.00', fraccion: 0.996 },
        { categoriaId: 'nafta', nombre: 'Nafta', total: '4.00', fraccion: 0.004 },
      ],
    })
    const nafta = barras()[1]!
    expect(nafta).toHaveTextContent('menos de 1%')
    expect(parseFloat(relleno(nafta).style.width)).toBeGreaterThan(0)
  })
})

describe('elegir una categoría (C98, C99)', () => {
  it('tocar una barra avisa su categoría', async () => {
    const { usuario, alElegirCategoria } = dibujar()
    await usuario.click(barras()[1]!)
    expect(alElegirCategoria).toHaveBeenCalledWith('nafta')
  })

  it('la elegida queda marcada, y tocarla de nuevo quita la elección', async () => {
    const { usuario, alElegirCategoria } = dibujar({ categoria: 'nafta' })
    const [comida, nafta] = barras()
    expect(nafta).toHaveAttribute('aria-pressed', 'true')
    expect(comida).toHaveAttribute('aria-pressed', 'false')

    await usuario.click(nafta!)
    expect(alElegirCategoria).toHaveBeenCalledWith('')
  })
})
