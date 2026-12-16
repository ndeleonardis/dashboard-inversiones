// Gastos: lista de a un mes, alta, edición y baja. Un gasto sin persona es
// comunitario (C16). Se lee de a un mes, porque la API corta en 1.000 filas.
// Arriba de la grilla, el reparto del mes por categoría, en una moneda a la vez
// (C90 a C92). Se calcula con las mismas filas que muestra la grilla. Tocar
// una barra filtra la grilla por esa categoría (C98 a C100). Desde un gasto,
// "Volver a Gastos" lleva al mes de ese gasto (C101), y desde Nuevo gasto, al
// mes que se estaba mirando (C104).
import { Link, useNavigate, useParams, useSearchParams } from 'react-router'
import { Autoria } from '../../componentes/Autoria.tsx'
import { Borrar } from '../../componentes/Borrar.tsx'
import { Campo } from '../../componentes/Campo.tsx'
import { Carga } from '../../componentes/Carga.tsx'
import { Encabezado } from '../../componentes/Encabezado.tsx'
import { Formulario, type Errores, type Valores } from '../../componentes/Formulario.tsx'
import { Monto } from '../../componentes/Monto.tsx'
import { RepartoDeGastos } from '../../componentes/RepartoDeGastos.tsx'
import { SelectorDeMes, useMesDeLaRuta } from '../../componentes/SelectorDeMes.tsx'
import { delMes, useCambios, useFila, useLineasDelResumen, useListas } from '../../datos/consultas.ts'
import { MENSAJE_NO_SE_ENCONTRO, MENSAJES_DE_COLUMNA } from '../../datos/errores.ts'
import type { Fila } from '../../datos/repositorio.ts'
import { hoy } from '../../dominio/fechas.ts'
import { formatearFecha, formatearMes } from '../../dominio/formato.ts'
import { NOMBRE_DE_MONEDA, type Moneda } from '../../dominio/moneda.ts'
import { porNombre } from '../../dominio/nombres.ts'
import { monedaInicial, monedasDelMes, repartoDelMes } from '../../dominio/reparto.ts'
import { RUTAS, rutaDeGasto, rutaDelMes, rutaDeResumen } from '../../rutas.ts'
import {
  CampoDeDescripcion,
  CamposDeMonto,
  COMUNITARIO,
  confirmarFecha,
  datosDeMovimiento,
  masNuevosPrimero,
  validarMovimiento,
  valoresDeMovimiento,
  type ValoresDeMovimiento,
} from '../movimientos.tsx'
import { DetalleDeMoneda } from './Resumenes.tsx'

const volverALaLista = { a: RUTAS.gastos, texto: 'Gastos' }

type ValoresDeGasto = ValoresDeMovimiento & { tipo_gasto_id: string; persona_id: string }

function validar(valores: Valores): Errores {
  return {
    tipo_gasto_id: valores.tipo_gasto_id ? undefined : MENSAJES_DE_COLUMNA.tipo_gasto_id,
    ...validarMovimiento(valores),
  }
}

function datosDe(valores: ValoresDeGasto) {
  return {
    ...datosDeMovimiento(valores),
    tipo_gasto_id: valores.tipo_gasto_id,
    // Sin persona, es de todo el grupo.
    persona_id: valores.persona_id || null,
  }
}

type Catalogos = { personas: Fila<'persona'>[]; tipos: Fila<'tipo_gasto'>[] }

const opciones = (filas: { id: string; nombre: string }[]) =>
  porNombre(filas).map((fila) => ({ valor: fila.id, texto: fila.nombre }))

function CampoDeCategoria({ tipos }: Pick<Catalogos, 'tipos'>) {
  return <Campo nombre="tipo_gasto_id" etiqueta="Categoría" opciones={opciones(tipos)} sinElegir="Elegí la categoría" />
}

function CampoDePersona({ personas }: Pick<Catalogos, 'personas'>) {
  return (
    <Campo
      nombre="persona_id"
      etiqueta="Persona (opcional)"
      opciones={opciones(personas)}
      sinElegir={COMUNITARIO}
      ayuda="Sin persona, el gasto es de todo el grupo"
    />
  )
}

