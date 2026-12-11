// T6 (precio de acciones, CEDEARs y ONs). Al abrir la app, cuando la base
// confirma que quien entró es del grupo, se le pide al servidor que traiga
// precios de mercado, sin esperarlo (C150). Si trae precios nuevos, la
// pantalla se actualiza sola (C148). Si falla, no se nota (C155).
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { abrirApp, cargarEjemplo, TIPOS_DE_INSTRUMENTO } from '../../tests/interfaz/abrir-app.tsx'
import { crearAutenticacionFalsa } from '../../tests/interfaz/autenticacion-falsa.ts'
import { crearRepositorioFalso } from '../../tests/interfaz/repositorio-falso.ts'
import App from '../App.tsx'
import type { FilaDeInversion, PedidoDePrecios } from '../datos/repositorio.ts'

const texto = (elemento: Element) => (elemento.textContent ?? '').replace(/\u00a0/g, ' ')

/** Un pedido que responde cuando el test quiere. */
function pedidoPendiente() {
  let responder!: (r: PedidoDePrecios | null) => void
  let fallar!: (e: unknown) => void
  let llamadas = 0
  const promesa = new Promise<PedidoDePrecios | null>((resolve, reject) => {
    responder = resolve
    fallar = reject
  })
  return {
    pedir: () => {
      llamadas += 1
      return promesa
    },
    responder,
    fallar,
    get llamadas() {
      return llamadas
    },
  }
}

const conPrecio = (instrumento_id: string, precio: number): FilaDeInversion => ({
  instrumento_id,
  tipo: 'CEDEAR',
  moneda: 'ARS',
  cantidad: 10,
  costo: 800,
  precio_promedio: 80,
  precio_actual: precio,
  fecha_valor: '2026-12-10',
  valor: 10 * precio,
  rendimiento: 10 * precio - 800,
  rendimiento_pct: (10 * precio - 800) / 800,
  sin_codigo_cafci: false,
})

async function escenario(pedir: () => Promise<PedidoDePrecios | null>, opciones: { esMiembro?: boolean } = {}) {
  const inversiones: Record<string, FilaDeInversion[]> = {}
  const repositorio = crearRepositorioFalso({
    tipo_instrumento: TIPOS_DE_INSTRUMENTO,
    inversiones,
    preciosDeMercado: pedir,
    ...opciones,
  })
  await cargarEjemplo(repositorio)
  const crm = await repositorio.crear('instrumento', { tipo: 'CEDEAR', ticker: 'CRM', nombre: 'Salesforce', moneda: 'ARS' })
  inversiones['|'] = [conPrecio(crm.id, 90)]
  return { repositorio, inversiones, crm }
}

const filaDeCrm = () => screen.getByText('CRM', { selector: '.inversion-ticker' }).closest<HTMLElement>('[role="row"]')!
const valorDeCrm = () => texto(filaDeCrm())

describe('el pedido de precios al abrir la app', () => {
  it('C150. Inversiones se ve con los precios guardados mientras el pedido sigue sin responder', async () => {
    const pedido = pedidoPendiente()
    const { repositorio } = await escenario(pedido.pedir)
    abrirApp('/inversiones', repositorio)
    await screen.findByText('CRM', { selector: '.inversion-ticker' })
    expect(valorDeCrm()).toContain('$ 900,00')
    expect(pedido.llamadas).toBe(1)
  })

  it('C148. cuando el pedido trae precios nuevos, la pantalla muestra el valor nuevo sin recargar', async () => {
    const pedido = pedidoPendiente()
    const { repositorio, inversiones, crm } = await escenario(pedido.pedir)
    abrirApp('/inversiones', repositorio)
    await screen.findByText('CRM', { selector: '.inversion-ticker' })
    // El servidor guardó un precio nuevo: la base ya lo devuelve.
    inversiones['|'] = [conPrecio(crm.id, 95)]
    pedido.responder({ pedido: true, guardados: 1 })
    await waitFor(() => expect(valorDeCrm()).toContain('$ 950,00'))
  })

  it('si no se guardó nada, no vuelve a pedir los datos', async () => {
    const pedido = pedidoPendiente()
    const { repositorio, inversiones, crm } = await escenario(pedido.pedir)
    abrirApp('/inversiones', repositorio)
    await screen.findByText('CRM', { selector: '.inversion-ticker' })
    inversiones['|'] = [conPrecio(crm.id, 95)]
    pedido.responder({ pedido: false, guardados: 0 })
    await new Promise((r) => setTimeout(r, 50))
    expect(valorDeCrm()).toContain('$ 900,00')
  })

  it('C155. si el pedido falla, se ve lo mismo y no aparece ningún error', async () => {
    const fallas: [string, (p: ReturnType<typeof pedidoPendiente>) => void][] = [
      ['responde null', (p) => p.responder(null)],
      ['se rechaza', (p) => p.fallar(new Error('sin conexión'))],
    ]
    for (const [caso, fallar] of fallas) {
      const pedido = pedidoPendiente()
      const { repositorio } = await escenario(pedido.pedir)
      abrirApp('/inversiones', repositorio)
      await screen.findByText('CRM', { selector: '.inversion-ticker' })
      fallar(pedido)
      await new Promise((r) => setTimeout(r, 50))
      expect(valorDeCrm(), caso).toContain('$ 900,00')
      expect(screen.queryByRole('alert'), caso).toBeNull()
      cleanup()
    }
  })

  it('C149. es una vez por apertura: navegar entre pantallas no vuelve a pedir', async () => {
    const pedido = pedidoPendiente()
    const { repositorio } = await escenario(pedido.pedir)
    const { usuario } = abrirApp('/inversiones', repositorio)
    await screen.findByText('CRM', { selector: '.inversion-ticker' })
    const menu = within(screen.getByRole('navigation', { name: 'Secciones' }))
    await usuario.click(menu.getByRole('link', { name: 'Resumen' }))
    await usuario.click(menu.getByRole('link', { name: 'Inversiones' }))
    await screen.findByText('CRM', { selector: '.inversion-ticker' })
    expect(pedido.llamadas).toBe(1)
  })

  it('si sale y vuelve a entrar en la misma pestaña, pide de nuevo (revisión de código)', async () => {
    let llamadas = 0
    const { repositorio } = await escenario(async () => {
      llamadas += 1
      return null
    })
    const autenticacion = crearAutenticacionFalsa('ana@example.com')
    window.history.replaceState(null, '', '/inversiones')
    const usuario = userEvent.setup()
    render(<App autenticacion={autenticacion} repositorio={repositorio} />)
    await screen.findByText('CRM', { selector: '.inversion-ticker' })
    expect(llamadas).toBe(1)
    await usuario.click(screen.getByRole('button', { name: 'Salir' }))
    await screen.findByRole('button', { name: /google/i })
    autenticacion.volverConSesion('ana@example.com')
    await waitFor(() => expect(llamadas).toBe(2))
  })

  it('C158. quien no es del grupo no dispara el pedido', async () => {
    const pedido = pedidoPendiente()
    const { repositorio } = await escenario(pedido.pedir, { esMiembro: false })
    abrirApp('/', repositorio)
    await screen.findByText(/no tiene acceso/i)
    expect(pedido.llamadas).toBe(0)
  })

  it('C158. sin sesión no se pide nada', async () => {
    const pedido = pedidoPendiente()
    const { repositorio } = await escenario(pedido.pedir)
    window.history.replaceState(null, '', '/')
    render(<App autenticacion={crearAutenticacionFalsa(null)} repositorio={repositorio} />)
    await screen.findByRole('button', { name: /google/i })
    expect(pedido.llamadas).toBe(0)
  })
})
