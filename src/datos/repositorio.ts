// Todo lo que la app lee y guarda en la base pasa por acá. La versión de este
// archivo habla con Supabase. La de tests/interfaz/ guarda en memoria, para
// probar las pantallas sin red ni base.
import type { SupabaseClient } from '@supabase/supabase-js'
import { mesDe, mesSiguiente } from '../dominio/fechas.ts'
import { resumenParaGuardar, type ResumenLeido } from '../dominio/resumenes/resumen.ts'
import type { Cliente } from './cliente.ts'
import { ErrorDeLaApp, MENSAJE_NO_SE_ENCONTRO } from './errores.ts'
import type { Database } from './tipos-base.ts'

// El código de Postgres para un texto que no tiene forma de uuid.
const ID_INVALIDO = '22P02'

type Esquema = Database['public']
export type Tabla = keyof Esquema['Tables']
export type Vista = keyof Esquema['Views']
export type Origen = Tabla | Vista

// Los tipos generados marcan como opcional toda columna de una vista. Las
// nuestras no tienen nulos: cada columna sale de un not null o de un coalesce.
// La excepción son las del valor actual, que sin precio vienen null y nunca 0
// (regla 5). Mantenerles el null obliga a cada pantalla a decir "Sin precio".
// En Pesaje, el primer pesaje no tiene variación (C56) y las observaciones son
// opcionales.
export type ColumnasSinPrecio = 'fecha_valor' | 'valor' | 'rendimiento' | 'rendimiento_pct'
type ColumnasDePesajeQuePuedenFaltar = 'variacion' | 'observaciones'
type SinNulos<T> = {
  [K in keyof T]: K extends ColumnasSinPrecio | ColumnasDePesajeQuePuedenFaltar ? T[K] : NonNullable<T[K]>
}

export type Fila<T extends Origen> = T extends Tabla
  ? Esquema['Tables'][T]['Row']
  : T extends Vista
    ? SinNulos<Esquema['Views'][T]['Row']>
    : never

/** Las tablas que se editan y se borran por id. Los tipos de instrumento y de operación tienen código. */
export type TablaConId = { [T in Tabla]: Fila<T> extends { id: string } ? T : never }[Tabla]

/** Las tablas que crecen todos los meses. Se leen de a un mes, porque la API corta en 1.000 filas. */
export type TablaDelMes = 'gasto' | 'ingreso'

// Lo completa la base: el id, el orden de carga y la autoría (C27).
type DeLaBase = 'id' | 'orden' | 'creado_por' | 'creado_en' | 'modificado_por' | 'modificado_en'

// Los montos, las cantidades y los precios se mandan como texto exacto, que es
// lo que devuelve leerNumero. Vuelven como número.
type ConNumerosComoTexto<T> = { [K in keyof T]: number extends NonNullable<T[K]> ? T[K] | string : T[K] }

export type Alta<T extends TablaConId> = ConNumerosComoTexto<Omit<Esquema['Tables'][T]['Insert'], DeLaBase>>
export type Cambios<T extends TablaConId> = ConNumerosComoTexto<Omit<Esquema['Tables'][T]['Update'], DeLaBase>>

export type FilaResumenMes = Esquema['Functions']['resumen_mes']['Returns'][number]

/** Un día con valor publicado en la evolución de una posición (C114). */
export type PuntoDeEvolucion = Esquema['Functions']['evolucion_de_la_posicion']['Returns'][number]

/**
 * Cuánto cambió el valor de la cuotaparte de un fondo, como fracción (0,021 es
 * 2,1 %), con la fecha desde la que se midió (C118). Lo que no se puede medir
 * viene null y nunca 0 (regla 5, C119).
 */
export type RindeDelFondo = Esquema['Functions']['rinde_del_fondo']['Returns'][number]

/** Los filtros de Inversiones. Con cuenta, vale la cuenta (C130). Vacío es todo. */
export type FiltroDeInversiones = { persona?: string; cuenta?: string }

/**
 * Un instrumento con lo que tiene en las cuentas filtradas, sumado (C127). Los
 * precios van en la unidad que se muestra (C140). Sin precio, el precio
 * actual, el valor y el rendimiento vienen null y nunca 0 (regla 5).
 */
export type FilaDeInversion = Esquema['Functions']['inversiones']['Returns'][number]