function CamposDeGasto({ personas, tipos }: Catalogos) {
  return (
    <>
      <CampoDeCategoria tipos={tipos} />
      <CamposDeMonto />
      <CampoDePersona personas={personas} />
      <CampoDeDescripcion />
    </>
  )
}

/**
 * La moneda y la categoría elegidas en el gráfico, en la dirección
 * (?moneda=USD&categoria=…), sin sumar al historial. Valen para un mes: al
 * cambiarlo se sueltan (C100). Elegir otra moneda también suelta la categoría.
 */
function useEleccionDelGrafico() {
  const [busqueda, setBusqueda] = useSearchParams()
  const cambiar = (cambios: Record<string, string>) =>
    setBusqueda(
      (actual) => {
        const siguiente = new URLSearchParams(actual)
        for (const [dato, valor] of Object.entries(cambios)) {
          if (valor) siguiente.set(dato, valor)
          else siguiente.delete(dato)
        }
        return siguiente
      },
      { replace: true },
    )
  return {
    monedaPedida: busqueda.get('moneda'),
    categoriaPedida: busqueda.get('categoria') ?? '',
    elegirMoneda: (moneda: Moneda) => cambiar({ moneda, categoria: '' }),
    elegirCategoria: (categoria: string) => cambiar({ categoria }),
  }
}

export function ListaDeGastos() {
  const [mes, cambiarMes] = useMesDeLaRuta({ soltar: ['moneda', 'categoria'] })
  const { monedaPedida, categoriaPedida, elegirMoneda, elegirCategoria } = useEleccionDelGrafico()
  const cargado = useListas({ gastos: delMes('gasto', mes), personas: 'persona', tipos: 'tipo_gasto' })

  return (
    <>
      {/* El mes viaja a Nuevo gasto, para volver a él sin guardar (C104). */}
      <Encabezado titulo="Gastos" accion={{ a: rutaDelMes(RUTAS.gastoNuevo, mes), texto: 'Nuevo gasto' }} />
      <p className="enlace-secundario">
        <Link to={RUTAS.resumenes}>Resúmenes de tarjeta</Link>
      </p>
      <SelectorDeMes mes={mes} alCambiar={cambiarMes} />
      <Carga cargado={cargado}>
        {({ gastos, personas, tipos }) => {
          // Sin gastos no hay gráfico ni moneda que elegir (C93).
          const monedas = monedasDelMes(gastos)
          const moneda = monedaInicial(monedas, monedaPedida)
          if (gastos.length === 0 || !moneda) return <p className="vacio">{`No hay gastos en ${formatearMes(mes)}.`}</p>
          const nombres = new Map(tipos.map((tipo) => [tipo.id, tipo.nombre]))
          const categoria = (g: Fila<'gasto'>) => nombres.get(g.tipo_gasto_id) ?? ''
          const persona = (g: Fila<'gasto'>) => personas.find((p) => p.id === g.persona_id)?.nombre ?? COMUNITARIO
          const reparto = repartoDelMes(gastos, moneda, nombres)
          // Una categoría sin barra en el mes (una dirección vieja, o el último
          // gasto borrado) no filtra: la grilla queda entera.
          const elegida = reparto.find((parte) => parte.categoriaId === categoriaPedida)
          // Filtrada, la grilla muestra lo mismo que suma la barra (C98).
          const visibles = elegida
            ? gastos.filter((g) => g.tipo_gasto_id === elegida.categoriaId && g.moneda === moneda)
            : gastos
          return (
            <>
              <RepartoDeGastos
                reparto={reparto}
                moneda={moneda}
                monedas={monedas}
                categoria={elegida?.categoriaId ?? ''}
                alElegirMoneda={elegirMoneda}
                alElegirCategoria={elegirCategoria}
              />
              {elegida && (
                <div className="filtro-puesto">
                  <p>{`${elegida.nombre}, en ${NOMBRE_DE_MONEDA[moneda].toLowerCase()}`}</p>
                  <button type="button" className="boton boton-secundario" onClick={() => elegirCategoria('')}>
                    Quitar filtro
                  </button>
                </div>
              )}
              <ul className="grilla">
                {masNuevosPrimero(visibles).map((gasto) => (
                  <li key={gasto.id}>
                    <Link to={rutaDeGasto(gasto.id)} className="tarjeta tarjeta-enlace">
                      <span className="tarjeta-titulo">{categoria(gasto)}</span>
                      <span className="tarjeta-monto">
                        <Monto valor={gasto.monto} moneda={gasto.moneda} />
                      </span>
                      <span className="tarjeta-detalle">{`${formatearFecha(gasto.fecha)} · ${persona(gasto)}`}</span>
                      {gasto.descripcion && <span className="tarjeta-detalle">{gasto.descripcion}</span>}
                    </Link>
                  </li>
                ))}
              </ul>
            </>
          )
        }}
      </Carga>
    </>
  )
}

