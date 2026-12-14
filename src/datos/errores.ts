// Traduce los errores de la base, de la red y de la sesión a un mensaje en
// español para la pantalla (regla 1). Si el error es de un dato, dice en qué
// campo. Nunca muestra el texto de Postgres: lo que no se reconoce da el
// mensaje genérico.
import { formatearCantidad, formatearFecha } from '../dominio/formato.ts'

export type ErrorParaMostrar = { mensaje: string; campo?: string }

/** Un error que arma la propia app, con un mensaje ya listo para mostrar. */
export class ErrorDeLaApp extends Error {
  readonly campo?: string

  constructor(mensaje: string, campo?: string) {
    super(mensaje)
    this.name = 'ErrorDeLaApp'
    this.campo = campo
  }
}

export const MENSAJE_GENERICO = 'No se pudo guardar. Probá de nuevo.'
export const MENSAJE_SIN_CONEXION = 'No hay conexión. Lo que escribiste sigue acá, probá de nuevo cuando vuelva.'
export const MENSAJE_SESION_VENCIDA = 'Tu sesión venció. Volvé a entrar: lo que escribiste queda guardado.'
export const MENSAJE_NO_SE_ENCONTRO = 'No se encontró. Puede que alguien lo haya borrado'

const enCampo = (mensaje: string, campo: string): ErrorParaMostrar => ({ mensaje, campo })
const sinCampo = (mensaje: string): ErrorParaMostrar => ({ mensaje })

