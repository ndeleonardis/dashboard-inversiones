// El detalle de un instrumento en Inversiones: cada cuenta que lo tiene, con
// su subtotal (C129), y debajo cada compra y venta de la tenencia actual
// (C141, C142). Las compras se muestran como fueron: con ventas no suman la
// tenencia, porque el costo usa el precio promedio (C12), y una nota lo dice.
// Lo invertido, el valor y el rendimiento de cada compra vienen de la base.
import { useState } from 'react'
import { Link } from 'react-router'
import { Carga } from '../../componentes/Carga.tsx'
import { Monto } from '../../componentes/Monto.tsx'
import { Rendimiento } from '../../componentes/Rendimiento.tsx'
import { ValorActual } from '../../componentes/ValorActual.tsx'
import { useListas, useOperacionesVigentes } from '../../datos/consultas.ts'
import type { Fila, OperacionVigente } from '../../datos/repositorio.ts'
import { formatearCantidad, formatearFecha } from '../../dominio/formato.ts'
import { compararTextos, nombreDeCuenta, nombreDeCuentaConDueno } from '../../dominio/nombres.ts'
import { rutaDeInstrumento, rutaDeOperacionesFiltradas } from '../../rutas.ts'
import { EvolucionDeLaPosicion } from './EvolucionDeLaPosicion.tsx'

export const NOTA_DE_VENTAS = 'Las compras no suman la tenencia porque hubo ventas. La fila de arriba usa el precio promedio.'

type Props = {
  instrumento: Fila<'instrumento'>
  filtro: { persona: string; cuenta: string }
  cuentas: Fila<'cuenta'>[]
  personas: Fila<'persona'>[]
}

export function DetalleDeInversion({ instrumento, filtro, cuentas, personas }: Props) {
  const posiciones = useListas({ posiciones: 'posicion' })
  const operaciones = useOperacionesVigentes(instrumento.id)
  const entra = (fila: { cuenta_id: string; persona_id: string }) =>
    filtro.cuenta ? fila.cuenta_id === filtro.cuenta : !filtro.persona || fila.persona_id === filtro.persona

  return (
    <Carga cargado={posiciones}>
      {(listas) => (
        <Carga cargado={operaciones}>
          {(vigentes) => {
            const delInstrumento = listas.posiciones
              .filter((p) => p.instrumento_id === instrumento.id && entra(p))
              .map((posicion) => ({ posicion, cuenta: cuentas.find((c) => c.id === posicion.cuenta_id) }))
              .sort((a, b) => compararTextos(a.cuenta ? nombreDeCuentaConDueno(a.cuenta, personas) : '', b.cuenta ? nombreDeCuentaConDueno(b.cuenta, personas) : ''))
            return (
              <div className="inversion-cuentas">
                {delInstrumento.map(({ posicion, cuenta }) => (
                  <CuentaDelDetalle
                    key={posicion.cuenta_id}
                    posicion={posicion}
                    cuenta={cuenta}
                    personas={personas}
                    instrumento={instrumento}
                    operaciones={vigentes.filter((o) => o.cuenta_id === posicion.cuenta_id)}
                  />
                ))}
              </div>
            )
          }}
        </Carga>
      )}
    </Carga>
  )
}

type PropsCuenta = {
  posicion: Fila<'posicion'>
  cuenta: Fila<'cuenta'> | undefined
  personas: Fila<'persona'>[]
  instrumento: Fila<'instrumento'>
  operaciones: OperacionVigente[]
}

