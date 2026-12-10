// En qué está invertido todo, sin importar la cuenta (C127). Una fila por
// instrumento con lo de todas las cuentas que dejan los filtros (C130), en
// grupos por tipo (C128), y arriba los totales de cada moneda (C131). Las
// sumas y los precios los calcula la base: acá solo se muestran. Sin precio
// dice "Sin precio" y nunca $ 0 (C37, regla 5).
//
// Cada grupo es una tabla con roles ARIA sobre elementos comunes, así la misma
// estructura se ve como tabla en la notebook y como tarjeta en el celular
// (C144): el CSS decide.
import { useId, useState } from 'react'
import { Link } from 'react-router'
import { Carga } from '../../componentes/Carga.tsx'
import { Encabezado } from '../../componentes/Encabezado.tsx'
import { FiltrosDePersonaYCuenta, useFiltros } from '../../componentes/Filtros.tsx'
import { Monto } from '../../componentes/Monto.tsx'
import { Rendimiento } from '../../componentes/Rendimiento.tsx'
import { FechaDelValor, ValorActual } from '../../componentes/ValorActual.tsx'
import { useInversiones, useListas } from '../../datos/consultas.ts'
import type { Fila, FilaDeInversion, TotalDeInversiones } from '../../datos/repositorio.ts'
import { formatearCantidad, formatearPrecioDeInversion } from '../../dominio/formato.ts'
import { NOMBRE_DE_MONEDA } from '../../dominio/moneda.ts'
import { compararTextos, nombreDeCuenta } from '../../dominio/nombres.ts'
import { RUTAS, rutaDeInstrumento } from '../../rutas.ts'
import { DetalleDeInversion } from './DetalleDeInversion.tsx'

const CAMPOS_DE_FILTRO = ['persona', 'cuenta'] as const

type Filtro = { persona: string; cuenta: string }

/** Cómo se llaman las columnas de cada tipo (C140). Las columnas son las mismas en todos. */
type Columnas = { instrumento: string; cantidad: string; promedio: string; actual: string }

const COLUMNAS_POR_TIPO: Record<string, Columnas> = {
  FCI: { instrumento: 'Fondo', cantidad: 'Cuotapartes', promedio: 'VCP promedio', actual: 'VCP actual' },
  ON: { instrumento: 'Instrumento', cantidad: 'Cantidad', promedio: 'P. promedio c/100 VN', actual: 'Precio c/100 VN' },
}
const COLUMNAS_COMUNES: Columnas = { instrumento: 'Instrumento', cantidad: 'Cantidad', promedio: 'P. promedio', actual: 'Precio actual' }

export const columnasDe = (tipo: string): Columnas => COLUMNAS_POR_TIPO[tipo] ?? COLUMNAS_COMUNES

export function Inversiones() {
  const cargado = useListas({ personas: 'persona', cuentas: 'cuenta', instrumentos: 'instrumento', tipos: 'tipo_instrumento' })
  const { filtro: pedido, cambiar } = useFiltros(CAMPOS_DE_FILTRO)

  return (
    <>
      <Encabezado titulo="Inversiones" />
      <Carga cargado={cargado}>
        {({ personas, cuentas, instrumentos, tipos }) => (
          <FiltrosDePersonaYCuenta pedido={pedido} cambiar={cambiar} personas={personas} cuentas={cuentas}>
            {(filtro) => (
              <ListaDeInversiones filtro={filtro} personas={personas} cuentas={cuentas} instrumentos={instrumentos} tipos={tipos} />
            )}
          </FiltrosDePersonaYCuenta>
        )}
      </Carga>
    </>
  )
}

type PropsLista = {
  filtro: Filtro
  personas: Fila<'persona'>[]
  cuentas: Fila<'cuenta'>[]
  instrumentos: Fila<'instrumento'>[]
  tipos: Fila<'tipo_instrumento'>[]
}

