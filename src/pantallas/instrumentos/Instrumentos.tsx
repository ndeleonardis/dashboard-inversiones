// Instrumentos: la especie exacta que se opera (C8). Acá se ven, se corrigen y
// se borran. Nacen al cargar su primera operación (C88). El ticker define la
// moneda: AAPL en pesos y AAPLD en dólares son dos instrumentos. Una ON
// necesita vencimiento, y los demás tipos no lo llevan (C9). El FCI, el CEDEAR
// y la ON tienen además sus datos propios, que son opcionales (C10).
import { Link, useNavigate, useParams } from 'react-router'
import { Autoria } from '../../componentes/Autoria.tsx'
import { Borrar } from '../../componentes/Borrar.tsx'
import { Campo } from '../../componentes/Campo.tsx'
import { Carga } from '../../componentes/Carga.tsx'
import { Encabezado } from '../../componentes/Encabezado.tsx'
import { Formulario, useFormulario, type Errores, type Valores } from '../../componentes/Formulario.tsx'
import { useCambios, useListas } from '../../datos/consultas.ts'
import { MENSAJE_NO_SE_ENCONTRO, MENSAJES_DE_COLUMNA } from '../../datos/errores.ts'
import type { Fila } from '../../datos/repositorio.ts'
import { formatearCantidad, formatearFecha } from '../../dominio/formato.ts'
import { NOMBRE_DE_MONEDA } from '../../dominio/moneda.ts'
import { compararTextos, porNombre } from '../../dominio/nombres.ts'
import { RUTAS, rutaDeInstrumento } from '../../rutas.ts'
import {
  CamposDelActivo,
  datosDeActivo,
  inicioDelMercado,
  mercadosDelTipo,
  validarActivo,
  type ValoresDeActivo,
} from './campos.tsx'

const volverALaLista = { a: RUTAS.instrumentos, texto: 'Instrumentos' }

const DETALLES = { fci: 'instrumento_fci', cedear: 'instrumento_cedear', on: 'instrumento_on' } as const
const MERCADOS = { mercados: 'mercado', tiposDeMercado: 'tipo_mercado' } as const

type Mercados = { mercados: Fila<'mercado'>[]; tiposDeMercado: Fila<'tipo_mercado'>[] }

type Detalles = {
  fci: Fila<'instrumento_fci'>[]
  cedear: Fila<'instrumento_cedear'>[]
  on: Fila<'instrumento_on'>[]
}

type ValoresDeInstrumento = ValoresDeActivo & { tipo: string }

const validarCon =
  ({ mercados, tiposDeMercado }: Mercados) =>
  (valores: Valores): Errores => ({
    tipo: valores.tipo?.trim() ? undefined : MENSAJES_DE_COLUMNA.tipo,
    ...validarActivo(valores.tipo, valores, mercadosDelTipo(valores.tipo, mercados, tiposDeMercado)),
  })

const datosDe = (valores: ValoresDeInstrumento) => datosDeActivo(valores.tipo, valores)

/** Los datos propios del instrumento en una línea, o null si no tiene. */
function datosPropios(instrumento: Fila<'instrumento'>, { fci, cedear, on }: Detalles): string | null {
  const deEste = <D extends { instrumento_id: string }>(filas: D[]) => filas.find((d) => d.instrumento_id === instrumento.id)
  const partes = (lista: (string | null | false | undefined)[]) => lista.filter(Boolean).join(' · ') || null
  const delFci = deEste(fci)
  const delCedear = deEste(cedear)
  const deLaOn = deEste(on)
  if (delFci) return `CAFCI ${delFci.codigo_cafci}`
  if (delCedear) {
    return partes([
      delCedear.ratio !== null && `Ratio ${formatearCantidad(delCedear.ratio)}`,
      delCedear.subyacente && `Subyacente ${delCedear.subyacente}`,
    ])
  }
  if (deLaOn) {
    return partes([
      deLaOn.emisor,
      deLaOn.valor_nominal_residual !== null && `Valor residual ${formatearCantidad(deLaOn.valor_nominal_residual)} %`,
    ])
  }
  return null
}

function CamposDeInstrumento({ tipos, mercados, tiposDeMercado }: { tipos: Fila<'tipo_instrumento'>[] } & Mercados) {
  const { valores, cambiar } = useFormulario()
  return (
    <>
      <Campo
        nombre="tipo"
        etiqueta="Tipo"
        opciones={porNombre(tipos).map((tipo) => ({ valor: tipo.codigo, texto: tipo.nombre }))}
        sinElegir="Elegí el tipo"
        // Con otro tipo, el mercado pasa al de ese tipo, y la moneda a dólares si va solo en dólares.
        alCambiar={(tipo) => {
          const inicio = inicioDelMercado(mercadosDelTipo(tipo, mercados, tiposDeMercado))
          cambiar('mercado', inicio.mercado)
          if (inicio.moneda) cambiar('moneda', inicio.moneda)
        }}
      />
      {/* El mercado se corrige aunque tenga operaciones, y sus precios se borran (C164). */}
      <CamposDelActivo tipo={valores.tipo} mercados={mercadosDelTipo(valores.tipo, mercados, tiposDeMercado)} />
    </>
  )
}

