import { fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { describe, expect, it, vi } from 'vitest'
import { Estructura } from './Estructura.tsx'

function enLaRuta(ruta: string, alSalir = () => {}, pesaje = false) {
  return render(
    <MemoryRouter initialEntries={[ruta]}>
      <Estructura alSalir={alSalir} pesaje={pesaje}>
        <h1>Contenido</h1>
      </Estructura>
    </MemoryRouter>,
  )
}

describe('Estructura', () => {
  it('muestra el contenido de la pantalla', () => {
    enLaRuta('/')
    expect(screen.getByRole('main')).toContainElement(screen.getByRole('heading', { name: 'Contenido' }))
  })

  it('la barra flotante tiene cargar gasto, ingreso y operación', () => {
    enLaRuta('/')
    const barra = screen.getByRole('navigation', { name: 'Cargar' })
    const acciones = within(barra).getAllByRole('link')
    expect(acciones.map((a) => [a.getAttribute('aria-label'), a.getAttribute('href')])).toEqual([
      ['Cargar gasto', '/gastos/nuevo'],
      ['Cargar ingreso', '/ingresos/nuevo'],
      ['Cargar operación', '/operaciones/nueva'],
    ])
  })

  it('C123. el menú lleva a lo de todos los días, después a Tablas Mant., y marca la sección actual', () => {
    enLaRuta('/gastos')
    const menu = screen.getByRole('navigation', { name: 'Secciones' })
    const secciones = within(menu).getAllByRole('link')
    expect(secciones.map((s) => [s.textContent, s.getAttribute('href')])).toEqual([
      ['Resumen', '/'],
      ['Gastos', '/gastos'],
      ['Ingresos', '/ingresos'],
      ['Operaciones', '/operaciones'],
      ['Inversiones', '/inversiones'],
    ])
    // Las cuatro tablas no están sueltas: van dentro del desplegable, que arranca cerrado.
    const entradas = within(menu)
      .getAllByRole('listitem')
      .filter((item) => item.parentElement?.closest('ul') === menu.querySelector('ul'))
      .map((item) => item.firstElementChild?.textContent)
    expect(entradas).toEqual(['Resumen', 'Gastos', 'Ingresos', 'Operaciones', 'Inversiones', 'Tablas Mant.', 'Salir'])
    expect(within(menu).getByRole('button', { name: 'Tablas Mant.' })).toHaveAttribute('aria-expanded', 'false')
    expect(within(menu).getByRole('link', { name: 'Gastos' })).toHaveAttribute('aria-current', 'page')
    expect(within(menu).getByRole('link', { name: 'Resumen' })).not.toHaveAttribute('aria-current')
  })

  it('C124. tocar Tablas Mant. despliega Cuentas, Instrumentos, Categorías y Personas, y tocarlo de nuevo las pliega', async () => {
    const usuario = userEvent.setup()
    enLaRuta('/gastos')
    const menu = within(screen.getByRole('navigation', { name: 'Secciones' }))
    const grupo = menu.getByRole('button', { name: 'Tablas Mant.' })

    await usuario.click(grupo)
    expect(grupo).toHaveAttribute('aria-expanded', 'true')
    const tablas = within(document.getElementById(grupo.getAttribute('aria-controls')!)!).getAllByRole('link')
    expect(tablas.map((t) => [t.textContent, t.getAttribute('href')])).toEqual([
      ['Cuentas', '/cuentas'],
      ['Instrumentos', '/instrumentos'],
      ['Categorías', '/categorias'],
      ['Personas', '/personas'],
    ])

    await usuario.click(grupo)
    expect(grupo).toHaveAttribute('aria-expanded', 'false')
    expect(menu.queryByRole('link', { name: 'Cuentas' })).not.toBeInTheDocument()
  })

  it('C125. en una pantalla de las tablas, al abrir el menú Tablas Mant. está desplegado y la entrada marcada', async () => {
    const usuario = userEvent.setup()
    enLaRuta('/cuentas/123')
    await usuario.click(screen.getByRole('button', { name: 'Menú' }))
    const menu = within(screen.getByRole('navigation', { name: 'Secciones' }))
    expect(menu.getByRole('button', { name: 'Tablas Mant.' })).toHaveAttribute('aria-expanded', 'true')
    expect(menu.getByRole('link', { name: 'Cuentas' })).toHaveAttribute('aria-current', 'page')
    expect(menu.getByRole('link', { name: 'Personas' })).not.toHaveAttribute('aria-current')
  })

  it('C126. se abre con el teclado, se recorre con Tab y Escape lo cierra y vuelve al botón', async () => {
    const usuario = userEvent.setup()
    enLaRuta('/gastos')
    const menu = within(screen.getByRole('navigation', { name: 'Secciones' }))
    const grupo = menu.getByRole('button', { name: 'Tablas Mant.' })

    grupo.focus()
    await usuario.keyboard('{Enter}')
    expect(grupo).toHaveAttribute('aria-expanded', 'true')
    await usuario.tab()
    expect(menu.getByRole('link', { name: 'Cuentas' })).toHaveFocus()
    await usuario.tab()
    expect(menu.getByRole('link', { name: 'Instrumentos' })).toHaveFocus()

    await usuario.keyboard('{Escape}')
    expect(grupo).toHaveAttribute('aria-expanded', 'false')
    expect(grupo).toHaveFocus()
  })

  it('C126. un toque fuera del grupo lo cierra, aunque el botón no haya quedado con el foco', () => {
    enLaRuta('/gastos')
    const menu = within(screen.getByRole('navigation', { name: 'Secciones' }))
    const grupo = menu.getByRole('button', { name: 'Tablas Mant.' })
    // Safari no le da el foco a un botón al tocarlo: no hay blur que lo cierre.
    fireEvent.click(grupo)
    expect(grupo).not.toHaveFocus()
    expect(grupo).toHaveAttribute('aria-expanded', 'true')

    fireEvent.pointerDown(menu.getByRole('link', { name: 'Cuentas' }))
    expect(grupo).toHaveAttribute('aria-expanded', 'true')
    fireEvent.pointerDown(screen.getByRole('heading', { name: 'Contenido' }))
    expect(grupo).toHaveAttribute('aria-expanded', 'false')
  })

  it('en el celular, el botón abre el menú y elegir una sección lo cierra, también dentro de Tablas Mant.', async () => {
    const usuario = userEvent.setup()
    enLaRuta('/')
    const boton = screen.getByRole('button', { name: 'Menú' })
    expect(boton).toHaveAttribute('aria-expanded', 'false')

    await usuario.click(boton)
    expect(boton).toHaveAttribute('aria-expanded', 'true')
    await usuario.click(screen.getByRole('link', { name: 'Inversiones' }))
    expect(boton).toHaveAttribute('aria-expanded', 'false')

    await usuario.click(boton)
    await usuario.click(screen.getByRole('button', { name: 'Tablas Mant.' }))
    await usuario.click(screen.getByRole('link', { name: 'Cuentas' }))
    expect(boton).toHaveAttribute('aria-expanded', 'false')
  })

  it('el menú termina con "Salir"', async () => {
    const usuario = userEvent.setup()
    const alSalir = vi.fn()
    enLaRuta('/', alSalir)
    const menu = screen.getByRole('navigation', { name: 'Secciones' })
    await usuario.click(within(menu).getByRole('button', { name: 'Salir' }))
    expect(alSalir).toHaveBeenCalledOnce()
  })

  describe('Pesaje (C43 y C44)', () => {
    it('apagado, no aparece en el menú', () => {
      enLaRuta('/')
      const menu = screen.getByRole('navigation', { name: 'Secciones' })
      expect(within(menu).queryByRole('link', { name: 'Pesaje' })).toBeNull()
    })

    it('prendido, es la última sección, separada de las financieras', () => {
      enLaRuta('/', () => {}, true)
      const menu = screen.getByRole('navigation', { name: 'Secciones' })
      const secciones = within(menu).getAllByRole('link')
      expect(secciones.at(-1)?.textContent).toBe('Pesaje')
      expect(secciones.at(-1)).toHaveAttribute('href', '/pesaje')
      expect(secciones.at(-1)?.closest('li')).toHaveClass('menu-aparte')
      expect(secciones.at(-2)?.closest('li')).not.toHaveClass('menu-aparte')
    })

    it('prendido, se marca en cualquier pantalla de Pesaje', () => {
      enLaRuta('/pesaje/cargar', () => {}, true)
      const menu = screen.getByRole('navigation', { name: 'Secciones' })
      expect(within(menu).getByRole('link', { name: 'Pesaje' })).toHaveAttribute('aria-current', 'page')
    })
  })
})
