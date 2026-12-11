// Repositorio en memoria para los tests de pantallas. Se comporta como el de
// Supabase en lo que las pantallas notan: completa id y autoría, devuelve
// copias y falla con "No se encontró" si la fila no existe. Las vistas y el
// resumen no se calculan: devuelven lo que carga cada test. La excepción es la
// de Pesaje, que se calcula con lo cargado para que una edición cambie la
// variación igual que en la base (C54).
import { ErrorDeLaApp, MENSAJE_NO_SE_ENCONTRO } from '../../src/datos/errores.ts'
import type {
  Alta,
  Cambios,
  Fila,
  FilaDeInversion,
  FilaResumenMes,
  FiltroDeInversiones,
  OperacionVigente,
  PedidoDePrecios,
  Origen,
  PesoParaGuardar,
  PuntoDeEvolucion,
  Repositorio,
  RindeDelFondo,
  TablaConId,
  TablaDelMes,
  TotalDeInversiones,
} from '../../src/datos/repositorio.ts'
import { mesDe, mesSiguiente } from '../../src/dominio/fechas.ts'

export type DatosFalsos = { [T in Origen]?: Fila<T>[] } & {
  resumenMes?: FilaResumenMes[]
  /** La evolución de cada posición, con la clave "cuenta|instrumento". */
  evolucion?: Record<string, PuntoDeEvolucion[]>
  /** El rinde de cada fondo, por id de instrumento. */
  rinde?: Record<string, RindeDelFondo>
  /** Lo que devuelve Inversiones para cada filtro, con la clave "persona|cuenta" ("|" es sin filtros). */
  inversiones?: Record<string, FilaDeInversion[]>
  /** Los totales para cada filtro, con la misma clave. */
  totales?: Record<string, TotalDeInversiones[]>
  esMiembro?: boolean
  /** Lo que contesta el pedido de precios de mercado al abrir la app. Por defecto, null: como una copia sin el servicio. */
  preciosDeMercado?: () => Promise<PedidoDePrecios | null>
  /** El email de quien está conectado. Queda en la autoría de lo que se carga. */
  email?: string
}

type FilaSuelta = Record<string, unknown>

const deFabrica = { creado_por: null, creado_en: '2026-10-26T12:00:00Z', modificado_por: null, modificado_en: null }

/** Los mercados, como los carga la migración (C161). USA y Cripto van solo en dólares. */
export const MERCADOS: Fila<'mercado'>[] = [
  { codigo: 'ARG', nombre: 'Argentina', solo_dolares: false, ...deFabrica },
  { codigo: 'USA', nombre: 'USA', solo_dolares: true, ...deFabrica },
  { codigo: 'CRIPTO', nombre: 'Cripto', solo_dolares: true, ...deFabrica },
]

/** Qué mercados admite cada tipo, y cuál arranca elegido, como los carga la migración (C161, C162). */
export const TIPOS_DE_MERCADO: Fila<'tipo_mercado'>[] = [
  { tipo: 'ACCION', mercado: 'ARG', por_defecto: true, ...deFabrica },
  { tipo: 'ACCION', mercado: 'USA', por_defecto: false, ...deFabrica },
  { tipo: 'ETF', mercado: 'ARG', por_defecto: false, ...deFabrica },
  { tipo: 'ETF', mercado: 'USA', por_defecto: true, ...deFabrica },
  { tipo: 'CEDEAR', mercado: 'ARG', por_defecto: true, ...deFabrica },
  { tipo: 'ON', mercado: 'ARG', por_defecto: true, ...deFabrica },
  { tipo: 'FCI', mercado: 'ARG', por_defecto: true, ...deFabrica },
  { tipo: 'CRIPTO', mercado: 'CRIPTO', por_defecto: true, ...deFabrica },
]

const mercadoPorDefecto = (tipo: unknown) => TIPOS_DE_MERCADO.find((t) => t.tipo === tipo && t.por_defecto)?.mercado ?? 'ARG'

// Los controles del mercado, como los de la base (C163), para que la pantalla traduzca el mismo error.
function controlarMercado(fila: FilaSuelta) {
  if (!TIPOS_DE_MERCADO.some((t) => t.tipo === fila.tipo && t.mercado === fila.mercado)) {
    throw {
      code: '23503',
      message: 'insert or update on table "instrumento" violates foreign key constraint "instrumento_tipo_mercado_fk"',
    }
  }
  if (MERCADOS.find((m) => m.codigo === fila.mercado)?.solo_dolares && fila.moneda !== 'USD') {
    throw { code: '23514', message: 'new row for relation "instrumento" violates check constraint "instrumento_solo_dolares"' }
  }
}

// Lo que la base completa sola cuando no se manda, además del id y la autoría.
const POR_DEFECTO: { [T in TablaConId]?: Partial<Fila<T>> } = {
  persona: { email: null },
  cuenta: { nombre: null },
  instrumento: { vencimiento: null },
  operacion: { comision: 0 },
  gasto: { persona_id: null, descripcion: null },
  ingreso: { cuenta_id: null, descripcion: null },
  pesaje_integrante: { objetivo: 'ninguno', activo: true },
  pesaje: { observaciones: null },
}