export function NuevoGasto() {
  const cargado = useListas({ personas: 'persona', tipos: 'tipo_gasto' })
  const { crear } = useCambios()
  const navegar = useNavigate()
  // Volver lleva al mes que se estaba mirando en Gastos (C104). Desde la barra
  // flotante no hay mes en la dirección, y es el actual.
  const [mes] = useMesDeLaRuta()

  return (
    <>
      <Encabezado titulo="Nuevo gasto" volver={{ ...volverALaLista, a: rutaDelMes(RUTAS.gastos, mes) }} />
      <Carga cargado={cargado}>
        {(catalogos) => (
          <Formulario
            clave="gasto-nuevo"
            inicial={{ tipo_gasto_id: '', moneda: 'ARS', monto: '', fecha: hoy(), persona_id: '', descripcion: '' }}
            validar={validar}
            confirmar={confirmarFecha()}
            guardar={async (valores) => {
              await crear('gasto', datosDe(valores))
            }}
            alGuardar={({ fecha }) => navegar(rutaDelMes(RUTAS.gastos, fecha))}
          >
            <CamposDeGasto {...catalogos} />
          </Formulario>
        )}
      </Carga>
    </>
  )
}

export function EditarGasto() {
  const { id = '' } = useParams()
  const cargadoGasto = useFila('gasto', id)
  const cargado = useListas({ personas: 'persona', tipos: 'tipo_gasto' })
  const { editar, borrar } = useCambios()
  const navegar = useNavigate()
  // Con el gasto leído, volver lleva a su mes (C101). Mientras carga, o si ya
  // no existe, al mes actual, como siempre.
  const fecha = cargadoGasto.estado === 'listo' ? cargadoGasto.datos?.fecha : undefined
  const volver = fecha ? { ...volverALaLista, a: rutaDelMes(RUTAS.gastos, fecha) } : volverALaLista

  return (
    <>
      <Encabezado titulo="Editar gasto" volver={volver} />
      <Carga cargado={cargado}>
        {(catalogos) => (
          <Carga cargado={cargadoGasto}>
            {(gasto) => {
              if (!gasto) {
                return (
                  <p role="alert" className="formulario-error">
                    {MENSAJE_NO_SE_ENCONTRO}
                  </p>
                )
              }
              if (gasto.resumen_tarjeta_id) {
                return <GastoDeResumen gasto={gasto} resumenId={gasto.resumen_tarjeta_id} {...catalogos} />
              }
              return (
                <div className="detalle">
                  <Formulario
                    key={gasto.id}
                    clave={`gasto-${gasto.id}`}
                    inicial={{
                      tipo_gasto_id: gasto.tipo_gasto_id,
                      ...valoresDeMovimiento(gasto),
                      persona_id: gasto.persona_id ?? '',
                    }}
                    validar={validar}
                    confirmar={confirmarFecha(gasto.fecha)}
                    guardar={async (valores) => {
                      await editar('gasto', gasto.id, datosDe(valores))
                    }}
                    alGuardar={({ fecha }) => navegar(rutaDelMes(RUTAS.gastos, fecha))}
                  >
                    <CamposDeGasto {...catalogos} />
                  </Formulario>
                  <Autoria fila={gasto} personas={catalogos.personas} />
                  <Borrar
                    pregunta={`¿Borrar el gasto del ${formatearFecha(gasto.fecha)}?`}
                    borrar={() => borrar('gasto', gasto.id)}
                    alBorrar={() => navegar(rutaDelMes(RUTAS.gastos, gasto.fecha))}
                  />
                </div>
              )
            }}
          </Carga>
        )}
      </Carga>
    </>
  )
}