function ListaDeInversiones({ filtro, personas, cuentas, instrumentos, tipos }: PropsLista) {
  const cargado = useInversiones(filtro)
  return (
    <Carga cargado={cargado}>
      {({ filas, totales }) => {
        if (filas.length === 0) return <SinInversiones filtro={filtro} personas={personas} cuentas={cuentas} />
        const instrumentoDe = (fila: FilaDeInversion) => instrumentos.find((i) => i.id === fila.instrumento_id)
        const grupos = [...tipos]
          .sort((a, b) => compararTextos(a.nombre, b.nombre))
          .map((tipo) => ({
            tipo,
            filas: filas
              .filter((fila) => fila.tipo === tipo.codigo)
              .sort((a, b) => compararTextos(instrumentoDe(a)?.ticker ?? '', instrumentoDe(b)?.ticker ?? '')),
          }))
          .filter((grupo) => grupo.filas.length > 0)
        return (
          <div className="detalle">
            {totales.length > 0 && <Totales totales={totales} />}
            {grupos.map(({ tipo, filas: delTipo }) => (
              <GrupoDeInversiones
                key={tipo.codigo}
                tipo={tipo}
                filas={delTipo}
                instrumentoDe={instrumentoDe}
                contexto={{ filtro, cuentas, personas }}
              />
            ))}
          </div>
        )
      }}
    </Carga>
  )
}

/** C133: un filtro que no deja nada dice de quién, y sin ninguna inversión se invita a cargar una. */
function SinInversiones({ filtro, personas, cuentas }: Pick<PropsLista, 'filtro' | 'personas' | 'cuentas'>) {
  const cuenta = cuentas.find((c) => c.id === filtro.cuenta)
  if (cuenta) return <p className="vacio">{`Sin inversiones en ${nombreDeCuenta(cuenta)}.`}</p>
  const persona = personas.find((p) => p.id === filtro.persona)
  if (persona) return <p className="vacio">{`Sin inversiones de ${persona.nombre}.`}</p>
  return (
    <p className="vacio">
      Todavía no hay inversiones. Se suman al cargar una compra. <Link to={RUTAS.operacionNueva}>Nueva operación</Link>
    </p>
  )
}