// Columnas numeric: la app las manda como texto y la API las devuelve como número.
const NUMERICAS = new Set(['cantidad', 'precio_unitario', 'comision', 'monto', 'ratio', 'valor_nominal_residual', 'peso'])

// Las tablas de detalle de cada tipo de instrumento, con sus columnas (C10).
const DETALLES = {
  instrumento_fci: { tipo: 'FCI', columnas: ['codigo_cafci'] },
  instrumento_cedear: { tipo: 'CEDEAR', columnas: ['ratio', 'subyacente'] },
  instrumento_on: { tipo: 'ON', columnas: ['emisor', 'valor_nominal_residual'] },
} as const

// Los errores que daría la base, para que la pantalla los traduzca igual.
const PESAJE_REPETIDO = {
  code: '23505',
  message: 'duplicate key value violates unique constraint "pesaje_integrante_fecha_unico"',
}
const SIN_PESOS = { code: 'LH007', message: 'Cargá al menos un peso' }
const INTEGRANTE_CON_PESAJES = {
  code: '23503',
  message:
    'update or delete on table "pesaje_integrante" violates foreign key constraint "pesaje_pesaje_integrante_fk" on table "pesaje"',
}

function comoLaBase(datos: object): FilaSuelta {
  return Object.fromEntries(
    Object.entries(datos).map(([columna, valor]) => [
      columna,
      NUMERICAS.has(columna) && typeof valor === 'string' ? Number(valor) : valor,
    ]),
  )
}