/** Lo invertido en una moneda (C131). Con algún instrumento sin precio, el valor es parcial (C132). */
export type TotalDeInversiones = Esquema['Functions']['totales_de_inversiones']['Returns'][number]

/**
 * Una operación de la tenencia actual de una cuenta (C141, C143). Una venta no
 * tiene invertido, valor ni rendimiento (C142), y una compra sin precio no
 * tiene valor ni rendimiento (regla 5).
 */
export type OperacionVigente = Omit<Fila<'operacion_vigente'>, 'invertido'> & { invertido: number | null }

/** Un instrumento con sus datos propios (C10). Los de otro tipo van en null. */
export type DatosDeInstrumento = {
  tipo: string
  ticker: string
  nombre: string
  moneda: Esquema['Enums']['moneda']
  vencimiento: string | null
  codigo_cafci: string | null
  ratio: string | null
  subyacente: string | null
  emisor: string | null
  valor_nominal_residual: string | null
  /** Argentina, USA o Cripto (C161). Sin mercado, la base pone el de su tipo; al editar, deja el que tenía. */
  mercado: string | null
}

/** Una operación sin su instrumento, que todavía no existe. La moneda es la del instrumento. */
export type OperacionSinInstrumento = Omit<Alta<'operacion'>, 'instrumento_id' | 'moneda'>

/** Lo que contestó el servidor al pedirle precios de mercado al abrir la app (C148). */
export type PedidoDePrecios = { pedido: boolean; guardados: number }

/** Dónde le pide la app al servidor que traiga precios de mercado. Es del mismo sitio: Nginx lo pasa al proceso. */
export const RUTA_DE_PRECIOS = '/api/precios'
/** Más que esto no se espera: el pedido corre por detrás y la app no lo necesita. */
const ESPERA_DE_PRECIOS_MS = 60_000

/** Un peso de la carga de un pesaje. El peso va como texto exacto, igual que los montos. */
export type PesoParaGuardar = { pesaje_integrante_id: string; peso: string; observaciones: string | null }

export interface Repositorio {
  /** Todas las filas de una tabla o una vista. */
  listar<T extends Origen>(origen: T): Promise<Fila<T>[]>
  /** Las filas de un mes. El mes es cualquier día del mes. */
  listarDelMes<T extends TablaDelMes>(tabla: T, mes: string): Promise<Fila<T>[]>
  /** Una fila por su id, o null si no existe. */
  obtener<T extends TablaConId>(tabla: T, id: string): Promise<Fila<T> | null>
  crear<T extends TablaConId>(tabla: T, datos: Alta<T>): Promise<Fila<T>>
  /** Si la fila ya no existe, falla con "No se encontró" en lugar de pasar por buena. */
  editar<T extends TablaConId>(tabla: T, id: string, cambios: Cambios<T>): Promise<Fila<T>>
  /** Si la fila ya no existe, falla con "No se encontró" en lugar de pasar por buena. */
  borrar(tabla: TablaConId, id: string): Promise<void>
  /**
   * Guarda un instrumento y sus datos propios en una sola transacción (C10).
   * Sin id es uno nuevo. Devuelve el id.
   */
  guardarInstrumento(datos: DatosDeInstrumento, id?: string): Promise<string>
  /**
   * Guarda un instrumento nuevo y su primera operación juntos, o ninguno
   * (C83). Devuelve el id de la operación.
   */
  guardarOperacionConInstrumento(operacion: OperacionSinInstrumento, instrumento: DatosDeInstrumento): Promise<string>
  /**
   * Guarda la carga de un pesaje, todos juntos en una fecha (C50). Se guarda
   * entera o no se guarda. Devuelve cuántos pesos guardó.
   */
  guardarPesajes(fecha: string, pesos: PesoParaGuardar[]): Promise<number>
  /**
   * Guarda un resumen de tarjeta leído del PDF, entero o nada: la base vuelve
   * a comprobar que cuadra (C177), rechaza el mismo cierre (C179) y deja un
   * gasto por moneda con total mayor que cero en la categoría elegida (C176).
   * Devuelve el id del resumen.
   */
  guardarResumenDeTarjeta(tarjetaId: string, tipoGastoId: string, resumen: ResumenLeido): Promise<string>
  /** Las líneas de un resumen de tarjeta, en el orden del PDF (C183). */
  lineasDelResumen(resumenId: string): Promise<Fila<'resumen_tarjeta_linea'>[]>
  /**
   * Ingresos, gastos y lo que queda, una fila por moneda (C21). El mes es
   * cualquier día del mes. Con una persona, sus ingresos, sus gastos y los
   * comunitarios del grupo (C25).
   */
  resumenMes(mes: string, personaId?: string): Promise<FilaResumenMes[]>
  /**
   * Un punto por cada día con valor publicado desde la primera compra: lo que
   * valía la tenencia y lo invertido a costo ese día (C114). Los días sin valor
   * no están, y no valen cero (C116).
   */
  evolucionDeLaPosicion(cuentaId: string, instrumentoId: string): Promise<PuntoDeEvolucion[]>
  /** El rinde del fondo, o null si todavía no tiene ningún valor (C118). */
  rindeDelFondo(instrumentoId: string): Promise<RindeDelFondo | null>
  /** Una fila por instrumento, sumada entre las cuentas que dejan los filtros (C127, C130). */
  inversiones(filtro: FiltroDeInversiones): Promise<FilaDeInversion[]>
  /** Una fila por moneda con algo invertido, con los mismos filtros (C131). */
  totalesDeInversiones(filtro: FiltroDeInversiones): Promise<TotalDeInversiones[]>
  /** Las operaciones de la tenencia actual de un instrumento en cada cuenta, en orden (C141). */
  operacionesVigentes(instrumentoId: string): Promise<OperacionVigente[]>
  /** Si quien está conectado tiene su email cargado en una persona. */
  esMiembro(): Promise<boolean>
  /**
   * Le pide al servidor que traiga los precios de mercado (C148). Manda solo la
   * sesión (C157). Nunca falla: ante cualquier problema devuelve null y la app
   * sigue con los precios guardados (C155).
   */
  pedirPreciosDeMercado(): Promise<PedidoDePrecios | null>
}

