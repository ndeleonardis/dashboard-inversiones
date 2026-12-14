// Los resúmenes de tarjeta ya guardados (T10): la lista, del más nuevo al más
// viejo, y el detalle de cada uno. El detalle se lee de a una moneda, con los
// consumos agrupados por tarjeta y por fecha (C185, C186), y suma el total a
// pagar (C183). Borrar un resumen borra sus líneas y sus gastos (C188).
import { Link, useNavigate, useParams } from 'react-router'
import { Autoria } from '../../componentes/Autoria.tsx'
import { Borrar } from '../../componentes/Borrar.tsx'
import { Carga } from '../../componentes/Carga.tsx'
import { Encabezado } from '../../componentes/Encabezado.tsx'
import { Monto } from '../../componentes/Monto.tsx'
import { useCambios, useFila, useLineasDelResumen, useListas } from '../../datos/consultas.ts'
import { MENSAJE_NO_SE_ENCONTRO } from '../../datos/errores.ts'
import type { Fila } from '../../datos/repositorio.ts'
import { formatearFecha } from '../../dominio/formato.ts'
import { MONEDAS, NOMBRE_DE_MONEDA, type Moneda } from '../../dominio/moneda.ts'
import { aCentavos, detalleDeMoneda } from '../../dominio/resumenes/detalle.ts'
import { centavosATexto } from '../../dominio/resumenes/resumen.ts'
import { RUTAS, rutaDeResumen } from '../../rutas.ts'

export const volverAResumenes = { a: RUTAS.resumenes, texto: 'Resúmenes' }

type Linea = Fila<'resumen_tarjeta_linea'>
type Total = Fila<'resumen_tarjeta_total'>

const totalDe = (totales: Total[], resumenId: string, moneda: Moneda) =>
  totales.find((total) => total.resumen_tarjeta_id === resumenId && total.moneda === moneda)?.total ?? 0

export function ListaDeResumenes() {
  const cargado = useListas({ resumenes: 'resumen_tarjeta', tarjetas: 'tarjeta', totales: 'resumen_tarjeta_total' })

  return (
    <>
      <Encabezado
        titulo="Resúmenes de tarjeta"
        volver={{ a: RUTAS.gastos, texto: 'Gastos' }}
        accion={{ a: RUTAS.resumenNuevo, texto: 'Subir resumen' }}
      />
      <Carga cargado={cargado}>
        {({ resumenes, tarjetas, totales }) => {
          if (resumenes.length === 0) return <p className="vacio">Todavía no hay resúmenes cargados.</p>
          const nombre = (id: string) => tarjetas.find((tarjeta) => tarjeta.id === id)?.nombre ?? ''
          const ordenados = [...resumenes].sort(
            (a, b) => b.fecha_cierre.localeCompare(a.fecha_cierre) || nombre(a.tarjeta_id).localeCompare(nombre(b.tarjeta_id)),
          )
          return (
            <ul className="grilla">
              {ordenados.map((resumen) => {
                // Un total en cero no dejó gasto, pero el resumen se ve igual (sección 7).
                const conSaldo = MONEDAS.filter((moneda) => aCentavos(totalDe(totales, resumen.id, moneda)) !== 0n)
                return (
                  <li key={resumen.id}>
                    <Link to={rutaDeResumen(resumen.id)} className="tarjeta tarjeta-enlace">
                      <span className="tarjeta-titulo">{nombre(resumen.tarjeta_id)}</span>
                      {conSaldo.length === 0 && <span className="tarjeta-detalle">Nada que pagar</span>}
                      {conSaldo.map((moneda) => {
                        const total = totalDe(totales, resumen.id, moneda)
                        return (
                          <span key={moneda} className="tarjeta-monto">
                            {aCentavos(total) < 0n && 'A favor '}
                            <Monto valor={total} moneda={moneda} />
                          </span>
                        )
                      })}
                      <span className="tarjeta-detalle">{`Vence el ${formatearFecha(resumen.fecha_vencimiento)}`}</span>
                    </Link>
                  </li>
                )
              })}
            </ul>
          )
        }}
      </Carga>
    </>
  )
}