/** Controles (check) y datos únicos, por nombre de restricción. */
export const MENSAJES_DE_RESTRICCION: Record<string, ErrorParaMostrar> = {
  persona_nombre_no_vacio: enCampo('Poné un nombre', 'nombre'),
  persona_email_en_minusculas: enCampo('El email no es válido', 'email'),
  persona_email_unico: enCampo('Ya hay una persona con ese email', 'email'),
  tipo_cuenta_nombre_no_vacio: enCampo('Poné un nombre', 'nombre'),
  tipo_cuenta_nombre_unico: enCampo('Ya hay un tipo de cuenta con ese nombre', 'nombre'),
  cuenta_entidad_no_vacia: enCampo('Poné el banco o broker', 'entidad'),
  cuenta_nombre_no_vacio: enCampo('El nombre no puede quedar en blanco', 'nombre'),
  tipo_instrumento_codigo_valido: sinCampo('El código del tipo de instrumento no es válido'),
  tipo_instrumento_nombre_no_vacio: enCampo('Poné un nombre', 'nombre'),
  tipo_instrumento_precio_cada_positivo: sinCampo('Cada cuánto cotiza tiene que ser mayor que cero'),
  instrumento_ticker_valido: enCampo('Poné el ticker', 'ticker'),
  instrumento_nombre_no_vacio: enCampo('Poné un nombre', 'nombre'),
  instrumento_on_con_vencimiento: enCampo('Una ON necesita fecha de vencimiento', 'vencimiento'),
  instrumento_vencimiento_solo_on: enCampo('Solo las ON llevan vencimiento', 'vencimiento'),
  instrumento_ticker_moneda_unico: enCampo('Ya existe ese ticker en esa moneda', 'ticker'),
  instrumento_id_moneda_unico: sinCampo(MENSAJE_GENERICO),
  instrumento_id_tipo_unico: sinCampo(MENSAJE_GENERICO),
  // USA y Cripto van solo en dólares (C163, regla 2).
  // Sin campo: en esos mercados la moneda está fija y no se puede tocar.
  instrumento_solo_dolares: sinCampo('En ese mercado se carga en dólares'),
  mercado_codigo_valido: sinCampo('El código del mercado no es válido'),
  mercado_nombre_no_vacio: enCampo('Poné un nombre', 'nombre'),
  tipo_mercado_un_por_defecto: sinCampo('Cada tipo de instrumento tiene un solo mercado por defecto'),
  instrumento_fci_tipo_fci: enCampo('El código CAFCI es solo para un FCI', 'codigo_cafci'),
  instrumento_fci_codigo_cafci_no_vacio: enCampo('Poné el código CAFCI', 'codigo_cafci'),
  instrumento_cedear_tipo_cedear: enCampo('El ratio y el subyacente son solo para un CEDEAR', 'ratio'),
  instrumento_cedear_con_datos: enCampo('Poné el ratio o el subyacente', 'ratio'),
  instrumento_cedear_ratio_positivo: enCampo('El ratio tiene que ser mayor que cero', 'ratio'),
  instrumento_cedear_ratio_decimales: enCampo('Usá hasta 8 decimales', 'ratio'),
  instrumento_cedear_subyacente_no_vacio: enCampo('Poné el subyacente', 'subyacente'),
  instrumento_on_tipo_on: enCampo('El emisor y el valor residual son solo para una ON', 'emisor'),
  instrumento_on_con_datos: enCampo('Poné el emisor o el valor residual', 'emisor'),
  instrumento_on_emisor_no_vacio: enCampo('Poné el emisor', 'emisor'),
  instrumento_on_valor_residual_valido: enCampo(
    'El valor residual tiene que ser mayor que 0 y no pasar de 100',
    'valor_nominal_residual',
  ),
  instrumento_on_valor_residual_decimales: enCampo('Usá hasta 8 decimales', 'valor_nominal_residual'),
  tipo_operacion_codigo_valido: sinCampo('El código del tipo de operación no es válido'),
  tipo_operacion_nombre_no_vacio: enCampo('Poné un nombre', 'nombre'),
  operacion_cantidad_positiva: enCampo('La cantidad tiene que ser mayor que cero', 'cantidad'),
  operacion_precio_positivo: enCampo('El precio tiene que ser mayor que cero', 'precio_unitario'),
  operacion_comision_no_negativa: enCampo('La comisión no puede ser negativa', 'comision'),
  operacion_cantidad_decimales: enCampo('Usá hasta 8 decimales', 'cantidad'),
  operacion_precio_decimales: enCampo('Usá hasta 8 decimales', 'precio_unitario'),
  operacion_comision_decimales: enCampo('Usá hasta 2 decimales', 'comision'),
  tipo_gasto_nombre_no_vacio: enCampo('Poné un nombre', 'nombre'),
  tipo_gasto_nombre_unico: enCampo('Ya hay una categoría con ese nombre', 'nombre'),
  tipo_ingreso_nombre_no_vacio: enCampo('Poné un nombre', 'nombre'),
  tipo_ingreso_nombre_unico: enCampo('Ya hay una categoría con ese nombre', 'nombre'),
  gasto_monto_positivo: enCampo('El monto tiene que ser mayor que cero', 'monto'),
  gasto_monto_decimales: enCampo('Usá hasta 2 decimales', 'monto'),
  ingreso_monto_positivo: enCampo('El monto tiene que ser mayor que cero', 'monto'),
  ingreso_monto_decimales: enCampo('Usá hasta 2 decimales', 'monto'),
  // Los precios los escribe el proceso externo, no la app. Igual tienen su
  // mensaje, por si alguna vez llegan a la pantalla.
  precio_instrumento_fecha_unico: sinCampo('Ya hay un precio para ese instrumento en esa fecha'),
  precio_valor_positivo: sinCampo('El precio tiene que ser mayor que cero'),
  precio_valor_decimales: sinCampo('El precio tiene hasta 8 decimales'),
  precio_cada_positivo: sinCampo('Cada cuántas unidades cotiza tiene que ser mayor que cero'),
  precio_fuente_no_vacia: sinCampo('El precio necesita su fuente'),
  pedido_de_precios_una_fila: sinCampo('El pedido de precios tiene una sola fila'),
  pesaje_integrante_nombre_no_vacio: enCampo('Poné un nombre', 'nombre'),
  pesaje_integrante_nombre_unico: enCampo('Ya hay alguien con ese nombre en la lista', 'nombre'),
  pesaje_integrante_objetivo_valido: enCampo('Elegí bajar, subir o sin objetivo', 'objetivo'),
  pesaje_peso_valido: enCampo('El peso tiene que ser mayor que 0 y no pasar de 300 kg', 'peso'),
  pesaje_peso_decimales: enCampo('Usá hasta 2 decimales', 'peso'),
  pesaje_integrante_fecha_unico: enCampo('Ya tiene un pesaje ese día', 'fecha'),
  tarjeta_nombre_no_vacio: enCampo('Poné un nombre', 'nombre'),
  tarjeta_nombre_unico: enCampo('Esta persona ya tiene una tarjeta con ese nombre', 'nombre'),
  // El resumen lo arma la app al leer el PDF, no la persona: si algo de esto
  // falla, el PDF no se pudo leer bien.
  resumen_tarjeta_formato_no_vacio: sinCampo('No puedo leer este resumen'),
  resumen_tarjeta_vencimiento_despues_del_cierre: sinCampo(
    'No puedo leer este resumen: el vencimiento da antes que el cierre',
  ),
  resumen_tarjeta_cierre_unico: sinCampo('Este resumen ya está cargado'),
  resumen_tarjeta_total_decimales: sinCampo('No puedo leer este resumen: un total tiene más de 2 decimales'),
  resumen_tarjeta_total_moneda_unica: sinCampo('No puedo leer este resumen: trae dos totales en la misma moneda'),
  resumen_tarjeta_linea_seccion_valida: sinCampo('No puedo leer este resumen'),
  resumen_tarjeta_linea_descripcion_no_vacia: sinCampo('No puedo leer este resumen: una línea no tiene descripción'),
  resumen_tarjeta_linea_cuota_valida: sinCampo('No puedo leer este resumen: una cuota no tiene sentido'),
  resumen_tarjeta_linea_decimales: sinCampo('No puedo leer este resumen: un monto tiene más de 2 decimales'),
  resumen_tarjeta_linea_orden_unico: sinCampo('No puedo leer este resumen'),
  gasto_resumen_tarjeta_moneda_unica: sinCampo('Este resumen ya tiene su gasto en esa moneda'),
}

