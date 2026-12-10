// Lo que comparten todas las pantallas: la cabecera con el menú de secciones,
// el contenido y la barra flotante para cargar. En el celular el menú se abre
// con un botón. Desde 768 px queda siempre a la vista (C33). Pesaje, si la
// copia lo prende, va al final y separado de lo financiero (C44). Las tablas
// de mantenimiento van juntas en el desplegable "Tablas Mant." (C123, C124).
import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { Link, NavLink, useLocation } from 'react-router'
import { RUTAS } from '../rutas.ts'

// Lo que se usa todos los días (C123).
const SECCIONES = [
  { ruta: RUTAS.resumen, nombre: 'Resumen' },
  { ruta: RUTAS.gastos, nombre: 'Gastos' },
  { ruta: RUTAS.ingresos, nombre: 'Ingresos' },
  { ruta: RUTAS.operaciones, nombre: 'Operaciones' },
  { ruta: RUTAS.inversiones, nombre: 'Inversiones' },
]

// Las tablas que se cargan una vez y se corrigen poco, en un desplegable (C124).
const TABLAS = [
  { ruta: RUTAS.cuentas, nombre: 'Cuentas' },
  { ruta: RUTAS.instrumentos, nombre: 'Instrumentos' },
  { ruta: RUTAS.categorias, nombre: 'Categorías' },
  { ruta: RUTAS.personas, nombre: 'Personas' },
]

const enLasTablas = (ruta: string) => TABLAS.some((tabla) => ruta === tabla.ruta || ruta.startsWith(`${tabla.ruta}/`))

const ACCIONES = [
  { ruta: RUTAS.gastoNuevo, texto: 'Gasto', nombre: 'Cargar gasto' },
  { ruta: RUTAS.ingresoNuevo, texto: 'Ingreso', nombre: 'Cargar ingreso' },
  { ruta: RUTAS.operacionNueva, texto: 'Operación', nombre: 'Cargar operación' },
]

function IconoMas() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false">
      <path d="M12 5v14M5 12h14" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
    </svg>
  )
}

function IconoMenu() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false">
      {[5, 15].flatMap((x) => [5, 15].map((y) => <rect key={`${x}-${y}`} x={x} y={y} width="4" height="4" rx="2" />))}
    </svg>
  )
}

type PropsEstructura = { alSalir: () => void | Promise<void>; pesaje?: boolean; children: ReactNode }

export function Estructura({ alSalir, pesaje = false, children }: PropsEstructura) {
  const [menuAbierto, setMenuAbierto] = useState(false)
  const [tablasAbiertas, setTablasAbiertas] = useState(false)
  const { pathname } = useLocation()
  const idMenu = useId()
  const idTablas = useId()
  const botonTablas = useRef<HTMLButtonElement>(null)
  const grupoTablas = useRef<HTMLLIElement>(null)
  // Abierto, un toque fuera del grupo lo cierra. El blur no alcanza: Safari no
  // le da el foco a un botón al tocarlo (C126).
  useEffect(() => {
    if (!tablasAbiertas) return
    const alTocar = (evento: PointerEvent) => {
      if (!grupoTablas.current?.contains(evento.target as Node)) setTablasAbiertas(false)
    }
    document.addEventListener('pointerdown', alTocar)
    return () => document.removeEventListener('pointerdown', alTocar)
  }, [tablasAbiertas])
  const enUnaTabla = enLasTablas(pathname)
  const elegir = () => {
    setMenuAbierto(false)
    setTablasAbiertas(false)
  }

  return (
    <div className="estructura">
      <header className="cabecera">
        <Link to={RUTAS.resumen} className="marca">
          LemonHouse
        </Link>
        <button
          type="button"
          className="boton-menu"
          aria-expanded={menuAbierto}
          aria-controls={idMenu}
          onClick={() => {
            // Al abrir el menú en una pantalla de las tablas, se ve dónde se está (C125).
            setTablasAbiertas(!menuAbierto && enUnaTabla)
            setMenuAbierto((abierto) => !abierto)
          }}
        >
          <IconoMenu />
          Menú
        </button>
        <nav id={idMenu} className="menu" aria-label="Secciones" data-abierto={menuAbierto}>
          <ul>
            {SECCIONES.map((seccion) => (
              <li key={seccion.ruta}>
                <NavLink to={seccion.ruta} end={seccion.ruta === RUTAS.resumen} onClick={elegir}>
                  {seccion.nombre}
                </NavLink>
              </li>
            ))}
            <li
              ref={grupoTablas}
              className="menu-grupo"
              // Se cierra con Escape, que devuelve el foco al botón, y cuando el foco sale del grupo (C126).
              onKeyDown={(evento) => {
                if (evento.key === 'Escape' && tablasAbiertas) {
                  setTablasAbiertas(false)
                  botonTablas.current?.focus()
                }
              }}
              onBlur={(evento) => {
                if (!evento.currentTarget.contains(evento.relatedTarget)) setTablasAbiertas(false)
              }}
            >
              <button
                ref={botonTablas}
                type="button"
                className="menu-grupo-boton"
                aria-expanded={tablasAbiertas}
                aria-controls={idTablas}
                data-actual={enUnaTabla}
                onClick={() => setTablasAbiertas((abiertas) => !abiertas)}
              >
                Tablas Mant.
              </button>
              <ul id={idTablas} className="menu-grupo-lista" hidden={!tablasAbiertas}>
                {TABLAS.map((tabla) => (
                  <li key={tabla.ruta}>
                    <NavLink to={tabla.ruta} onClick={elegir}>
                      {tabla.nombre}
                    </NavLink>
                  </li>
                ))}
              </ul>
            </li>
            {pesaje && (
              <li className="menu-aparte">
                <NavLink to={RUTAS.pesaje} onClick={elegir}>
                  Pesaje
                </NavLink>
              </li>
            )}
            <li>
              <button
                type="button"
                className="menu-salir"
                onClick={() => {
                  setMenuAbierto(false)
                  void alSalir()
                }}
              >
                Salir
              </button>
            </li>
          </ul>
        </nav>
      </header>

      <main className="contenedor">{children}</main>

      <nav className="barra-flotante" aria-label="Cargar">
        {ACCIONES.map((accion) => (
          <Link key={accion.ruta} to={accion.ruta} className="barra-accion" aria-label={accion.nombre}>
            <span className="barra-icono">
              <IconoMas />
            </span>
            {accion.texto}
          </Link>
        ))}
      </nav>
    </div>
  )
}
