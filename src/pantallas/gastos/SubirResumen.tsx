// Subir el resumen de una tarjeta de crédito (T9). El PDF se lee acá, en el
// navegador, y no se guarda ni sale del dispositivo (C180): a la base llegan
// solo las fechas, las líneas y los totales. Antes de guardar se ve todo lo que
// se leyó (C175), y un resumen que no cuadra no tiene botón de guardar (C177).
// La base vuelve a cuadrarlo y deja un gasto por moneda (C176).
import { useQueryClient } from '@tanstack/react-query'
import { useId, useRef, useState, type ChangeEvent, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router'
import { Carga } from '../../componentes/Carga.tsx'
import { Encabezado } from '../../componentes/Encabezado.tsx'
import { Monto } from '../../componentes/Monto.tsx'
import { useRepositorio } from '../../datos/contexto.tsx'
import { delMes, useListas } from '../../datos/consultas.ts'
import { idDelResumenYaCargado, MENSAJES_DE_COLUMNA, traducirError } from '../../datos/errores.ts'
import { useLeerPdf, type LeerPdf } from '../../datos/lector-de-pdf.tsx'
import type { MotivoDeError } from '../../datos/pdf.ts'
import type { Fila } from '../../datos/repositorio.ts'
import { hoy } from '../../dominio/fechas.ts'
import { formatearFecha } from '../../dominio/formato.ts'
import { MONEDAS, NOMBRE_DE_MONEDA } from '../../dominio/moneda.ts'
import { porNombre } from '../../dominio/nombres.ts'
import { cuadrar, mensajeDeDiferencia, type Cuadre } from '../../dominio/resumenes/cuadrar.ts'
import { aCentavos } from '../../dominio/resumenes/detalle.ts'
import { reconocer } from '../../dominio/resumenes/reconocer.ts'
import {
  centavosATexto,
  FORMATOS,
  NOMBRE_DE_FORMATO,
  type LineaDelResumen,
  type ResumenLeido,
} from '../../dominio/resumenes/resumen.ts'
import { RUTAS, rutaDeResumen, rutaDelMes } from '../../rutas.ts'
import { volverAResumenes } from './Resumenes.tsx'


/** Lo que pasó al leer el PDF elegido. */
type Lectura =
  | { estado: 'leyendo' }
  | { estado: 'leido'; resumen: ResumenLeido; cuadre: Cuadre }
  | { estado: 'no_se_lee'; motivo: string | null }

/** Lo que pasó al querer guardar. */
type Guardado = { estado: 'guardando' } | { estado: 'ya_cargado'; id: string } | { estado: 'error'; mensaje: string }

const MOTIVO_DEL_PDF: Record<MotivoDeError, string> = {
  contraseña: 'El PDF tiene contraseña.',
  sin_texto: 'El PDF no tiene texto: parece escaneado.',
  ilegible: 'El archivo no es un PDF que se pueda abrir.',
}

/** "Visa de Santander, Visa de ICBC y Mercado Pago" */
function formatosQueSeLeen(): string {
  const nombres = FORMATOS.map((formato) => NOMBRE_DE_FORMATO[formato])
  return `${nombres.slice(0, -1).join(', ')} y ${nombres.at(-1)}`
}

function primeraEnMinuscula(texto: string) {
  return texto.charAt(0).toLowerCase() + texto.slice(1)
}

async function leerResumen(archivo: File, leerPdf: LeerPdf): Promise<Lectura> {
  let texto
  try {
    texto = await leerPdf(await archivo.arrayBuffer())
  } catch {
    return { estado: 'no_se_lee', motivo: MOTIVO_DEL_PDF.ilegible }
  }
  if (!texto.ok) return { estado: 'no_se_lee', motivo: MOTIVO_DEL_PDF[texto.motivo] }
  const reconocido = reconocer(texto.paginas, hoy())
  if (reconocido.ok) return { estado: 'leido', resumen: reconocido.resumen, cuadre: cuadrar(reconocido.resumen) }
  if (reconocido.motivo === 'no_reconocido') return { estado: 'no_se_lee', motivo: null }
  return {
    estado: 'no_se_lee',
    motivo: `Parece de ${NOMBRE_DE_FORMATO[reconocido.formato]}, pero ${primeraEnMinuscula(reconocido.error)}.`,
  }
}

/**
 * La categoría de un resumen ya cargado (C182): la de su gasto, que está en el
 * mes de su vencimiento. Sin resumen no hay.
 */
function useCategoriaDe(resumen: Fila<'resumen_tarjeta'> | undefined): string | undefined {
  const cargado = useListas(resumen ? { gastos: delMes('gasto', resumen.fecha_vencimiento) } : {})
  if (!resumen || cargado.estado !== 'listo') return undefined
  const gastos = (cargado.datos as { gastos?: Fila<'gasto'>[] }).gastos ?? []
  return gastos.find((gasto) => gasto.resumen_tarjeta_id === resumen.id)?.tipo_gasto_id
}

/**
 * El resumen más nuevo, por cierre, que dejó algún gasto: un total mayor que
 * cero en alguna moneda (C176). Uno sin gasto no tiene categoría.
 */
function ultimoConGasto(resumenes: Fila<'resumen_tarjeta'>[], totales: Fila<'resumen_tarjeta_total'>[]) {
  const conGasto = new Set(totales.filter((total) => aCentavos(total.total) > 0n).map((total) => total.resumen_tarjeta_id))
  return resumenes
    .filter((resumen) => conGasto.has(resumen.id))
    .sort((a, b) => b.fecha_cierre.localeCompare(a.fecha_cierre))[0]
}

export function SubirResumen() {
  const cargado = useListas({
    tarjetas: 'tarjeta',
    personas: 'persona',
    tipos: 'tipo_gasto',
    resumenes: 'resumen_tarjeta',
    totales: 'resumen_tarjeta_total',
  })

  return (
    <>
      <Encabezado titulo="Subir resumen de tarjeta" volver={volverAResumenes} />
      <Carga cargado={cargado}>
        {(catalogos) =>
          catalogos.tarjetas.length === 0 ? (
            <div className="detalle">
              <p className="vacio">Todavía no hay tarjetas. Cargá la tarjeta, con su dueño, antes de subir su resumen.</p>
              <Link to={RUTAS.tarjetaNueva} className="boton boton-principal">
                Cargar una tarjeta
              </Link>
            </div>
          ) : (
            <Subir {...catalogos} />
          )
        }
      </Carga>
    </>
  )
}

type Catalogos = {
  tarjetas: Fila<'tarjeta'>[]
  personas: Fila<'persona'>[]
  tipos: Fila<'tipo_gasto'>[]
  resumenes: Fila<'resumen_tarjeta'>[]
  totales: Fila<'resumen_tarjeta_total'>[]
}

function Subir({ tarjetas, personas, tipos, resumenes, totales }: Catalogos) {
  const repositorio = useRepositorio()
  const consultas = useQueryClient()
  const leerPdf = useLeerPdf()
  const navegar = useNavigate()

  const [tarjetaId, setTarjetaId] = useState('')
  // La categoría elegida a mano y con qué tarjeta elegida. La categoría viene
  // elegida (C182), en este orden: la elegida a mano con esta tarjeta, la del
  // último resumen de esta tarjeta, la elegida a mano con otra tarjeta y la
  // del último resumen de cualquier tarjeta.
  const [categoriaElegida, setCategoriaElegida] = useState<{ valor: string; tarjetaId: string } | null>(null)
  const [lectura, setLectura] = useState<Lectura | null>(null)
  const [guardado, setGuardado] = useState<Guardado | null>(null)
  const [faltan, setFaltan] = useState(false)

  const deLaTarjeta = resumenes.filter((resumen) => resumen.tarjeta_id === tarjetaId)
  const categoriaDeLaTarjeta = useCategoriaDe(tarjetaId ? ultimoConGasto(deLaTarjeta, totales) : undefined)
  const categoriaDelGrupo = useCategoriaDe(ultimoConGasto(resumenes, totales))
  const elegidaConEstaTarjeta = categoriaElegida?.tarjetaId === tarjetaId
  const categoria =
    (elegidaConEstaTarjeta
      ? categoriaElegida.valor
      : (categoriaDeLaTarjeta ?? categoriaElegida?.valor ?? categoriaDelGrupo)) ?? ''
  // Solo cuenta la última lectura: un PDF elegido antes que termine de leerse después no la pisa.
  const ultimaLectura = useRef(0)

  const tarjeta = tarjetas.find((fila) => fila.id === tarjetaId)
  const nombreDePersona = (id: string) => personas.find((persona) => persona.id === id)?.nombre ?? ''

  function elegirTarjeta(id: string) {
    setTarjetaId(id)
    setGuardado(null)
  }

  async function elegirArchivo(evento: ChangeEvent<HTMLInputElement>) {
    const archivo = evento.target.files?.[0]
    const esta = ++ultimaLectura.current
    setGuardado(null)
    if (!archivo) {
      setLectura(null)
      return
    }
    setLectura({ estado: 'leyendo' })
    const leida = await leerResumen(archivo, leerPdf)
    if (esta === ultimaLectura.current) setLectura(leida)
  }

  async function guardar(resumen: ResumenLeido) {
    if (!tarjetaId || !categoria) {
      setFaltan(true)
      return
    }
    setGuardado({ estado: 'guardando' })
    try {
      await repositorio.guardarResumenDeTarjeta(tarjetaId, categoria, resumen)
    } catch (error) {
      void consultas.invalidateQueries()
      const id = idDelResumenYaCargado(error)
      setGuardado(id ? { estado: 'ya_cargado', id } : { estado: 'error', mensaje: traducirError(error).mensaje })
      return
    }
    await consultas.invalidateQueries()
    navegar(rutaDelMes(RUTAS.gastos, resumen.vencimiento))
  }

  return (
    <div className="subir-resumen">
      <div className="formulario columna-formulario">
        <Lista
          etiqueta="Tarjeta"
          valor={tarjetaId}
          alCambiar={elegirTarjeta}
          sinElegir="Elegí la tarjeta"
          opciones={porNombre(tarjetas).map((fila) => ({
            valor: fila.id,
            texto: `${fila.nombre}, de ${nombreDePersona(fila.persona_id)}`,
          }))}
          error={faltan && !tarjetaId ? MENSAJES_DE_COLUMNA.tarjeta_id : undefined}
        />
        <Lista
          etiqueta="Categoría"
          valor={categoria}
          alCambiar={(valor) => setCategoriaElegida({ valor, tarjetaId })}
          sinElegir="Elegí la categoría"
          opciones={porNombre(tipos).map((fila) => ({ valor: fila.id, texto: fila.nombre }))}
          ayuda="La de los gastos que deja el resumen, uno por moneda"
          error={faltan && !categoria ? MENSAJES_DE_COLUMNA.tipo_gasto_id : undefined}
        />
        <ElegirPdf alElegir={elegirArchivo} />
      </div>

      {lectura?.estado === 'leyendo' && (
        <p role="status" className="cargando">
          Leyendo el resumen…
        </p>
      )}
      {lectura?.estado === 'no_se_lee' && (
        <div role="alert" className="formulario-error">
          <p>No puedo leer este resumen.</p>
          {lectura.motivo && <p>{lectura.motivo}</p>}
          <p>{`Por ahora leo los resúmenes de ${formatosQueSeLeen()}.`}</p>
        </div>
      )}
      {lectura?.estado === 'leido' && (
        <VistaPrevia resumen={lectura.resumen} tarjeta={tarjeta?.nombre}>
          {lectura.cuadre.ok ? (
            <>
              {guardado?.estado === 'ya_cargado' && (
                <div role="alert" className="formulario-error">
                  <p>Este resumen ya está cargado. No se guardó otra vez.</p>
                  <Link to={rutaDeResumen(guardado.id)}>Ver el resumen cargado</Link>
                </div>
              )}
              {guardado?.estado === 'error' && (
                <p role="alert" className="formulario-error">
                  {guardado.mensaje}
                </p>
              )}
              <button
                type="button"
                className="boton boton-principal"
                disabled={guardado?.estado === 'guardando'}
                onClick={() => void guardar(lectura.resumen)}
              >
                {guardado?.estado === 'guardando' ? 'Guardando…' : 'Guardar resumen'}
              </button>
            </>
          ) : (
            <div role="alert" className="formulario-error">
              <p>No se puede guardar: no cuadra.</p>
              {lectura.cuadre.sinLineas && <p>No encontré ninguna línea en el resumen.</p>}
              {lectura.cuadre.diferencias.map((diferencia) => (
                <p key={diferencia.moneda}>{`${mensajeDeDiferencia(diferencia)}.`}</p>
              ))}
            </div>
          )}
        </VistaPrevia>
      )}
    </div>
  )
}

type Opcion = { valor: string; texto: string }

/** Una lista para elegir, con su etiqueta, su ayuda y su error, como Campo pero fuera de un Formulario. */
function Lista(props: {
  etiqueta: string
  valor: string
  alCambiar: (valor: string) => void
  sinElegir: string
  opciones: Opcion[]
  ayuda?: string
  error?: string
}) {
  const id = useId()
  const descripcion = [props.ayuda && `${id}-ayuda`, props.error && `${id}-error`].filter(Boolean).join(' ')
  return (
    <div className="campo">
      <label htmlFor={id}>{props.etiqueta}</label>
      <select
        id={id}
        value={props.valor}
        aria-invalid={props.error ? true : undefined}
        aria-describedby={descripcion || undefined}
        onChange={(evento) => props.alCambiar(evento.target.value)}
      >
        <option value="">{props.sinElegir}</option>
        {props.opciones.map((opcion) => (
          <option key={opcion.valor} value={opcion.valor}>
            {opcion.texto}
          </option>
        ))}
      </select>
      {props.ayuda && (
        <p id={`${id}-ayuda`} className="campo-ayuda">
          {props.ayuda}
        </p>
      )}
      {props.error && (
        <p id={`${id}-error`} className="campo-error">
          {props.error}
        </p>
      )}
    </div>
  )
}

function ElegirPdf({ alElegir }: { alElegir: (evento: ChangeEvent<HTMLInputElement>) => void }) {
  const id = useId()
  return (
    <div className="campo">
      <label htmlFor={id}>Resumen en PDF</label>
      <input
        id={id}
        type="file"
        accept="application/pdf,.pdf"
        aria-describedby={`${id}-ayuda`}
        // Al abrir el selector se suelta el archivo anterior: elegir el mismo otra vez lo vuelve a leer.
        onClick={(evento) => {
          evento.currentTarget.value = ''
        }}
        onChange={alElegir}
      />
      <p id={`${id}-ayuda`} className="campo-ayuda">
        Se lee en este dispositivo. El archivo no se guarda.
      </p>
    </div>
  )
}

function textoDeLaLinea(linea: LineaDelResumen): string {
  const partes = [linea.tarjeta, linea.cuota && `cuota ${linea.cuota.numero} de ${linea.cuota.de}`]
  return partes.filter(Boolean).join(' · ')
}

function VistaPrevia({ resumen, tarjeta, children }: { resumen: ResumenLeido; tarjeta?: string; children: ReactNode }) {
  const titulo = tarjeta ? `Resumen de ${tarjeta}` : 'Resumen leído'
  const id = useId()
  return (
    <section className="vista-previa-resumen" aria-labelledby={id}>
      <h2 id={id}>{titulo}</h2>
      <p className="nota">{`Leído como ${NOMBRE_DE_FORMATO[resumen.formato]}. Revisá cada línea antes de guardar.`}</p>
      <dl className="resumen-fechas">
        <div>
          <dt>Cierre</dt>
          <dd>{formatearFecha(resumen.cierre)}</dd>
        </div>
        <div>
          <dt>Vencimiento</dt>
          <dd>{formatearFecha(resumen.vencimiento)}</dd>
        </div>
      </dl>
      <ul className="lineas-del-resumen" aria-label="Líneas del resumen">
        {resumen.lineas.map((linea, indice) => (
          <li key={indice} className="linea-del-resumen">
            <span className="linea-fecha">{linea.fecha ? formatearFecha(linea.fecha) : ''}</span>
            <span className="linea-descripcion">
              {linea.descripcion}
              {textoDeLaLinea(linea) && <span className="linea-detalle">{` · ${textoDeLaLinea(linea)}`}</span>}
            </span>
            <span className="linea-monto">
              <Monto valor={centavosATexto(linea.centavos)} moneda={linea.moneda} />
            </span>
          </li>
        ))}
      </ul>
      <h3 id={`${id}-total`}>Total a pagar</h3>
      <ul className="totales-del-resumen" aria-labelledby={`${id}-total`}>
        {MONEDAS.map((moneda) => (
          <li key={moneda}>
            <span>{`En ${NOMBRE_DE_MONEDA[moneda].toLowerCase()}`}</span>
            <Monto valor={centavosATexto(resumen.totales[moneda])} moneda={moneda} />
          </li>
        ))}
      </ul>
      {children}
    </section>
  )
}