type MensajesDeClaveForanea = {
  /** Cuando se borra o se cambia algo que otra fila usa (C7). */
  enUso: string
  /** Cuando se guarda algo que apunta a una fila que no existe. */
  alGuardar: ErrorParaMostrar
}

/** Claves foráneas, por nombre de restricción. */
export const CLAVES_FORANEAS: Record<string, MensajesDeClaveForanea> = {
  cuenta_persona_fk: {
    enUso: 'No se puede borrar: esta persona tiene cuentas',
    alGuardar: enCampo('La persona elegida ya no existe. Puede que alguien la haya borrado', 'persona_id'),
  },
  cuenta_tipo_cuenta_fk: {
    enUso: 'No se puede borrar: hay cuentas de este tipo',
    alGuardar: enCampo('El tipo de cuenta elegido no existe', 'tipo_cuenta_id'),
  },
  instrumento_tipo_fk: {
    enUso: 'No se puede borrar: hay instrumentos de este tipo',
    alGuardar: enCampo('El tipo de instrumento elegido no existe', 'tipo'),
  },
  instrumento_tipo_mercado_fk: {
    enUso: 'No se puede borrar: hay instrumentos de ese tipo en ese mercado',
    alGuardar: enCampo('Ese mercado no corresponde a este tipo de instrumento', 'mercado'),
  },
  tipo_mercado_tipo_fk: {
    enUso: 'No se puede borrar: el tipo tiene mercados',
    alGuardar: sinCampo('El tipo de instrumento elegido no existe'),
  },
  tipo_mercado_mercado_fk: {
    enUso: 'No se puede borrar: hay tipos de instrumento en este mercado',
    alGuardar: sinCampo('El mercado elegido no existe'),
  },
  instrumento_fci_instrumento_fk: {
    enUso: 'No se puede cambiar el tipo: el instrumento tiene datos de FCI cargados',
    alGuardar: enCampo('El código CAFCI es solo para un FCI', 'codigo_cafci'),
  },
  instrumento_cedear_instrumento_fk: {
    enUso: 'No se puede cambiar el tipo: el instrumento tiene datos de CEDEAR cargados',
    alGuardar: enCampo('El ratio y el subyacente son solo para un CEDEAR', 'ratio'),
  },
  instrumento_on_instrumento_fk: {
    enUso: 'No se puede cambiar el tipo: el instrumento tiene datos de ON cargados',
    alGuardar: enCampo('El emisor y el valor residual son solo para una ON', 'emisor'),
  },
  operacion_cuenta_fk: {
    enUso: 'No se puede borrar: esta cuenta tiene operaciones cargadas',
    alGuardar: enCampo('La cuenta elegida ya no existe. Puede que alguien la haya borrado', 'cuenta_id'),
  },
  operacion_instrumento_fk: {
    enUso: 'No se puede borrar: este instrumento tiene operaciones cargadas',
    alGuardar: enCampo('El instrumento elegido ya no existe. Puede que alguien lo haya borrado', 'instrumento_id'),
  },
  operacion_moneda_instrumento_fk: {
    enUso: 'No se puede cambiar la moneda: el instrumento tiene operaciones cargadas',
    alGuardar: enCampo('La moneda tiene que ser la del instrumento', 'moneda'),
  },
  operacion_tipo_fk: {
    enUso: 'No se puede borrar: hay operaciones de este tipo',
    alGuardar: enCampo('El tipo de operación elegido no existe', 'tipo'),
  },
  gasto_tipo_gasto_fk: {
    enUso: 'No se puede borrar: hay gastos en esta categoría',
    alGuardar: enCampo('La categoría elegida ya no existe', 'tipo_gasto_id'),
  },
  gasto_persona_fk: {
    enUso: 'No se puede borrar: esta persona tiene gastos asignados',
    alGuardar: enCampo('La persona elegida ya no existe. Puede que alguien la haya borrado', 'persona_id'),
  },
  ingreso_tipo_ingreso_fk: {
    enUso: 'No se puede borrar: hay ingresos en esta categoría',
    alGuardar: enCampo('La categoría elegida ya no existe', 'tipo_ingreso_id'),
  },
  ingreso_persona_fk: {
    enUso: 'No se puede borrar: esta persona tiene ingresos',
    alGuardar: enCampo('La persona elegida ya no existe. Puede que alguien la haya borrado', 'persona_id'),
  },
  ingreso_cuenta_fk: {
    enUso: 'No se puede borrar: esta cuenta tiene ingresos cargados',
    alGuardar: enCampo('La cuenta elegida ya no existe. Puede que alguien la haya borrado', 'cuenta_id'),
  },
  precio_moneda_instrumento_fk: {
    // No debería pasar: al borrar un instrumento o cambiarle la moneda, sus
    // precios se borran antes (T3). Si pasara, no hay nada que explicarle a
    // la persona.
    enUso: MENSAJE_GENERICO,
    alGuardar: sinCampo('El precio tiene que estar en la moneda del instrumento'),
  },
  tarjeta_persona_fk: {
    enUso: 'No se puede borrar: esta persona tiene tarjetas',
    alGuardar: enCampo('La persona elegida ya no existe. Puede que alguien la haya borrado', 'persona_id'),
  },
  resumen_tarjeta_tarjeta_fk: {
    enUso: 'No se puede borrar: esta tarjeta tiene resúmenes cargados',
    alGuardar: enCampo('La tarjeta elegida ya no existe. Puede que alguien la haya borrado', 'tarjeta_id'),
  },
  // Las líneas, los totales y los gastos se van con su resumen: no hay nada
  // que borrar antes.
  resumen_tarjeta_total_resumen_fk: {
    enUso: MENSAJE_GENERICO,
    alGuardar: sinCampo(MENSAJE_NO_SE_ENCONTRO),
  },
  resumen_tarjeta_linea_resumen_fk: {
    enUso: MENSAJE_GENERICO,
    alGuardar: sinCampo(MENSAJE_NO_SE_ENCONTRO),
  },
  gasto_resumen_tarjeta_fk: {
    enUso: MENSAJE_GENERICO,
    alGuardar: sinCampo(MENSAJE_NO_SE_ENCONTRO),
  },
  pesaje_pesaje_integrante_fk: {
    enUso: 'No se puede borrar: tiene pesajes cargados. Desactivalo para que no aparezca en la carga',
    alGuardar: enCampo('Ya no está en la lista. Puede que alguien lo haya borrado', 'pesaje_integrante_id'),
  },
}

