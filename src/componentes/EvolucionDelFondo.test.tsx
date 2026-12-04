import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import type { RindeDelFondo } from '../datos/repositorio.ts'
import { EvolucionDelFondo } from './EvolucionDelFondo.tsx'

const DIAS = [
  { fecha: '2026-10-20', valor: 2_000_000, invertido: 2_000_000 },
  { fecha: '2026-10-21', valor: 2_010_000, invertido: 2_000_000 },
  { fecha: '2026-10-22', valor: 2_020_000, invertido: 2_000_000 },
]
const RINDE: RindeDelFondo = { rinde_30_dias: 0.021, desde_30_dias: '2026-11-03', rinde_total: 0.03, desde_total: '2026-10-20' }
const SIN_RINDE: RindeDelFondo = { rinde_30_dias: null, desde_30_dias: null, rinde_total: null, desde_total: null }

const tenencia = (c: HTMLElement) => [...c.querySelectorAll<SVGCircleElement>('circle.grafico-punto')]
const invertido = (c: HTMLElement) => [...c.querySelectorAll<SVGCircleElement>('circle.evolucion-punto-invertido')]
const y = (puntos: SVGCircleElement[]) => puntos.map((p) => Number(p.getAttribute('cy')))
const x = (puntos: SVGCircleElement[]) => puntos.map((p) => Number(p.getAttribute('cx')))

function dibujar(puntos = DIAS, rinde: RindeDelFondo | null = RINDE, moneda: 'ARS' | 'USD' = 'ARS') {
  return render(<EvolucionDelFondo nombre="Fondo Ejemplo" moneda={moneda} puntos={puntos} rinde={rinde} />)
}

describe('EvolucionDelFondo: el gráfico (C114)', () => {
  it('dibuja dos líneas, la tenencia y lo invertido, con un punto por cada día con valor', () => {
    const { container } = dibujar()
    expect(container.querySelector('path.evolucion-tenencia')).not.toBeNull()
    expect(container.querySelector('path.evolucion-invertido')).not.toBeNull()
    expect(tenencia(container).map((p) => p.dataset.fecha)).toEqual(['2026-10-20', '2026-10-21', '2026-10-22'])
    expect(invertido(container)).toHaveLength(3)
  })

  it('cada línea se nombra en la leyenda, con palabras: no depende del color', () => {
    dibujar()
    expect(screen.getByText('Valor de la tenencia')).toBeInTheDocument()
    expect(screen.getByText('Lo invertido')).toBeInTheDocument()
  })

  it('lee el último día, con su fecha y la moneda del fondo, y cambia al apuntar a otro', () => {
    const { container } = dibujar()
    const lectura = screen.getByRole('status')
    expect(lectura).toHaveTextContent('22/10/2026')
    expect(lectura).toHaveTextContent('$ 2.020.000,00')
    expect(lectura).toHaveTextContent('$ 2.000.000,00')
    fireEvent.focus(tenencia(container)[0]!)
    expect(lectura).toHaveTextContent('20/10/2026')
  })

  it('regla 2. un fondo en dólares muestra dólares, nunca pesos', () => {
    dibujar([{ fecha: '2026-10-20', valor: 1500, invertido: 1400 }, { fecha: '2026-10-21', valor: 1510, invertido: 1400 }], SIN_RINDE, 'USD')
    expect(screen.getByRole('status')).toHaveTextContent('US$ 1.510,00')
    expect(screen.getByRole('status').textContent).not.toMatch(/(^|[^S])\$ /)
  })

  it('se describe en texto para quien no ve el gráfico', () => {
    dibujar()
    expect(
      // Intl separa el signo de la cifra con un espacio duro.
      screen.getByRole('img', {
        name: (nombre) =>
          nombre.replace(/ /g, ' ') ===
          'Evolución de Fondo Ejemplo: el 22/10/2026 la tenencia vale $ 2.020.000,00 y lo invertido es $ 2.000.000,00',
      }),
    ).toBeInTheDocument()
  })

  it('el orden de llegada no importa: se dibuja por fecha', () => {
    const { container } = dibujar([...DIAS].reverse())
    expect(tenencia(container).map((p) => p.dataset.fecha)).toEqual(['2026-10-20', '2026-10-21', '2026-10-22'])
  })

  it('mide lo mismo las dos líneas: el rendimiento es la distancia entre ellas', () => {
    const { container } = dibujar()
    const [t0, , t2] = y(tenencia(container))
    const [i0, , i2] = y(invertido(container))
    expect(i0).toBe(t0) // el primer día valen lo mismo
    expect(i2! - t2!).toBeGreaterThan(0) // la tenencia quedó arriba (menor y)
  })
})