export function crearRepositorioFalso(datos: DatosFalsos = {}): Repositorio {
  const {
    resumenMes = [],
    evolucion = {},
    rinde = {},
    inversiones = {},
    totales = {},
    esMiembro = true,
    preciosDeMercado = async () => null,
    email = 'ana@example.com',
    ...iniciales
  } = datos
  const claveDeFiltro = ({ persona = '', cuenta = '' }: FiltroDeInversiones) => `${persona}|${cuenta}`
  const tablas = new Map<Origen, FilaSuelta[]>(
    Object.entries(iniciales).map(([origen, filas]) => [origen as Origen, filas.map((fila) => ({ ...fila }))]),
  )
  const filasDe = (origen: Origen) => {
    if (!tablas.has(origen)) tablas.set(origen, [])
    return tablas.get(origen)!
  }
  const buscar = (tabla: TablaConId, id: string) => {
    const fila = filasDe(tabla).find((f) => f.id === id)
    if (!fila) throw new ErrorDeLaApp(MENSAJE_NO_SE_ENCONTRO)
    return fila
  }
  let orden = filasDe('operacion').length
  const autoria = () => ({ creado_por: email, creado_en: new Date().toISOString(), modificado_por: null, modificado_en: null })

  // Como la vista de la base: el nombre y el objetivo actuales, y la variación
  // contra el pesaje anterior del mismo integrante (C56).
  const pesajeConVariacion = () =>
    filasDe('pesaje').map((pesaje) => {
      const integrante = filasDe('pesaje_integrante').find((i) => i.id === pesaje.pesaje_integrante_id) ?? {}
      const anterior = filasDe('pesaje')
        .filter((p) => p.pesaje_integrante_id === pesaje.pesaje_integrante_id && String(p.fecha) < String(pesaje.fecha))
        .sort((a, b) => String(b.fecha).localeCompare(String(a.fecha)))[0]
      const variacion = anterior ? Math.round((Number(pesaje.peso) - Number(anterior.peso)) * 100) / 100 : null
      const { nombre, objetivo, activo } = integrante as FilaSuelta
      return { ...pesaje, nombre, objetivo, activo, variacion }
    })

  const repositorio: Repositorio = {
    async listar<T extends Origen>(origen: T) {
      if (origen === 'pesaje_con_variacion') return pesajeConVariacion() as Fila<T>[]
      return filasDe(origen).map((fila) => ({ ...fila })) as Fila<T>[]
    },

    async listarDelMes<T extends TablaDelMes>(tabla: T, mes: string) {
      const desde = mesDe(mes)
      const hasta = mesSiguiente(desde)
      return filasDe(tabla)
        .filter((fila) => String(fila.fecha) >= desde && String(fila.fecha) < hasta)
        .map((fila) => ({ ...fila })) as Fila<T>[]
    },

    async obtener<T extends TablaConId>(tabla: T, id: string) {
      const fila = filasDe(tabla).find((f) => f.id === id)
      return fila ? ({ ...fila } as Fila<T>) : null
    },

    async crear<T extends TablaConId>(tabla: T, alta: Alta<T>) {
      const fila = {
        ...POR_DEFECTO[tabla],
        // Sin mercado, el de su tipo, como el trigger de la base (C162).
        ...(tabla === 'instrumento' ? { mercado: mercadoPorDefecto((alta as FilaSuelta).tipo) } : {}),
        ...comoLaBase(alta),
        id: crypto.randomUUID(),
        ...(tabla === 'operacion' ? { orden: ++orden } : {}),
        ...autoria(),
      }
      filasDe(tabla).push(fila)
      return { ...fila } as Fila<T>
    },

    async editar<T extends TablaConId>(tabla: T, id: string, cambios: Cambios<T>) {
      const fila = buscar(tabla, id)
      Object.assign(fila, comoLaBase(cambios), { modificado_por: email, modificado_en: new Date().toISOString() })
      return { ...fila } as Fila<T>
    },

    async borrar(tabla, id) {
      if (tabla === 'pesaje_integrante' && filasDe('pesaje').some((p) => p.pesaje_integrante_id === id)) {
        throw INTEGRANTE_CON_PESAJES
      }
      const filas = filasDe(tabla)
      filas.splice(filas.indexOf(buscar(tabla, id)), 1)
    },

    // Como la función de la base: el instrumento y su detalle juntos. El
    // detalle sin datos se borra. Que sea del tipo correcto lo controla la base.
    async guardarInstrumento(datos, id) {
      const { codigo_cafci, ratio, subyacente, emisor, valor_nominal_residual, mercado, ...resto } = datos
      const valores: FilaSuelta = { codigo_cafci, ratio, subyacente, emisor, valor_nominal_residual }
      // Sin mercado: al crear, el de su tipo; al editar, el que tenía.
      const anterior = id ? buscar('instrumento', id) : null
      const instrumento = { ...resto, mercado: mercado ?? (anterior?.mercado as string | undefined) ?? mercadoPorDefecto(resto.tipo) }
      controlarMercado(instrumento)
      const guardado = id
        ? await repositorio.editar('instrumento', id, instrumento)
        : await repositorio.crear('instrumento', instrumento)
      for (const [tabla, { tipo, columnas }] of Object.entries(DETALLES)) {
        const filas = filasDe(tabla as Origen)
        const anterior = filas.find((fila) => fila.instrumento_id === guardado.id)
        const campos = Object.fromEntries(columnas.map((columna) => [columna, valores[columna]]))
        if (Object.values(campos).every((valor) => valor === null)) {
          if (anterior) filas.splice(filas.indexOf(anterior), 1)
        } else if (anterior) {
          Object.assign(anterior, comoLaBase(campos), { modificado_por: email, modificado_en: new Date().toISOString() })
        } else {
          filas.push({ instrumento_id: guardado.id, tipo, ...comoLaBase(campos), ...autoria() })
        }
      }
      return guardado.id
    },

    // Como la función de la base: el instrumento y su operación, o ninguno (C83).
    async guardarOperacionConInstrumento(operacion, instrumento) {
      const instrumentoId = await repositorio.guardarInstrumento(instrumento)
      try {
        const guardada = await repositorio.crear('operacion', {
          ...operacion,
          instrumento_id: instrumentoId,
          moneda: instrumento.moneda,
        })
        return guardada.id
      } catch (error) {
        for (const tabla of Object.keys(DETALLES)) {
          const filas = filasDe(tabla as Origen)
          const detalle = filas.find((fila) => fila.instrumento_id === instrumentoId)
          if (detalle) filas.splice(filas.indexOf(detalle), 1)
        }
        const instrumentos = filasDe('instrumento')
        instrumentos.splice(instrumentos.indexOf(buscar('instrumento', instrumentoId)), 1)
        throw error
      }
    },

    // Como la función de la base: todos o ninguno.
    async guardarPesajes(fecha: string, pesos: PesoParaGuardar[]) {
      if (pesos.length === 0) throw SIN_PESOS
      const yaCargados = filasDe('pesaje').filter((p) => p.fecha === fecha).map((p) => p.pesaje_integrante_id)
      const ids = pesos.map((p) => p.pesaje_integrante_id)
      if (ids.some((id, i) => yaCargados.includes(id) || ids.indexOf(id) !== i)) throw PESAJE_REPETIDO
      for (const peso of pesos) await repositorio.crear('pesaje', { ...peso, fecha })
      return pesos.length
    },

    async resumenMes() {
      return resumenMes.map((fila) => ({ ...fila }))
    },

    async evolucionDeLaPosicion(cuentaId, instrumentoId) {
      return (evolucion[`${cuentaId}|${instrumentoId}`] ?? []).map((punto) => ({ ...punto }))
    },

    async rindeDelFondo(instrumentoId) {
      const fila = rinde[instrumentoId]
      return fila ? { ...fila } : null
    },

    async inversiones(filtro) {
      return (inversiones[claveDeFiltro(filtro)] ?? []).map((fila) => ({ ...fila }))
    },

    async totalesDeInversiones(filtro) {
      return (totales[claveDeFiltro(filtro)] ?? []).map((fila) => ({ ...fila }))
    },

    // Como la vista de la base, que ya trae solo la tenencia actual (C143).
    async operacionesVigentes(instrumentoId) {
      return filasDe('operacion_vigente')
        .filter((fila) => fila.instrumento_id === instrumentoId)
        .map((fila) => ({ ...fila })) as OperacionVigente[]
    },

    async esMiembro() {
      return esMiembro
    },

    async pedirPreciosDeMercado() {
      return preciosDeMercado()
    },
  }
  return repositorio
}
