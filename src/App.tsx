import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { useState } from 'react'
import { BrowserRouter, Navigate, Outlet, Route, Routes } from 'react-router'
import type { Autenticacion } from './acceso/autenticacion.ts'
import type { AvisoDeEntrada } from './acceso/aviso-de-entrada.ts'
import { RutaProtegida } from './acceso/RutaProtegida.tsx'
import { ProveedorDeSesion, useSesion } from './acceso/Sesion.tsx'
import { Estructura } from './componentes/Estructura.tsx'
import { ProveedorDeRepositorio } from './datos/contexto.tsx'
import { ProveedorDeLectorDePdf, type LeerPdf } from './datos/lector-de-pdf.tsx'
import type { Repositorio } from './datos/repositorio.ts'
import { EditarCategoria, ListaDeCategorias, NuevaCategoria } from './pantallas/categorias/Categorias.tsx'
import { DetalleDeCuenta, ListaDeCuentas, NuevaCuenta } from './pantallas/cuentas/Cuentas.tsx'
import { DetalleDeTarjeta, NuevaTarjeta } from './pantallas/cuentas/Tarjetas.tsx'
import { Inversiones } from './pantallas/inversiones/Inversiones.tsx'
import { Entrar } from './pantallas/Entrar.tsx'
import { EditarGasto, ListaDeGastos, NuevoGasto } from './pantallas/gastos/Gastos.tsx'
import { DetalleDeResumen, ListaDeResumenes } from './pantallas/gastos/Resumenes.tsx'
import { SubirResumen } from './pantallas/gastos/SubirResumen.tsx'
import { EditarIngreso, ListaDeIngresos, NuevoIngreso } from './pantallas/ingresos/Ingresos.tsx'
import { EditarInstrumento, ListaDeInstrumentos } from './pantallas/instrumentos/Instrumentos.tsx'
import { EditarOperacion, ListaDeOperaciones, NuevaOperacion } from './pantallas/operaciones/Operaciones.tsx'
import { EditarPersona, ListaDePersonas, NuevaPersona } from './pantallas/personas/Personas.tsx'
import { CargarPesaje } from './pantallas/pesaje/CargarPesaje.tsx'
import { EditarPesaje } from './pantallas/pesaje/EditarPesaje.tsx'
import { EditarIntegrante, ListaDeIntegrantes, NuevoIntegrante } from './pantallas/pesaje/Integrantes.tsx'
import { ListaDePesajes } from './pantallas/pesaje/Pesajes.tsx'
import { Privacidad } from './pantallas/Privacidad.tsx'
import { Resumen } from './pantallas/Resumen.tsx'
import { RUTAS, rutaDeCategoria, rutaDeIntegranteDePesaje, rutaDeNuevaCategoria, rutaDePesaje, rutaDeResumen, rutaDeTarjeta } from './rutas.ts'

type PropsApp = {
  autenticacion: Autenticacion
  repositorio: Repositorio
  avisoInicial?: AvisoDeEntrada | null
  /** Si la copia prendió Pesaje (C43). Apagado, sus rutas no existen. */
  pesajeActivo?: boolean
  /** Cómo se saca el texto de un PDF. Sin esto, con pdf.js del navegador; los tests pasan el de Node. */
  leerPdf?: LeerPdf
}

function ConEstructura({ pesaje }: { pesaje: boolean }) {
  const { salir } = useSesion()
  return (
    <Estructura alSalir={salir} pesaje={pesaje}>
      <Outlet />
    </Estructura>
  )
}

