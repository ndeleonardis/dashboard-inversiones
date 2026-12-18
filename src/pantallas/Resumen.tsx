// El resumen, en dos bloques: cuánto quedó del mes para invertir, del grupo o
// de una persona (C21, C22, C25), y lo que hay en cartera, de todos, con el
// valor y el rendimiento de cada instrumento y el total de cada moneda (C193 a
// C199). De quién es cada cosa se ve en Inversiones. Abajo, los últimos
// movimientos (C26). Todo va por moneda: pesos y dólares nunca se suman
// (regla 2). Las cuentas las hace la base, y acá solo se muestran.
import { useId, type ReactNode } from 'react'
import { Link, useSearchParams } from 'react-router'
import { Carga } from '../componentes/Carga.tsx'
import { Encabezado } from '../componentes/Encabezado.tsx'
import { Monto } from '../componentes/Monto.tsx'
import { Rendimiento } from '../componentes/Rendimiento.tsx'
import { TodaviaSinInversiones } from '../componentes/TodaviaSinInversiones.tsx'
import { ValorActual } from '../componentes/ValorActual.tsx'
import { SelectorDeMes, useMesDeLaRuta } from '../componentes/SelectorDeMes.tsx'
import { useInversiones, useListas, useResumenMes } from '../datos/consultas.ts'
import type { Fila, FilaDeInversion, FiltroDeInversiones, TotalDeInversiones } from '../datos/repositorio.ts'
import { estaDesactualizado } from '../dominio/fechas.ts'
import { formatearFecha } from '../dominio/formato.ts'
import { MONEDAS, NOMBRE_DE_MONEDA, type Moneda } from '../dominio/moneda.ts'
import { compararTextos, porNombre } from '../dominio/nombres.ts'
import { RUTAS, rutaDeGasto, rutaDeIngreso } from '../rutas.ts'
import { COMUNITARIO, ultimosCargadosPrimero } from './movimientos.tsx'

/** Pesos primero y dólares después, siempre en el mismo orden. */
function porMoneda<F extends { moneda: Moneda }>(filas: F[]): F[] {
  return [...filas].sort((a, b) => MONEDAS.indexOf(a.moneda) - MONEDAS.indexOf(b.moneda))
}

function Tarjeta({ titulo, children }: { titulo: string; children: ReactNode }) {
  const id = useId()
  return (
    <div role="group" aria-labelledby={id} className="tarjeta tarjeta-resumen">
      <h3 id={id}>{titulo}</h3>
      {children}
    </div>
  )
}

/** Un renglón de tarjeta: una etiqueta y su monto, o lo que se muestre en lugar del monto. */
type PropsDato = { etiqueta: string; destacado?: boolean } & (
  | { valor: number; moneda: Moneda; children?: never }
  | { children: ReactNode; valor?: never; moneda?: never }
)

function Dato({ etiqueta, destacado = false, ...contenido }: PropsDato) {
  return (
    <div className={destacado ? 'dato dato-destacado' : 'dato'}>
      <dt>{etiqueta}</dt>
      <dd>
        {contenido.valor === undefined ? contenido.children : <Monto valor={contenido.valor} moneda={contenido.moneda} />}
      </dd>
    </div>
  )
}

/** La persona elegida para el bloque del mes, en la dirección (?persona=…). Vacía es el grupo (C25). */
function usePersonaDeLaRuta(): [string, (persona: string) => void] {
  const [busqueda, setBusqueda] = useSearchParams()
  const elegir = (persona: string) =>
    setBusqueda(
      (actual) => {
        const siguiente = new URLSearchParams(actual)
        if (persona) siguiente.set('persona', persona)
        else siguiente.delete('persona')
        return siguiente
      },
      { replace: true },
    )
  return [busqueda.get('persona') ?? '', elegir]
}

type PropsSelectorDePersona = { personas: Fila<'persona'>[]; elegida: string; alElegir: (persona: string) => void }

/** El carrusel de DESIGN.md: una tarjeta por persona, y la elegida en negro. */
function SelectorDePersona({ personas, elegida, alElegir }: PropsSelectorDePersona) {
  const opciones = [{ id: '', nombre: 'Todo el grupo' }, ...porNombre(personas)]
  return (
    <div className="carrusel" role="group" aria-label="Ver el mes de">
      {opciones.map((persona) => (
        <button
          key={persona.id || 'grupo'}
          type="button"
          className="carrusel-tarjeta"
          aria-pressed={elegida === persona.id}
          onClick={() => alElegir(persona.id)}
        >
          {persona.nombre}
        </button>
      ))}
    </div>
  )
}

