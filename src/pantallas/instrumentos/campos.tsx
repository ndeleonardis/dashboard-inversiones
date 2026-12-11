// Los datos de un instrumento sin su tipo: ticker, nombre, moneda, el
// vencimiento de la ON (C9) y los datos propios de cada tipo (C10). Los usan
// la edición del instrumento y la compra de uno nuevo, así las reglas están en
// un solo lugar.
import type { ReactNode } from 'react'
import { Campo } from '../../componentes/Campo.tsx'
import type { Errores, Valores } from '../../componentes/Formulario.tsx'
import { ErrorDeLaApp, MENSAJES_DE_COLUMNA, MENSAJES_DE_RESTRICCION } from '../../datos/errores.ts'
import type { DatosDeInstrumento } from '../../datos/repositorio.ts'
import { OPCIONES_DE_MONEDA, type Moneda } from '../../dominio/moneda.ts'
import { leerNumero } from '../../dominio/numeros.ts'

// Los códigos fijos de tipo_instrumento que usan las reglas de la base.
export const ON = 'ON'
export const FCI = 'FCI'
export const CEDEAR = 'CEDEAR'

export type ValoresDeActivo = {
  ticker: string
  nombre: string
  moneda: string
  vencimiento: string
  codigo_cafci: string
  ratio: string
  subyacente: string
  emisor: string
  valor_nominal_residual: string
}

export const SIN_DATOS_PROPIOS = { codigo_cafci: '', ratio: '', subyacente: '', emisor: '', valor_nominal_residual: '' }

export const ACTIVO_VACIO: ValoresDeActivo = { ticker: '', nombre: '', moneda: '', vencimiento: '', ...SIN_DATOS_PROPIOS }

// El ratio y el valor residual admiten hasta 8 decimales, como en la base.
const REGLAS_DE_DETALLE = { decimales: 8 }
const RESIDUAL_FUERA_DE_RANGO = MENSAJES_DE_RESTRICCION.instrumento_on_valor_residual_valido?.mensaje

/** Los errores de los datos del instrumento, según su tipo. */
export function validarActivo(tipo: string | undefined, valores: Valores): Errores {
  const falta = (campo: string) => (valores[campo]?.trim() ? undefined : MENSAJES_DE_COLUMNA[campo])
  const numero = (campo: string) => {
    const texto = valores[campo]?.trim()
    if (!texto) return undefined
    const leido = leerNumero(texto, REGLAS_DE_DETALLE)
    if (!leido.ok) return leido.error
    return campo === 'valor_nominal_residual' && Number(leido.valor) > 100 ? RESIDUAL_FUERA_DE_RANGO : undefined
  }
  const sinVencimiento = tipo === ON && !valores.vencimiento
  return {
    ticker: falta('ticker'),
    nombre: falta('nombre'),
    moneda: falta('moneda'),
    vencimiento: sinVencimiento ? MENSAJES_DE_RESTRICCION.instrumento_on_con_vencimiento?.mensaje : undefined,
    // Solo cuentan los datos propios del tipo elegido. Los otros no se guardan.
    ratio: tipo === CEDEAR ? numero('ratio') : undefined,
    valor_nominal_residual: tipo === ON ? numero('valor_nominal_residual') : undefined,
  }
}

/** Lo que se guarda de un instrumento de ese tipo. */
export function datosDeActivo(tipo: string, valores: ValoresDeActivo): DatosDeInstrumento {
  const texto = (campo: keyof ValoresDeActivo) => valores[campo].trim() || null
  const numero = (campo: 'ratio' | 'valor_nominal_residual') => {
    if (!valores[campo].trim()) return null
    const leido = leerNumero(valores[campo], REGLAS_DE_DETALLE)
    if (!leido.ok) throw new ErrorDeLaApp(leido.error, campo)
    return leido.valor
  }
  return {
    tipo,
    ticker: valores.ticker.trim(),
    nombre: valores.nombre.trim(),
    moneda: valores.moneda as Moneda,
    // Si se eligió un tipo y después otro, lo que quedó escrito del primero no va.
    vencimiento: tipo === ON ? valores.vencimiento : null,
    codigo_cafci: tipo === FCI ? texto('codigo_cafci') : null,
    ratio: tipo === CEDEAR ? numero('ratio') : null,
    subyacente: tipo === CEDEAR ? texto('subyacente') : null,
    emisor: tipo === ON ? texto('emisor') : null,
    valor_nominal_residual: tipo === ON ? numero('valor_nominal_residual') : null,
    // Todavía sin campo en el formulario: la base pone el de su tipo, y al editar deja el que tenía.
    mercado: null,
  }
}

type PropsCamposDelActivo = {
  tipo: string | undefined
  /** Un aviso sobre el ticker y la moneda, que va pegado a ellos y antes de los datos opcionales. */
  aviso?: ReactNode
}

/** Los campos del instrumento, sin el del tipo. Los propios aparecen según el tipo. */
export function CamposDelActivo({ tipo, aviso }: PropsCamposDelActivo) {
  return (
    <>
      <Campo
        nombre="ticker"
        etiqueta="Ticker"
        ayuda="Con su sufijo: AAPL en pesos y AAPLD en dólares son dos instrumentos"
        transformar={(valor) => valor.toUpperCase()}
        autoComplete="off"
      />
      <Campo nombre="nombre" etiqueta="Nombre" autoComplete="off" />
      <Campo nombre="moneda" etiqueta="Moneda" opciones={OPCIONES_DE_MONEDA} sinElegir="Elegí la moneda" />
      {aviso}
      {tipo === ON && <Campo nombre="vencimiento" etiqueta="Vencimiento" type="date" />}
      {tipo === FCI && (
        <Campo
          nombre="codigo_cafci"
          etiqueta="Código CAFCI (opcional)"
          ayuda="Va a servir para traer el valor de la cuotaparte"
          autoComplete="off"
        />
      )}
      {tipo === CEDEAR && (
        <>
          <Campo
            nombre="ratio"
            etiqueta="Ratio (opcional)"
            ayuda="Cuántos CEDEAR equivalen a una acción. Por ejemplo, 20"
            inputMode="decimal"
            autoComplete="off"
          />
          <Campo
            nombre="subyacente"
            etiqueta="Subyacente (opcional)"
            ayuda="El ticker de la acción en su mercado de origen"
            transformar={(valor) => valor.toUpperCase()}
            autoComplete="off"
          />
        </>
      )}
      {tipo === ON && (
        <>
          <Campo nombre="emisor" etiqueta="Emisor (opcional)" autoComplete="off" />
          <Campo
            nombre="valor_nominal_residual"
            etiqueta="Valor residual (opcional)"
            ayuda="El porcentaje del valor nominal que queda después de las amortizaciones: 100 si todavía no amortizó"
            inputMode="decimal"
            autoComplete="off"
          />
        </>
      )}
    </>
  )
}
