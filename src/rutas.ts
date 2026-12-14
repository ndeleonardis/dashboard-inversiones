// Las direcciones de cada pantalla.
export const RUTAS = {
  entrar: '/entrar',
  privacidad: '/privacidad',
  resumen: '/',
  gastos: '/gastos',
  gastoNuevo: '/gastos/nuevo',
  // Los resúmenes de tarjeta de crédito, que dejan sus gastos en Gastos.
  resumenes: '/gastos/resumenes',
  resumenNuevo: '/gastos/resumenes/subir',
  ingresos: '/ingresos',
  ingresoNuevo: '/ingresos/nuevo',
  operaciones: '/operaciones',
  operacionNueva: '/operaciones/nueva',
  inversiones: '/inversiones',
  cuentas: '/cuentas',
  cuentaNueva: '/cuentas/nueva',
  // Las tarjetas de crédito tienen dueño como una cuenta, pero no son cuentas (resumen de tarjeta).
  tarjetaNueva: '/cuentas/tarjetas/nueva',
  personas: '/personas',
  personaNueva: '/personas/nueva',
  instrumentos: '/instrumentos',
  categorias: '/categorias',
  // Pesaje, el módulo opcional fuera de lo financiero (C43).
  pesaje: '/pesaje',
  pesajeNuevo: '/pesaje/cargar',
  pesajeIntegrantes: '/pesaje/integrantes',
  pesajeIntegranteNuevo: '/pesaje/integrantes/nuevo',
} as const

/** Las categorías de gastos y las de ingresos tienen cada una sus direcciones. */
export type ClaseDeCategoria = 'gastos' | 'ingresos'
export const rutaDeNuevaCategoria = (clase: ClaseDeCategoria) => `${RUTAS.categorias}/${clase}/nueva`
export const rutaDeCategoria = (clase: ClaseDeCategoria, id: string) => `${RUTAS.categorias}/${clase}/${id}`

export const rutaDePersona = (id: string) => `${RUTAS.personas}/${id}`
export const rutaDeCuenta = (id: string) => `${RUTAS.cuentas}/${id}`
export const rutaDeTarjeta = (id: string) => `${RUTAS.cuentas}/tarjetas/${id}`
export const rutaDeInstrumento = (id: string) => `${RUTAS.instrumentos}/${id}`
export const rutaDeOperacion = (id: string) => `${RUTAS.operaciones}/${id}`
/** La lista de operaciones ya filtrada (C15), por ejemplo por cuenta e instrumento. */
export const rutaDeOperacionesFiltradas = (filtro: { persona?: string; cuenta?: string; instrumento?: string }) =>
  `${RUTAS.operaciones}?${new URLSearchParams(filtro)}`
/** Inversiones ya filtrada por persona o por cuenta (C134, C138). */
export const rutaDeInversiones = (filtro: { persona?: string; cuenta?: string }) =>
  `${RUTAS.inversiones}?${new URLSearchParams(filtro)}`
export const rutaDePesaje = (id: string) => `${RUTAS.pesaje}/${id}`
export const rutaDeIntegranteDePesaje = (id: string) => `${RUTAS.pesajeIntegrantes}/${id}`
/** La lista de pesajes de una sola persona o mascota, con su gráfico (C57, C58). */
export const rutaDePesajesDe = (integranteId: string) => `${RUTAS.pesaje}?${new URLSearchParams({ quien: integranteId })}`
export const rutaDeResumen = (id: string) => `${RUTAS.resumenes}/${id}`
export const rutaDeGasto = (id: string) => `${RUTAS.gastos}/${id}`
export const rutaDeIngreso = (id: string) => `${RUTAS.ingresos}/${id}`
/** Una lista de a un mes, en el mes de esa fecha: rutaDelMes(RUTAS.gastos, '2026-03-10') → "/gastos?mes=2026-03". */
export const rutaDelMes = (ruta: string, fecha: string) => `${ruta}?mes=${fecha.slice(0, 7)}`
/** Cargar una operación con la cuenta ya elegida. */
export const rutaDeNuevaOperacion = (cuentaId: string) => `${RUTAS.operacionNueva}?cuenta=${cuentaId}`