/** Datos obligatorios que faltan, por nombre de columna. */
export const MENSAJES_DE_COLUMNA: Record<string, string> = {
  nombre: 'Poné un nombre',
  codigo: 'Poné un código',
  persona_id: 'Elegí una persona',
  tipo_cuenta_id: 'Elegí el tipo de cuenta',
  entidad: 'Poné el banco o broker',
  tipo: 'Elegí el tipo',
  ticker: 'Poné el ticker',
  mercado: 'Elegí el mercado',
  moneda: 'Elegí la moneda',
  cuenta_id: 'Elegí la cuenta',
  instrumento_id: 'Elegí el instrumento',
  fecha: 'Poné la fecha',
  cantidad: 'Poné la cantidad',
  precio_unitario: 'Poné el precio',
  monto: 'Poné el monto',
  tipo_gasto_id: 'Elegí la categoría',
  tipo_ingreso_id: 'Elegí la categoría',
  codigo_cafci: 'Poné el código CAFCI',
  valor: 'Poné el valor',
  cada: 'Poné cada cuántas unidades cotiza',
  fuente: 'Poné la fuente',
  pesaje_integrante_id: 'Elegí a quién se pesó',
  peso: 'Poné el peso',
  tarjeta_id: 'Elegí la tarjeta',
  // Lo que sigue lo completa la app al leer el resumen.
  formato: 'No puedo leer este resumen',
  fecha_cierre: 'No encuentro la fecha de cierre del resumen',
  fecha_vencimiento: 'No encuentro el vencimiento del resumen',
  total: 'No encuentro el total a pagar del resumen',
  resumen_tarjeta_id: 'No se encontró el resumen',
  orden: 'No puedo leer este resumen',
  seccion: 'No puedo leer este resumen',
  descripcion: 'No puedo leer este resumen: una línea no tiene descripción',
}

