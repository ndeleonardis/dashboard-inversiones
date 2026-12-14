// Abre la app entera, con la sesión de un miembro y el repositorio falso, en la
// ruta pedida. Así los tests de pantallas recorren la app como una persona.
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import App from '../../src/App.tsx'
import type { LeerPdf } from '../../src/datos/lector-de-pdf.tsx'
import { textoDelPdf } from '../../src/datos/pdf.ts'
import type { Fila, Repositorio } from '../../src/datos/repositorio.ts'
import { crearAutenticacionFalsa } from './autenticacion-falsa.ts'
import { crearRepositorioFalso } from './repositorio-falso.ts'

export { MERCADOS, TIPOS_DE_MERCADO } from './repositorio-falso.ts'

/** El email de quien está conectado en los tests. Es el de Ana en cargarEjemplo. */
export const EMAIL_CONECTADO = 'ana@example.com'

/** pdf.js para Node: jsdom no corre el worker de la versión del navegador. */
export const leerPdfDeNode: LeerPdf = (datos) => textoDelPdf(datos, () => import('pdfjs-dist/legacy/build/pdf.mjs'))

export function abrirApp(
  ruta: string,
  repositorio: Repositorio = crearRepositorioFalso({ email: EMAIL_CONECTADO }),
  { pesaje = false, leerPdf = leerPdfDeNode }: { pesaje?: boolean; leerPdf?: LeerPdf } = {},
) {
  window.history.replaceState(null, '', ruta)
  const usuario = userEvent.setup()
  render(<App autenticacion={crearAutenticacionFalsa(EMAIL_CONECTADO)} repositorio={repositorio} pesajeActivo={pesaje} leerPdf={leerPdf} />)
  return { usuario, repositorio }
}

/**
 * Va a Cuentas, Instrumentos, Categorías o Personas desde el menú: están dentro
 * del desplegable "Tablas Mant.", que se abre si hace falta (C124).
 */
export async function irALaTabla(usuario: ReturnType<typeof userEvent.setup>, nombre: string) {
  const menu = within(screen.getByRole('navigation', { name: 'Secciones' }))
  const grupo = menu.getByRole('button', { name: 'Tablas Mant.' })
  if (grupo.getAttribute('aria-expanded') !== 'true') await usuario.click(grupo)
  await usuario.click(menu.getByRole('link', { name: nombre }))
}

const deFabrica ={ creado_por: null, creado_en: '2026-10-26T12:00:00Z', modificado_por: null, modificado_en: null }

/** Los seis tipos de instrumento, como los carga la migración. Tienen código en lugar de id. */
export const TIPOS_DE_INSTRUMENTO: Fila<'tipo_instrumento'>[] = [
  { codigo: 'ACCION', nombre: 'Acción', precio_cada: 1, ...deFabrica },
  { codigo: 'CEDEAR', nombre: 'CEDEAR', precio_cada: 1, ...deFabrica },
  { codigo: 'ON', nombre: 'ON', precio_cada: 100, ...deFabrica },
  { codigo: 'ETF', nombre: 'ETF', precio_cada: 1, ...deFabrica },
  { codigo: 'FCI', nombre: 'FCI', precio_cada: 1, ...deFabrica },
  { codigo: 'CRIPTO', nombre: 'Cripto', precio_cada: 1, ...deFabrica },
]

/** Compra y venta, como las carga la migración. */
export const TIPOS_DE_OPERACION: Fila<'tipo_operacion'>[] = [
  { codigo: 'COMPRA', nombre: 'Compra', ...deFabrica },
  { codigo: 'VENTA', nombre: 'Venta', ...deFabrica },
]

/** Ana entra a la app y Beto no. Dos tipos de cuenta y una cuenta de Ana. */
export async function cargarEjemplo(repositorio: Repositorio) {
  const ana = await repositorio.crear('persona', { nombre: 'Ana', email: EMAIL_CONECTADO })
  const beto = await repositorio.crear('persona', { nombre: 'Beto' })
  const banco = await repositorio.crear('tipo_cuenta', { nombre: 'Banco' })
  const billetera = await repositorio.crear('tipo_cuenta', { nombre: 'Billetera' })
  const cuenta = await repositorio.crear('cuenta', {
    persona_id: ana.id,
    tipo_cuenta_id: banco.id,
    entidad: 'Banco Uno',
    nombre: 'Caja de ahorro',
  })
  return { ana, beto, banco, billetera, cuenta }
}