/** Lo invertido de cada moneda, nunca sumadas entre sí (C131, C24). Con algo sin precio, el valor es parcial (C132). */
function Totales({ totales }: { totales: TotalDeInversiones[] }) {
  const idTitulo = useId()
  return (
    <section className="seccion" aria-labelledby={idTitulo}>
      <h2 id={idTitulo}>Totales</h2>
      <div className="tarjeta">
        <table className="tabla inversiones-totales" aria-label="Totales">
          <thead>
            <tr>
              <th scope="col">Moneda</th>
              <th scope="col" className="numero">
                Invertido
              </th>
              <th scope="col" className="numero">
                Valor actual
              </th>
              <th scope="col" className="numero">
                Rendimiento
              </th>
            </tr>
          </thead>
          <tbody>
            {totales.map((total) => (
              <tr key={total.moneda}>
                <td>{NOMBRE_DE_MONEDA[total.moneda]}</td>
                <td className="numero" data-etiqueta="Invertido">
                  <Monto valor={total.costo} moneda={total.moneda} />
                </td>
                <td className="numero" data-etiqueta="Valor actual">
                  <ValorActual valor={total.valor} moneda={total.moneda} fecha={null} sinPrecio={total.instrumentos_sin_precio} />
                </td>
                <td className="numero" data-etiqueta="Rendimiento">
                  <Rendimiento monto={total.rendimiento} fraccion={total.rendimiento_pct} moneda={total.moneda} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}

type PropsGrupo = {
  tipo: Fila<'tipo_instrumento'>
  filas: FilaDeInversion[]
  instrumentoDe: (fila: FilaDeInversion) => Fila<'instrumento'> | undefined
  contexto: Contexto
}

/** Lo que necesita el detalle de cada fila: los filtros que valen y los nombres de cuentas y personas. */
type Contexto = { filtro: Filtro; cuentas: Fila<'cuenta'>[]; personas: Fila<'persona'>[] }

/** Un tipo de instrumento, con su título y sus columnas (C128, C140). */
function GrupoDeInversiones({ tipo, filas, instrumentoDe, contexto }: PropsGrupo) {
  const columnas = columnasDe(tipo.codigo)
  const encabezados = [columnas.instrumento, columnas.cantidad, columnas.promedio, 'Invertido', columnas.actual, 'Valor actual', 'Rendimiento']
  return (
    <section className="seccion">
      <h2>{tipo.nombre}</h2>
      <div role="table" aria-label={tipo.nombre} className="tarjeta inversiones">
        <div role="rowgroup" className="inversiones-encabezado">
          <div role="row" className="inversion-fila">
            {encabezados.map((encabezado) => (
              <span key={encabezado} role="columnheader" className="inversion-celda">
                {encabezado}
              </span>
            ))}
          </div>
        </div>
        <div role="rowgroup">
          {filas.map((fila) => (
            <FilaDeInstrumento
              key={fila.instrumento_id}
              fila={fila}
              instrumento={instrumentoDe(fila)}
              columnas={columnas}
              contexto={contexto}
            />
          ))}
        </div>
      </div>
    </section>
  )
}

type PropsFila = {
  fila: FilaDeInversion
  instrumento: Fila<'instrumento'> | undefined
  columnas: Columnas
  contexto: Contexto
}

/**
 * Un instrumento sumado entre cuentas (C127, C139). Al tocarlo se abre debajo
 * su detalle por cuenta (C129). Las celdas que la tarjeta del celular muestra
 * recién al abrirla llevan inversion-secundario (C144), y cada celda dice su
 * columna en data-etiqueta, para la tarjeta.
 */
function FilaDeInstrumento({ fila, instrumento, columnas, contexto }: PropsFila) {
  const [abierta, setAbierta] = useState(false)
  const idDetalle = useId()
  const precio = (valor: number) => formatearPrecioDeInversion(valor, fila.moneda, fila.tipo)
  return (
    <>
      <div role="row" className="inversion-fila" data-abierta={abierta}>
        <span role="cell" className="inversion-celda inversion-instrumento">
          <button
            type="button"
            className="inversion-abrir"
            aria-expanded={abierta}
            // El detalle solo está en la página abierto: cerrado no hay a qué apuntar.
            aria-controls={abierta ? idDetalle : undefined}
            aria-label={`Ver el detalle de ${instrumento?.ticker ?? ''}`}
            onClick={() => setAbierta((antes) => !antes)}
          >
            <span className="inversion-ticker">{instrumento?.ticker}</span>
            <span className="tabla-detalle">{instrumento?.nombre}</span>
          </button>
        </span>
        <span role="cell" className="inversion-celda inversion-secundario numero" data-etiqueta={columnas.cantidad}>
          {formatearCantidad(fila.cantidad)}
        </span>
        <span role="cell" className="inversion-celda inversion-secundario numero" data-etiqueta={columnas.promedio}>
          <span className="monto">{precio(fila.precio_promedio)}</span>
        </span>
        <span role="cell" className="inversion-celda numero" data-etiqueta="Invertido">
          <Monto valor={fila.costo} moneda={fila.moneda} />
        </span>
        <span role="cell" className="inversion-celda inversion-secundario numero" data-etiqueta={columnas.actual}>
          {fila.precio_actual === null ? (
            <span className="sin-precio">Sin precio</span>
          ) : (
            <span className="valor-actual">
              <span className="monto">{precio(fila.precio_actual)}</span>
              {fila.fecha_valor !== null && <FechaDelValor fecha={fila.fecha_valor} prefijo="al" />}
            </span>
          )}
        </span>
        <span role="cell" className="inversion-celda numero" data-etiqueta="Valor actual">
          <ValorActual valor={fila.valor} moneda={fila.moneda} fecha={null} />
          {/* Sin código no hay de dónde traer el valor del fondo (C39). */}
          {fila.sin_codigo_cafci && (
            <Link to={rutaDeInstrumento(fila.instrumento_id)} className="tabla-detalle">
              Falta el código CAFCI
            </Link>
          )}
        </span>
        <span role="cell" className="inversion-celda numero" data-etiqueta="Rendimiento">
          <Rendimiento monto={fila.rendimiento} fraccion={fila.rendimiento_pct} moneda={fila.moneda} />
        </span>
      </div>
      {abierta && instrumento && (
        <div role="row" id={idDetalle} className="inversion-detalle">
          <div role="cell" aria-colspan={7} className="inversion-detalle-celda">
            <DetalleDeInversion instrumento={instrumento} {...contexto} />
          </div>
        </div>
      )}
    </>
  )
}