describe('EvolucionDelFondo: compras, ventas y días sin valor (C115, C116)', () => {
  it('C115. una compra sube las dos líneas ese día, y la distancia entre ellas no salta', () => {
    const { container } = dibujar([
      { fecha: '2026-10-20', valor: 2_000_000, invertido: 2_000_000 },
      { fecha: '2026-10-21', valor: 2_010_000, invertido: 2_000_000 },
      { fecha: '2026-10-22', valor: 4_040_000, invertido: 4_020_000 },
      { fecha: '2026-10-23', valor: 4_060_000, invertido: 4_020_000 },
    ])
    const t = y(tenencia(container))
    const i = y(invertido(container))
    expect(t[2]).toBeLessThan(t[1]!)
    expect(i[2]).toBeLessThan(i[1]!)
    // Una compra no es ganancia: el día de la compra la brecha sigue siendo la de antes (10.000 → 20.000).
    expect(i[2]! - t[2]!).toBeCloseTo((i[1]! - t[1]!) * 2, 0)
  })

  it('C116. un fin de semana sin valor deja su hueco en el tiempo y ningún punto en cero', () => {
    const { container } = dibujar([
      { fecha: '2026-10-22', valor: 2_020_000, invertido: 2_000_000 },
      { fecha: '2026-10-23', valor: 2_030_000, invertido: 2_000_000 },
      { fecha: '2026-10-26', valor: 2_060_000, invertido: 2_000_000 },
    ])
    expect(tenencia(container)).toHaveLength(3)
    const [x1, x2, x3] = x(tenencia(container))
    expect(x3! - x2!).toBeCloseTo(3 * (x2! - x1!), 5)
    for (const cy of y(tenencia(container))) expect(cy).toBeGreaterThan(0)
  })
})

describe('EvolucionDelFondo: sin dos días con valor (C117)', () => {
  it('con un solo día no hay gráfico y dice cuándo aparece', () => {
    const { container } = dibujar([DIAS[0]!], SIN_RINDE)
    expect(container.querySelector('svg')).toBeNull()
    expect(screen.getByText('El gráfico aparece cuando haya dos días con valor')).toBeInTheDocument()
  })

  it('sin ningún día, lo mismo', () => {
    dibujar([], SIN_RINDE)
    expect(screen.getByText('El gráfico aparece cuando haya dos días con valor')).toBeInTheDocument()
  })
})

describe('EvolucionDelFondo: el rinde del fondo (C118, C119)', () => {
  it('muestra los dos rindes, con signo, con la fecha desde la que se miden', () => {
    dibujar()
    expect(screen.getByText('+2,1% desde el 03/11')).toBeInTheDocument()
    expect(screen.getByText('+3% desde el 20/10')).toBeInTheDocument()
    expect(screen.getByText('Rinde del fondo, últimos 30 días')).toBeInTheDocument()
    expect(screen.getByText('Rinde del fondo, desde que hay datos')).toBeInTheDocument()
  })

  it('se llama rinde del fondo y no rendimiento, para no confundirlo con el de la posición', () => {
    const { container } = dibujar()
    expect(container.textContent).not.toMatch(/rendimiento/i)
  })

  it('verde si sube y rojo si baja, siempre con el signo', () => {
    dibujar(DIAS, { rinde_30_dias: -0.012, desde_30_dias: '2026-11-03', rinde_total: 0.03, desde_total: '2026-10-20' })
    expect(screen.getByText('-1,2% desde el 03/11')).toHaveClass('rendimiento-pierde')
    expect(screen.getByText('+3% desde el 20/10')).toHaveClass('rendimiento-gana')
  })

  it('un rinde que redondea a cero va sin signo y sin color', () => {
    dibujar(DIAS, { rinde_30_dias: 0.0001, desde_30_dias: '2026-11-03', rinde_total: 0.03, desde_total: '2026-10-20' })
    const cero = screen.getByText('0% desde el 03/11')
    expect(cero).not.toHaveClass('rendimiento-gana')
    expect(cero).not.toHaveClass('rendimiento-pierde')
  })

  it('C119. sin rinde de 30 días queda solo el de desde que hay datos', () => {
    dibujar(DIAS, { rinde_30_dias: null, desde_30_dias: null, rinde_total: 0.03, desde_total: '2026-10-20' })
    expect(screen.queryByText('Rinde del fondo, últimos 30 días')).not.toBeInTheDocument()
    expect(screen.getByText('+3% desde el 20/10')).toBeInTheDocument()
  })

  it('sin ningún rinde no se muestra nada, y nunca un 0% inventado (regla 5)', () => {
    const { container } = dibujar(DIAS, SIN_RINDE)
    expect(container.textContent).not.toMatch(/Rinde del fondo/)
    expect(container.textContent).not.toMatch(/0%/)
  })
})