function BloqueDelMes() {
  const [mes, cambiarMes] = useMesDeLaRuta()
  const [persona, elegirPersona] = usePersonaDeLaRuta()
  const personas = useListas({ personas: 'persona' })
  const cargado = useResumenMes(mes, persona)
  const idTitulo = useId()

  return (
    <section aria-labelledby={idTitulo} className="seccion">
      <h2 id={idTitulo}>El mes</h2>
      {personas.estado === 'listo' && (
        <SelectorDePersona personas={personas.datos.personas} elegida={persona} alElegir={elegirPersona} />
      )}
      <SelectorDeMes mes={mes} alCambiar={cambiarMes} />
      {persona && <p className="seccion-nota">Sus ingresos y sus gastos, más los gastos comunitarios del grupo.</p>}
      <Carga cargado={cargado}>
        {(filas) => {
          const sinMovimientos = filas.every((fila) => Number(fila.ingresos) === 0 && Number(fila.gastos) === 0)
          return (
            <>
              {sinMovimientos && <p className="vacio">Sin movimientos este mes</p>}
              <div className="tarjetas-resumen">
                {porMoneda(filas).map((fila) => (
                  <Tarjeta key={fila.moneda} titulo={NOMBRE_DE_MONEDA[fila.moneda]}>
                    <dl>
                      <Dato etiqueta="Ingresos" valor={fila.ingresos} moneda={fila.moneda} />
                      {persona ? (
                        <>
                          <Dato etiqueta="Gastos propios" valor={fila.gastos_asignados} moneda={fila.moneda} />
                          <Dato etiqueta="Gastos comunitarios" valor={fila.gastos_comunitarios} moneda={fila.moneda} />
                        </>
                      ) : (
                        <Dato etiqueta="Gastos" valor={fila.gastos} moneda={fila.moneda} />
                      )}
                      <Dato etiqueta="Queda para invertir" valor={fila.queda} moneda={fila.moneda} destacado />
                    </dl>
                  </Tarjeta>
                ))}
              </div>
            </>
          )
        }}
      </Carga>
    </section>
  )
}

/**
 * De mayor a menor valor (C194). Los que no tienen precio van al final: no
 * valen cero, no se sabe cuánto valen (regla 5). Empates y sin precio, por ticker.
 */
function porValor(filas: FilaDeInversion[], tickerDe: (fila: FilaDeInversion) => string): FilaDeInversion[] {
  const sinPrecio = (fila: FilaDeInversion) => Number(fila.valor === null)
  return [...filas].sort(
    (a, b) =>
      sinPrecio(a) - sinPrecio(b) ||
      Number(b.valor ?? 0) - Number(a.valor ?? 0) ||
      compararTextos(tickerDe(a), tickerDe(b)),
  )
}

type PropsCartera = { filas: FilaDeInversion[]; totales: TotalDeInversiones[]; instrumentos: Fila<'instrumento'>[] }

/**
 * Lo que hay en cartera, de todos (C193): una tarjeta por moneda, pesos
 * primero, y solo las monedas que tienen algo.
 */
function Cartera({ filas, totales, instrumentos }: PropsCartera) {
  // Sin nada en cartera, ni tarjetas en $ 0 ni el enlace: la invitación a cargar (C199).
  if (filas.length === 0) return <TodaviaSinInversiones />
  const monedas = MONEDAS.filter((moneda) => filas.some((fila) => fila.moneda === moneda))
  return (
    <div className="tarjetas-resumen">
      {monedas.map((moneda) => (
        <TarjetaDeMoneda
          key={moneda}
          moneda={moneda}
          filas={filas.filter((fila) => fila.moneda === moneda)}
          total={totales.find((fila) => fila.moneda === moneda)}
          instrumentos={instrumentos}
        />
      ))}
      {/* De quién es cada cosa se ve en Inversiones, con su filtro por persona (C198). */}
      <p className="enlace-secundario">
        <Link to={RUTAS.inversiones}>Ver de quién es cada uno</Link>
      </p>
    </div>
  )
}

type PropsTarjetaDeMoneda = {
  moneda: Moneda
  filas: FilaDeInversion[]
  total: TotalDeInversiones | undefined
  instrumentos: Fila<'instrumento'>[]
}

/**
 * Cada instrumento una sola vez, con lo de todas las cuentas, y abajo el total
 * de la moneda, que suma la base: acá no se suma nada (C195, regla 2).
 */