function esPedidoDePrecios(cuerpo: unknown): cuerpo is PedidoDePrecios {
  if (typeof cuerpo !== 'object' || cuerpo === null) return false
  const { pedido, guardados } = cuerpo as Record<string, unknown>
  return typeof pedido === 'boolean' && typeof guardados === 'number' && Number.isInteger(guardados) && guardados >= 0
}

export function crearRepositorioSupabase(
  cliente: Cliente,
  { fetch: pedir = (entrada, opciones) => fetch(entrada, opciones) }: { fetch?: typeof fetch } = {},
): Repositorio {
  // supabase-js no sigue los tipos cuando la tabla llega como parámetro, así
  // que las consultas genéricas van sin tipos y la interfaz pone los suyos.
  const sinTipos = cliente as unknown as SupabaseClient

  // Lo que va en null no se manda, y la base lo toma como vacío. Los números
  // van como texto exacto, igual que en las tablas.
  const argumentos = (datos: object) =>
    Object.fromEntries(Object.entries(datos).flatMap(([campo, valor]) => (valor == null ? [] : [[`p_${campo}`, valor]])))

  return {
    // Trae todo. La API corta en 1.000 filas: gastos e ingresos se leen de a
    // un mes, y las operaciones van a necesitar un filtro cuando crezcan.
    async listar<T extends Origen>(origen: T) {
      const { data, error } = await sinTipos.from(origen).select('*')
      if (error) throw error
      return data as Fila<T>[]
    },

    async listarDelMes<T extends TablaDelMes>(tabla: T, mes: string) {
      const desde = mesDe(mes)
      const { data, error } = await sinTipos.from(tabla).select('*').gte('fecha', desde).lt('fecha', mesSiguiente(desde))
      if (error) throw error
      return data as Fila<T>[]
    },

    async obtener<T extends TablaConId>(tabla: T, id: string) {
      const { data, error } = await sinTipos.from(tabla).select('*').eq('id', id).maybeSingle()
      // Un id mal escrito en la dirección es una fila que no existe.
      if (error?.code === ID_INVALIDO) return null
      if (error) throw error
      return data as Fila<T> | null
    },

    async crear<T extends TablaConId>(tabla: T, datos: Alta<T>) {
      const { data, error } = await sinTipos.from(tabla).insert(datos as object).select().single()
      if (error) throw error
      return data as Fila<T>
    },

    async editar<T extends TablaConId>(tabla: T, id: string, cambios: Cambios<T>) {
      const { data, error } = await sinTipos.from(tabla).update(cambios as object).eq('id', id).select()
      if (error) throw error
      const [fila] = data
      if (!fila) throw new ErrorDeLaApp(MENSAJE_NO_SE_ENCONTRO)
      return fila as Fila<T>
    },

    async borrar(tabla, id) {
      const { data, error } = await sinTipos.from(tabla).delete().eq('id', id).select('id')
      if (error) throw error
      if (data.length === 0) throw new ErrorDeLaApp(MENSAJE_NO_SE_ENCONTRO)
    },

    async guardarInstrumento(datos, id) {
      const { data, error } = await sinTipos.rpc('guardar_instrumento', argumentos({ ...datos, id }))
      if (error) throw error
      return data as string
    },

    async guardarOperacionConInstrumento({ tipo, ...operacion }, instrumento) {
      // "tipo" es el del instrumento. El de la operación viaja con su nombre.
      const { data, error } = await sinTipos.rpc(
        'guardar_operacion_con_instrumento',
        argumentos({ ...operacion, tipo_operacion: tipo, ...instrumento }),
      )
      if (error) throw error
      return data as string
    },

    async guardarPesajes(fecha, pesos) {
      const { data, error } = await cliente.rpc('guardar_pesajes', { p_fecha: fecha, p_pesos: pesos })
      if (error) throw error
      return data
    },

    async guardarResumenDeTarjeta(tarjetaId, tipoGastoId, resumen) {
      const { data, error } = await cliente.rpc('guardar_resumen_tarjeta', {
        p_tarjeta_id: tarjetaId,
        p_tipo_gasto_id: tipoGastoId,
        p_resumen: resumenParaGuardar(resumen),
      })
      if (error) throw error
      return data
    },

    async lineasDelResumen(resumenId) {
      const { data, error } = await cliente
        .from('resumen_tarjeta_linea')
        .select('*')
        .eq('resumen_tarjeta_id', resumenId)
        .order('orden')
      if (error) throw error
      return data
    },

    async resumenMes(mes, personaId) {
      const { data, error } = await cliente.rpc('resumen_mes', personaId ? { p_mes: mes, p_persona: personaId } : { p_mes: mes })
      if (error) throw error
      return data
    },

    async evolucionDeLaPosicion(cuentaId, instrumentoId) {
      const { data, error } = await cliente.rpc('evolucion_de_la_posicion', { p_cuenta: cuentaId, p_instrumento: instrumentoId })
      if (error) throw error
      return data
    },

    async rindeDelFondo(instrumentoId) {
      const { data, error } = await cliente.rpc('rinde_del_fondo', { p_instrumento: instrumentoId })
      if (error) throw error
      // La base no devuelve filas si el fondo no tiene ningún valor.
      return data[0] ?? null
    },

    async inversiones({ persona, cuenta }) {
      const { data, error } = await cliente.rpc('inversiones', argumentos({ persona: persona || null, cuenta: cuenta || null }))
      if (error) throw error
      return data
    },

    async totalesDeInversiones({ persona, cuenta }) {
      const { data, error } = await cliente.rpc(
        'totales_de_inversiones',
        argumentos({ persona: persona || null, cuenta: cuenta || null }),
      )
      if (error) throw error
      return data
    },

    async operacionesVigentes(instrumentoId) {
      const { data, error } = await cliente
        .from('operacion_vigente')
        .select('*')
        .eq('instrumento_id', instrumentoId)
        .order('fecha')
        .order('orden')
      if (error) throw error
      return data as OperacionVigente[]
    },

    async esMiembro() {
      const { data, error } = await cliente.rpc('es_miembro')
      if (error) throw error
      return data
    },

    async pedirPreciosDeMercado() {
      try {
        const { data } = await cliente.auth.getSession()
        const token = data.session?.access_token
        if (!token) return null
        const respuesta = await pedir(RUTA_DE_PRECIOS, {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}` },
          signal: AbortSignal.timeout(ESPERA_DE_PRECIOS_MS),
        })
        if (!respuesta.ok) return null
        const cuerpo: unknown = await respuesta.json()
        return esPedidoDePrecios(cuerpo) ? { pedido: cuerpo.pedido, guardados: cuerpo.guardados } : null
      } catch {
        return null
      }
    },
  }
}