export function DetalleDeResumen() {
  const { id = '' } = useParams()
  const cargadoResumen = useFila('resumen_tarjeta', id)
  const cargado = useListas({ tarjetas: 'tarjeta', personas: 'persona', totales: 'resumen_tarjeta_total' })
  const cargadoLineas = useLineasDelResumen(id)
  const { borrar } = useCambios()
  const navegar = useNavigate()
  const tarjetaId = cargadoResumen.estado === 'listo' ? cargadoResumen.datos?.tarjeta_id : undefined
  const tarjeta = cargado.estado === 'listo' ? cargado.datos.tarjetas.find((fila) => fila.id === tarjetaId) : undefined

  return (
    <>
      <Encabezado titulo={tarjeta ? `Resumen de ${tarjeta.nombre}` : 'Resumen de tarjeta'} volver={volverAResumenes} />
      <Carga cargado={cargadoResumen}>
        {(resumen) =>
          !resumen ? (
            <p role="alert" className="formulario-error">
              {MENSAJE_NO_SE_ENCONTRO}
            </p>
          ) : (
            <Carga cargado={cargado}>
              {({ personas, totales }) => (
                <Carga cargado={cargadoLineas}>
                  {(lineas) => {
                    const duenio = personas.find((persona) => persona.id === tarjeta?.persona_id)?.nombre
                    const monedas = MONEDAS.filter(
                      (moneda) =>
                        lineas.some((linea) => linea.moneda === moneda) ||
                        aCentavos(totalDe(totales, resumen.id, moneda)) !== 0n,
                    )
                    return (
                      <div className="detalle detalle-resumen">
                        <dl className="resumen-fechas">
                          {duenio && (
                            <div>
                              <dt>Tarjeta</dt>
                              <dd>{`De ${duenio}`}</dd>
                            </div>
                          )}
                          <div>
                            <dt>Cierre</dt>
                            <dd>{formatearFecha(resumen.fecha_cierre)}</dd>
                          </div>
                          <div>
                            <dt>Vencimiento</dt>
                            <dd>{formatearFecha(resumen.fecha_vencimiento)}</dd>
                          </div>
                        </dl>
                        {monedas.map((moneda) => (
                          <DetalleDeMoneda
                            key={moneda}
                            moneda={moneda}
                            total={totalDe(totales, resumen.id, moneda)}
                            lineas={lineas}
                          />
                        ))}
                        <Autoria fila={resumen} personas={personas} />
                        <Borrar
                          texto="Borrar resumen"
                          pregunta={`¿Borrar el resumen de ${tarjeta?.nombre ?? 'la tarjeta'} que vence el ${formatearFecha(resumen.fecha_vencimiento)}? Se borran sus líneas y sus gastos.`}
                          borrar={() => borrar('resumen_tarjeta', resumen.id)}
                          alBorrar={() => navegar(RUTAS.resumenes)}
                        />
                      </div>
                    )
                  }}
                </Carga>
              )}
            </Carga>
          )
        }
      </Carga>
    </>
  )
}

/** Lo que dice una línea además de su descripción: "cuota 2 de 12". */
function cuota(linea: Linea) {
  return linea.cuota_numero && linea.cuota_de ? `cuota ${linea.cuota_numero} de ${linea.cuota_de}` : null
}

/** Una moneda del resumen: su total a pagar y las líneas que lo forman, en grupos con subtotal. */
export function DetalleDeMoneda({ moneda, total, lineas }: { moneda: Moneda; total: number | string; lineas: Linea[] }) {
  const titulo = `En ${NOMBRE_DE_MONEDA[moneda].toLowerCase()}`
  const id = `resumen-${moneda}`
  return (
    <section className="resumen-moneda" aria-labelledby={id}>
      <h2 id={id}>{titulo}</h2>
      <p className="resumen-total">
        <span>Total a pagar</span>
        <Monto valor={total} moneda={moneda} />
      </p>
      {detalleDeMoneda(lineas, moneda).map((grupo, indice) => {
        const idDelGrupo = `${id}-${indice}`
        return (
          <section key={grupo.titulo} className="resumen-grupo" aria-labelledby={idDelGrupo}>
            <h3 id={idDelGrupo}>{grupo.titulo}</h3>
            <ul className="lineas-del-resumen">
              {grupo.lineas.map((linea) => (
                <li key={linea.id} className="linea-del-resumen">
                  <span className="linea-fecha">{linea.fecha ? formatearFecha(linea.fecha) : ''}</span>
                  <span className="linea-descripcion">{linea.descripcion}</span>
                  {cuota(linea) && <span className="linea-detalle">{cuota(linea)}</span>}
                  <span className="linea-monto">
                    <Monto valor={linea.monto} moneda={moneda} />
                  </span>
                </li>
              ))}
            </ul>
            <p className="resumen-subtotal">
              <span>Subtotal</span>
              <Monto valor={centavosATexto(grupo.subtotal)} moneda={moneda} />
            </p>
          </section>
        )
      })}
    </section>
  )
}