export default function App({ autenticacion, repositorio, avisoInicial = null, pesajeActivo = false, leerPdf }: PropsApp) {
  const [consultas] = useState(() => new QueryClient())

  return (
    <QueryClientProvider client={consultas}>
      <ProveedorDeRepositorio repositorio={repositorio}>
        <ProveedorDeLectorDePdf leerPdf={leerPdf}>
          <ProveedorDeSesion autenticacion={autenticacion} avisoInicial={avisoInicial}>
            <BrowserRouter>
              <Routes>
                <Route path={RUTAS.entrar} element={<Entrar />} />
                <Route path={RUTAS.privacidad} element={<Privacidad />} />
                <Route element={<RutaProtegida />}>
                  <Route element={<ConEstructura pesaje={pesajeActivo} />}>
                    <Route index element={<Resumen />} />
                    <Route path={RUTAS.gastos} element={<ListaDeGastos />} />
                    <Route path={RUTAS.gastoNuevo} element={<NuevoGasto />} />
                    <Route path={RUTAS.resumenes} element={<ListaDeResumenes />} />
                    <Route path={RUTAS.resumenNuevo} element={<SubirResumen />} />
                    <Route path={rutaDeResumen(':id')} element={<DetalleDeResumen />} />
                    <Route path={`${RUTAS.gastos}/:id`} element={<EditarGasto />} />
                    <Route path={RUTAS.ingresos} element={<ListaDeIngresos />} />
                    <Route path={RUTAS.ingresoNuevo} element={<NuevoIngreso />} />
                    <Route path={`${RUTAS.ingresos}/:id`} element={<EditarIngreso />} />
                    <Route path={RUTAS.personas} element={<ListaDePersonas />} />
                    <Route path={RUTAS.personaNueva} element={<NuevaPersona />} />
                    <Route path={`${RUTAS.personas}/:id`} element={<EditarPersona />} />
                    <Route path={RUTAS.inversiones} element={<Inversiones />} />
                    <Route path={RUTAS.cuentas} element={<ListaDeCuentas />} />
                    <Route path={RUTAS.cuentaNueva} element={<NuevaCuenta />} />
                    <Route path={`${RUTAS.cuentas}/:id`} element={<DetalleDeCuenta />} />
                    <Route path={RUTAS.tarjetaNueva} element={<NuevaTarjeta />} />
                    <Route path={rutaDeTarjeta(':id')} element={<DetalleDeTarjeta />} />
                    <Route path={RUTAS.instrumentos} element={<ListaDeInstrumentos />} />
                    <Route path={`${RUTAS.instrumentos}/:id`} element={<EditarInstrumento />} />
                    <Route path={RUTAS.operaciones} element={<ListaDeOperaciones />} />
                    <Route path={RUTAS.operacionNueva} element={<NuevaOperacion />} />
                    <Route path={`${RUTAS.operaciones}/:id`} element={<EditarOperacion />} />
                    <Route path={RUTAS.categorias} element={<ListaDeCategorias />} />
                    <Route path={rutaDeNuevaCategoria('gastos')} element={<NuevaCategoria clase="gastos" />} />
                    <Route path={rutaDeCategoria('gastos', ':id')} element={<EditarCategoria clase="gastos" />} />
                    <Route path={rutaDeNuevaCategoria('ingresos')} element={<NuevaCategoria clase="ingresos" />} />
                    <Route path={rutaDeCategoria('ingresos', ':id')} element={<EditarCategoria clase="ingresos" />} />
                    {pesajeActivo && (
                      <>
                        <Route path={RUTAS.pesaje} element={<ListaDePesajes />} />
                        <Route path={RUTAS.pesajeNuevo} element={<CargarPesaje />} />
                        <Route path={RUTAS.pesajeIntegrantes} element={<ListaDeIntegrantes />} />
                        <Route path={RUTAS.pesajeIntegranteNuevo} element={<NuevoIntegrante />} />
                        <Route path={rutaDeIntegranteDePesaje(':id')} element={<EditarIntegrante />} />
                        <Route path={rutaDePesaje(':id')} element={<EditarPesaje />} />
                      </>
                    )}
                    <Route path="*" element={<Navigate to={RUTAS.resumen} replace />} />
                  </Route>
                </Route>
              </Routes>
            </BrowserRouter>
          </ProveedorDeSesion>
        </ProveedorDeLectorDePdf>
      </ProveedorDeRepositorio>
    </QueryClientProvider>
  )
}