/** Una cuenta en el detalle: su título con el subtotal, la evolución si es un FCI (C137), y sus operaciones. */
function CuentaDelDetalle({ posicion, cuenta, personas, instrumento, operaciones }: PropsCuenta) {
  const [conEvolucion, setConEvolucion] = useState(false)
  const nombre = cuenta ? nombreDeCuentaConDueno(cuenta, personas) : ''
  // Solo un FCI con código CAFCI tiene valores para dibujar. Sin código, ya dice qué falta (C39).
  const tieneEvolucion = instrumento.tipo === 'FCI' && !posicion.sin_codigo_cafci
  const idEvolucion = `evolucion-${posicion.cuenta_id}-${instrumento.id}`
  const ordenadas = [...operaciones].sort((a, b) => a.fecha.localeCompare(b.fecha) || a.orden - b.orden)
  const huboVentas = ordenadas.some((o) => o.tipo === 'VENTA')

  return (
    <section className="inversion-cuenta" aria-label={nombre}>
      <div className="inversion-cuenta-titulo">
        <h3>{nombre}</h3>
        <Link
          to={rutaDeOperacionesFiltradas({ cuenta: posicion.cuenta_id, instrumento: instrumento.id })}
          className="tabla-detalle"
          aria-label={`Ver las operaciones de ${instrumento.ticker} en ${cuenta ? nombreDeCuenta(cuenta) : ''}`}
        >
          Operaciones
        </Link>
        {tieneEvolucion && (
          <button
            type="button"
            className="boton-texto"
            aria-expanded={conEvolucion}
            aria-controls={idEvolucion}
            aria-label={`Ver evolución de ${instrumento.ticker}`}
            onClick={() => setConEvolucion((abierta) => !abierta)}
          >
            {conEvolucion ? 'Ocultar evolución' : 'Ver evolución'}
          </button>
        )}
      </div>
      <div className="inversion-cuenta-subtotal">
        <span>{formatearCantidad(posicion.cantidad)}</span>
        <span>
          Invertido <Monto valor={posicion.costo} moneda={posicion.moneda} />
        </span>
        {/* El valor con su fecha, "Sin precio" o lo que falta para tenerlo, como antes en la cuenta (C136). */}
        <ValorActual valor={posicion.valor} moneda={posicion.moneda} fecha={posicion.fecha_valor} />
        {posicion.sin_codigo_cafci && (
          <Link to={rutaDeInstrumento(instrumento.id)} className="tabla-detalle">
            Falta el código CAFCI
          </Link>
        )}
        <Rendimiento monto={posicion.rendimiento} fraccion={posicion.rendimiento_pct} moneda={posicion.moneda} />
      </div>
      {tieneEvolucion && conEvolucion && (
        <div id={idEvolucion}>
          <EvolucionDeLaPosicion
            cuentaId={posicion.cuenta_id}
            instrumentoId={instrumento.id}
            ticker={instrumento.ticker}
            moneda={posicion.moneda}
          />
        </div>
      )}
      <ul className="inversion-operaciones">
        {ordenadas.map((operacion) => (
          <OperacionDelDetalle key={operacion.id} operacion={operacion} />
        ))}
      </ul>
      {huboVentas && <p className="tabla-nota">{NOTA_DE_VENTAS}</p>}
    </section>
  )
}

/** Una compra con su rendimiento (C141), o una venta, que no tiene valor propio (C142). Sin ticker: está arriba. */
function OperacionDelDetalle({ operacion }: { operacion: OperacionVigente }) {
  const que = (
    <span className="inversion-operacion-que">
      {`${formatearFecha(operacion.fecha)} · ${formatearCantidad(operacion.cantidad)} a `}
      <Monto valor={operacion.precio_unitario} moneda={operacion.moneda} precio />
    </span>
  )
  if (operacion.tipo === 'VENTA' || operacion.invertido === null) {
    return (
      <li className="inversion-operacion inversion-venta">
        <span className="inversion-venta-marca">Venta · </span>
        {que}
      </li>
    )
  }
  return (
    <li className="inversion-operacion">
      {que}
      <span className="inversion-operacion-cuanto">
        Invertido <Monto valor={operacion.invertido} moneda={operacion.moneda} /> <span aria-hidden="true">→</span>{' '}
        <ValorActual valor={operacion.valor} moneda={operacion.moneda} fecha={null} />{' '}
        <Rendimiento monto={operacion.rendimiento} fraccion={operacion.rendimiento_pct} moneda={operacion.moneda} />
      </span>
    </li>
  )
}