function TarjetaDeMoneda({ moneda, filas, total, instrumentos }: PropsTarjetaDeMoneda) {
  const instrumentoDe = (fila: FilaDeInversion) => instrumentos.find((i) => i.id === fila.instrumento_id)
  const tickerDe = (fila: FilaDeInversion) => instrumentoDe(fila)?.ticker ?? ''
  return (
    <Tarjeta titulo={NOMBRE_DE_MONEDA[moneda]}>
      <ul className="cartera">
        {porValor(filas, tickerDe).map((fila) => (
          <li key={fila.instrumento_id} className="cartera-activo">
            <span className="cartera-instrumento">
              <span className="cartera-ticker">{tickerDe(fila)}</span>
              <span className="tabla-detalle">{instrumentoDe(fila)?.nombre}</span>
            </span>
            <span className="cartera-cifras">
              {/* La fecha solo si el valor está desactualizado (C197): la de hoy alarga el renglón sin decir nada. */}
              <ValorActual
                valor={fila.valor}
                moneda={moneda}
                fecha={fila.fecha_valor !== null && estaDesactualizado(fila.fecha_valor) ? fila.fecha_valor : null}
              />
              <Rendimiento monto={fila.rendimiento} fraccion={fila.rendimiento_pct} moneda={moneda} />
            </span>
          </li>
        ))}
      </ul>
      {total && (
        <dl>
          {/* Con algo sin precio, el valor es parcial y no hay rendimiento (C41, C42). */}
          <Dato etiqueta="Total" destacado>
            <div className="celda-valor">
              <ValorActual valor={total.valor} moneda={moneda} fecha={null} sinPrecio={total.instrumentos_sin_precio} />
              <Rendimiento monto={total.rendimiento} fraccion={total.rendimiento_pct} moneda={moneda} />
            </div>
          </Dato>
        </dl>
      )}
    </Tarjeta>
  )
}

/** Lo mismo que Inversiones sin filtro: las mismas cuentas de la base, así los números coinciden (C193). */
const SIN_FILTRO: FiltroDeInversiones = {}

function BloqueDeInversiones() {
  const listas = useListas({ instrumentos: 'instrumento' })
  const inversiones = useInversiones(SIN_FILTRO)
  const idTitulo = useId()

  return (
    <section aria-labelledby={idTitulo} className="seccion">
      <h2 id={idTitulo}>Inversiones</h2>
      <p className="seccion-nota">Lo que hay en cartera, de todos, con el último precio conocido de cada instrumento.</p>
      <Carga cargado={listas}>
        {({ instrumentos }) => (
          <Carga cargado={inversiones}>
            {({ filas, totales }) => <Cartera filas={filas} totales={totales} instrumentos={instrumentos} />}
          </Carga>
        )}
      </Carga>
    </section>
  )
}

/** Los últimos gastos e ingresos cargados, del más nuevo al más viejo (C26). */
function BloqueDeMovimientos() {
  const cargado = useListas({ movimientos: 'ultimos_movimientos' })
  const idTitulo = useId()

  return (
    <section aria-labelledby={idTitulo} className="seccion movimientos">
      <h2 id={idTitulo}>Últimos movimientos</h2>
      <Carga cargado={cargado}>
        {({ movimientos }) =>
          movimientos.length === 0 ? (
            <p className="vacio">Todavía no hay gastos ni ingresos cargados.</p>
          ) : (
            <ul className="grilla">
              {ultimosCargadosPrimero(movimientos).map((movimiento) => {
                const esIngreso = movimiento.clase === 'ingreso'
                return (
                  <li key={`${movimiento.clase}-${movimiento.id}`}>
                    <Link
                      to={esIngreso ? rutaDeIngreso(movimiento.id) : rutaDeGasto(movimiento.id)}
                      className="tarjeta tarjeta-enlace"
                    >
                      <span className="tarjeta-titulo">{movimiento.categoria}</span>
                      <span className="tarjeta-monto">
                        <Monto valor={movimiento.monto} moneda={movimiento.moneda} />
                      </span>
                      <span className="tarjeta-detalle">
                        {`${esIngreso ? 'Ingreso' : 'Gasto'} · ${formatearFecha(movimiento.fecha)} · ${movimiento.persona || COMUNITARIO}`}
                      </span>
                      {movimiento.descripcion && <span className="tarjeta-detalle">{movimiento.descripcion}</span>}
                    </Link>
                  </li>
                )
              })}
            </ul>
          )
        }
      </Carga>
    </section>
  )
}

export function Resumen() {
  return (
    <>
      <Encabezado titulo="Resumen" />
      <div className="columnas">
        <BloqueDelMes />
        <BloqueDeInversiones />
      </div>
      <BloqueDeMovimientos />
    </>
  )
}