export function ListaDeInstrumentos() {
  const cargado = useListas({ instrumentos: 'instrumento', tipos: 'tipo_instrumento', ...DETALLES, ...MERCADOS })

  return (
    <>
      <Encabezado titulo="Instrumentos" />
      <Carga cargado={cargado}>
        {({ instrumentos, tipos, mercados, ...detalles }) => {
          if (instrumentos.length === 0) {
            return (
              <p className="vacio">
                Todavía no hay instrumentos cargados. Se cargan al cargar una operación.{' '}
                <Link to={RUTAS.operacionNueva}>Nueva operación</Link>
              </p>
            )
          }
          const tipo = (instrumento: Fila<'instrumento'>) => tipos.find((t) => t.codigo === instrumento.tipo)?.nombre ?? ''
          // Dónde cotiza, de ahí sale su precio (C166).
          const mercado = (instrumento: Fila<'instrumento'>) => mercados.find((m) => m.codigo === instrumento.mercado)?.nombre
          return (
            <ul className="grilla">
              {[...instrumentos]
                .sort((a, b) => compararTextos(a.ticker, b.ticker))
                .map((instrumento) => {
                  const propios = datosPropios(instrumento, detalles)
                  return (
                    <li key={instrumento.id}>
                      <Link to={rutaDeInstrumento(instrumento.id)} className="tarjeta tarjeta-enlace">
                        <span className="tarjeta-titulo">{instrumento.ticker}</span>
                        <span>{instrumento.nombre}</span>
                        <span className="tarjeta-detalle">{[tipo(instrumento), mercado(instrumento), NOMBRE_DE_MONEDA[instrumento.moneda]].filter(Boolean).join(' · ')}</span>
                        {instrumento.vencimiento && (
                          <span className="tarjeta-detalle">{`Vence el ${formatearFecha(instrumento.vencimiento)}`}</span>
                        )}
                        {propios && <span className="tarjeta-detalle">{propios}</span>}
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

export function EditarInstrumento() {
  const { id = '' } = useParams()
  const cargado = useListas({
    instrumentos: 'instrumento',
    tipos: 'tipo_instrumento',
    personas: 'persona',
    ...DETALLES,
    ...MERCADOS,
  })
  const { guardarInstrumento, borrar } = useCambios()
  const navegar = useNavigate()

  return (
    <>
      <Encabezado titulo="Editar instrumento" volver={volverALaLista} />
      <Carga cargado={cargado}>
        {({ instrumentos, tipos, personas, fci, cedear, on, mercados, tiposDeMercado }) => {
          const instrumento = instrumentos.find((i) => i.id === id)
          if (!instrumento) {
            return (
              <p role="alert" className="formulario-error">
                {MENSAJE_NO_SE_ENCONTRO}
              </p>
            )
          }
          const delFci = fci.find((d) => d.instrumento_id === id)
          const delCedear = cedear.find((d) => d.instrumento_id === id)
          const deLaOn = on.find((d) => d.instrumento_id === id)
          // En formato argentino, que es lo que lee el formulario.
          const comoTexto = (numero: number | null | undefined) => (numero == null ? '' : formatearCantidad(numero))
          return (
            <div className="detalle">
              <Formulario
                key={instrumento.id}
                clave={`instrumento-${instrumento.id}`}
                inicial={{
                  tipo: instrumento.tipo,
                  mercado: instrumento.mercado,
                  ticker: instrumento.ticker,
                  nombre: instrumento.nombre,
                  moneda: instrumento.moneda,
                  vencimiento: instrumento.vencimiento ?? '',
                  codigo_cafci: delFci?.codigo_cafci ?? '',
                  ratio: comoTexto(delCedear?.ratio),
                  subyacente: delCedear?.subyacente ?? '',
                  emisor: deLaOn?.emisor ?? '',
                  valor_nominal_residual: comoTexto(deLaOn?.valor_nominal_residual),
                }}
                validar={validarCon({ mercados, tiposDeMercado })}
                guardar={async (valores) => {
                  await guardarInstrumento(datosDe(valores), instrumento.id)
                }}
                alGuardar={() => navegar(RUTAS.instrumentos)}
              >
                <CamposDeInstrumento tipos={tipos} mercados={mercados} tiposDeMercado={tiposDeMercado} />
              </Formulario>
              <Autoria fila={instrumento} personas={personas} />
              <Borrar
                pregunta={`¿Borrar ${instrumento.ticker}?`}
                borrar={() => borrar('instrumento', instrumento.id)}
                alBorrar={() => navegar(RUTAS.instrumentos)}
              />
            </div>
          )
        }}
      </Carga>
    </>
  )
}