/**
 * El gasto de un resumen de tarjeta: el detalle de su moneda, que suma su
 * monto (C183). El monto, la moneda y la fecha salen del resumen y no se
 * editan; la categoría y la persona sí (C189). Se borra con el resumen (C188).
 */
function GastoDeResumen({ gasto, resumenId, personas, tipos }: Catalogos & { gasto: Fila<'gasto'>; resumenId: string }) {
  const cargadoResumen = useFila('resumen_tarjeta', resumenId)
  const cargado = useListas({ tarjetas: 'tarjeta' })
  const cargadoLineas = useLineasDelResumen(resumenId)
  const { editar } = useCambios()
  const navegar = useNavigate()

  return (
    <div className="detalle">
      <Carga cargado={cargado}>
        {({ tarjetas }) => (
          <Carga cargado={cargadoResumen}>
            {(resumen) => {
              const tarjeta = tarjetas.find((fila) => fila.id === resumen?.tarjeta_id)?.nombre ?? 'la tarjeta'
              return (
                <p className="nota">
                  {`El monto, la moneda y la fecha salen del resumen de ${tarjeta} que vence el ${formatearFecha(gasto.fecha)}. Para corregirlos, borrá el resumen y subilo de nuevo. `}
                  <Link to={rutaDeResumen(resumenId)}>Ver el resumen</Link>
                </p>
              )
            }}
          </Carga>
        )}
      </Carga>
      <Formulario
        key={gasto.id}
        clave={`gasto-${gasto.id}`}
        inicial={{ tipo_gasto_id: gasto.tipo_gasto_id, persona_id: gasto.persona_id ?? '' }}
        validar={(valores) => ({
          tipo_gasto_id: valores.tipo_gasto_id ? undefined : MENSAJES_DE_COLUMNA.tipo_gasto_id,
        })}
        guardar={async (valores) => {
          await editar('gasto', gasto.id, { tipo_gasto_id: valores.tipo_gasto_id, persona_id: valores.persona_id || null })
        }}
        alGuardar={() => navegar(rutaDelMes(RUTAS.gastos, gasto.fecha))}
      >
        <CampoDeCategoria tipos={tipos} />
        <CampoDePersona personas={personas} />
      </Formulario>
      <EnOtroGasto gasto={gasto} resumenId={resumenId} />
      <Carga cargado={cargadoLineas}>
        {(lineas) => <DetalleDeMoneda moneda={gasto.moneda} total={gasto.monto} lineas={lineas} />}
      </Carga>
      <Autoria fila={gasto} personas={personas} />
    </div>
  )
}

/**
 * Lo que el mismo resumen dejó en la otra moneda, aparte y sin sumarlo al
 * total (C192, regla 2). Los gastos de un resumen llevan todos su
 * vencimiento, así que están en el mismo mes. Es un aviso: mientras carga, o
 * si falla, no se muestra, y el resumen entero sigue en "Ver el resumen".
 */
function EnOtroGasto({ gasto, resumenId }: { gasto: Fila<'gasto'>; resumenId: string }) {
  const cargado = useListas({ gastos: delMes('gasto', gasto.fecha) })
  if (cargado.estado !== 'listo') return null
  const otros = cargado.datos.gastos.filter((otro) => otro.resumen_tarjeta_id === resumenId && otro.moneda !== gasto.moneda)
  return otros.map((otro) => (
    <p key={otro.id} className="nota">
      {'Este resumen también tiene '}
      <Link to={rutaDeGasto(otro.id)}>
        <Monto valor={otro.monto} moneda={otro.moneda} /> en otro gasto
      </Link>
      .
    </p>
  ))
}