type ErrorDeLaBase = { code?: string; message?: string; details?: string | null }

const RESTRICCION = /constraint "([^"]+)"/
const COLUMNA = /column "([^"]+)"/

function ventaSinRespaldo(details: string | null | undefined): ErrorParaMostrar {
  try {
    const { fecha, cantidad, disponible, ticker } = JSON.parse(details ?? '')
    return enCampo(
      `La cuenta solo tiene ${formatearCantidad(disponible)} ${ticker} al ${formatearFecha(fecha)} y la venta es de ${formatearCantidad(cantidad)}`,
      'cantidad',
    )
  } catch {
    return enCampo('La cuenta no tiene esa cantidad para vender', 'cantidad')
  }
}

function esFallaDeRed(mensaje: string): boolean {
  return /Failed to fetch|NetworkError|Load failed|Network request failed/i.test(mensaje)
}

/**
 * El id del resumen de tarjeta que ya estaba cargado, si el error es ese
 * (LH009), para enlazarlo (C179). Cualquier otro error da null.
 */
export function idDelResumenYaCargado(error: unknown): string | null {
  if (typeof error !== 'object' || error === null) return null
  const { code, details } = error as ErrorDeLaBase
  return code === 'LH009' && details ? details : null
}

export function traducirError(error: unknown): ErrorParaMostrar {
  if (error instanceof ErrorDeLaApp) {
    return error.campo ? enCampo(error.message, error.campo) : sinCampo(error.message)
  }
  if (typeof error !== 'object' || error === null) return sinCampo(MENSAJE_GENERICO)

  const { code = '', message = '', details } = error as ErrorDeLaBase
  if (esFallaDeRed(message)) return sinCampo(MENSAJE_SIN_CONEXION)
  if (code === 'PGRST301' || code === 'PGRST303') return sinCampo(MENSAJE_SESION_VENCIDA)

  const restriccion = RESTRICCION.exec(message)?.[1]
  switch (code) {
    case 'LH001':
      return ventaSinRespaldo(details)
    case 'LH005':
      return enCampo(message, 'tipo')
    case '23503':
    case '23001': {
      const mensajes = restriccion ? CLAVES_FORANEAS[restriccion] : undefined
      if (!mensajes) break
      return message.startsWith('insert or update') ? mensajes.alGuardar : sinCampo(mensajes.enUso)
    }
    case '23505':
    case '23514': {
      const mensaje = restriccion ? MENSAJES_DE_RESTRICCION[restriccion] : undefined
      if (mensaje) return mensaje
      break
    }
    case '23502': {
      const columna = COLUMNA.exec(message)?.[1]
      if (columna) return enCampo(MENSAJES_DE_COLUMNA[columna] ?? 'Falta completar este dato', columna)
      break
    }
    case '42501':
      return sinCampo('No tenés permiso para hacer esto')
    case '22P02':
      return sinCampo('Algún dato no tiene el formato correcto')
  }

  // Los demás errores propios de la base (LH…) ya vienen en español.
  if (code.startsWith('LH') && message) return sinCampo(message)
  return sinCampo(MENSAJE_GENERICO)
}
