// Compras y ventas: lista con filtros (C15), alta, edición y baja. Toda
// operación sale de una cuenta (regla 4) y va en la moneda de su instrumento
// (decisión 1 del plan): la moneda no se elige, se ve apenas se elige el
// instrumento, junto con el total. Si una venta deja la cuenta en negativo, la
// base la rechaza y la pantalla dice cuánto había (C14).
import { useId } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router'
import { Autoria } from '../../componentes/Autoria.tsx'
import { Borrar } from '../../componentes/Borrar.tsx'
import { Campo, type Opcion } from '../../componentes/Campo.tsx'
import { Carga } from '../../componentes/Carga.tsx'
import { Encabezado } from '../../componentes/Encabezado.tsx'
import { Formulario, useFormulario, type Errores, type Valores } from '../../componentes/Formulario.tsx'
import { Monto } from '../../componentes/Monto.tsx'
import { useCambios, useFila, useListas } from '../../datos/consultas.ts'
import {
  CLAVES_FORANEAS,
  ErrorDeLaApp,
  MENSAJE_GENERICO,
  MENSAJE_NO_SE_ENCONTRO,
  MENSAJES_DE_COLUMNA,
  MENSAJES_DE_RESTRICCION,
  traducirError,
} from '../../datos/errores.ts'
import type { Fila } from '../../datos/repositorio.ts'
import { hoy } from '../../dominio/fechas.ts'
import { formatearCantidad, formatearFecha } from '../../dominio/formato.ts'
import { MONEDAS, NOMBRE_DE_MONEDA, type Moneda } from '../../dominio/moneda.ts'
import { compararTextos, nombreDeCuentaConDueno, porNombre } from '../../dominio/nombres.ts'
import { leerNumero, type NumeroLeido, type ReglasDeNumero } from '../../dominio/numeros.ts'
import { RUTAS, rutaDeOperacion } from '../../rutas.ts'
import { ACTIVO_VACIO, CamposDelActivo, datosDeActivo, validarActivo } from '../instrumentos/campos.tsx'
import { confirmarFecha } from '../movimientos.tsx'

// Los códigos fijos de tipo_operacion. La posición de la base los usa.
const COMPRA = 'COMPRA'
const VENTA = 'VENTA'

const volverALaLista = { a: RUTAS.operaciones, texto: 'Operaciones' }

const CATALOGOS = {
  cuentas: 'cuenta',
  personas: 'persona',
  instrumentos: 'instrumento',
  tiposDeInstrumento: 'tipo_instrumento',
  tiposDeOperacion: 'tipo_operacion',
} as const

type Catalogos = {
  cuentas: Fila<'cuenta'>[]
  personas: Fila<'persona'>[]
  instrumentos: Fila<'instrumento'>[]
  tiposDeInstrumento: Fila<'tipo_instrumento'>[]
  tiposDeOperacion: Fila<'tipo_operacion'>[]
}

type ValoresDeOperacion = {
  tipo: string
  cuenta_id: string
  // El activo se elige en dos pasos: su tipo, y uno de ese tipo.
  tipo_activo: string
  instrumento_id: string
  fecha: string
  cantidad: string
  precio_unitario: string
  comision: string
}

type CampoNumerico = 'cantidad' | 'precio_unitario' | 'comision'

// Lo que admite la base: cantidad y precio con hasta 8 decimales, comisión con 2.
const REGLAS: Record<CampoNumerico, ReglasDeNumero> = {
  cantidad: { decimales: 8 },
  precio_unitario: { decimales: 8 },
  comision: { decimales: 2, admiteCero: true },
}

// En el campo del activo, la opción de cargar uno que todavía no existe.
const NUEVO = 'nuevo'

/**
 * Si la operación es sobre un activo que se carga ahí mismo: se eligió
 * "Nuevo", o el tipo todavía no tiene ninguno y no hay nada elegido (C78).
 * Nunca en una venta: no se puede vender lo que la cuenta no tiene (C86). Si
 * hay un activo elegido que dejó de existir, no pasa a ser uno nuevo: se avisa.
 */
function esActivoNuevo(valores: Valores, instrumentos: Fila<'instrumento'>[]): boolean {
  if (!valores.tipo_activo || valores.tipo === VENTA) return false
  if (valores.instrumento_id === NUEVO) return true
  return !valores.instrumento_id && !hayActivosDelTipo(valores, instrumentos)
}

const hayActivosDelTipo = (valores: Valores, instrumentos: Fila<'instrumento'>[]) =>
  instrumentos.some((i) => i.tipo === valores.tipo_activo)

/** Hay un activo elegido (no "Nuevo"), exista todavía o no. */
const hayUnoElegido = (valores: Valores) => Boolean(valores.instrumento_id) && valores.instrumento_id !== NUEVO

/** El activo elegido, solo si es del tipo elegido. */
const elegidoDelTipo = (valores: Valores, instrumentos: Fila<'instrumento'>[]) =>
  instrumentos.find((i) => i.id === valores.instrumento_id && i.tipo === valores.tipo_activo)

const SIN_ACTIVOS_DE_ESE_TIPO = 'Elegí un tipo que tenga activos cargados'

/** El activo ya cargado con el ticker y la moneda que se están escribiendo para uno nuevo (C84). */
function activoRepetido(valores: Valores, instrumentos: Fila<'instrumento'>[]): Fila<'instrumento'> | undefined {
  const ticker = valores.ticker?.trim().toUpperCase()
  return instrumentos.find((i) => i.ticker === ticker && i.moneda === valores.moneda)
}

const ELEGI_EL_TIPO_DE_ACTIVO = 'Elegí el tipo de activo'
const ELEGI_EL_ACTIVO = 'Elegí el activo'

/** Lee un número del formulario. La comisión vacía es cero. */
function leer(valores: Valores, campo: CampoNumerico): NumeroLeido {
  const texto = valores[campo] ?? ''
  if (campo === 'comision' && !texto.trim()) return { ok: true, valor: '0' }
  return leerNumero(texto, REGLAS[campo])
}

/** Con un activo nuevo se validan también sus datos. Al editar no hay activo nuevo. */
const validarCon =
  (instrumentos: Fila<'instrumento'>[], admiteNuevo: boolean) =>
  (valores: Valores): Errores => {
    if (!admiteNuevo || !esActivoNuevo(valores, instrumentos)) {
      const base = validar(valores)
      if (!valores.tipo_activo) return base
      // Un tipo sin activos, en una venta o al editar: no hay de dónde elegir (C86, C87).
      if (!hayUnoElegido(valores) && !hayActivosDelTipo(valores, instrumentos)) {
        return { ...base, instrumento_id: undefined, tipo_activo: SIN_ACTIVOS_DE_ESE_TIPO }
      }
      // Uno que no es del tipo elegido (un borrador viejo) o que ya no existe.
      if (hayUnoElegido(valores) && !elegidoDelTipo(valores, instrumentos)) {
        return { ...base, instrumento_id: ELEGI_EL_ACTIVO }
      }
      return base
    }
    const delActivo = validarActivo(valores.tipo_activo, valores)
    // La base también lo rechaza. Acá se avisa antes y con el activo a mano para elegirlo.
    const repetido = activoRepetido(valores, instrumentos) && MENSAJES_DE_RESTRICCION.instrumento_ticker_moneda_unico?.mensaje
    return { ...validar(valores), instrumento_id: undefined, ...delActivo, ticker: delActivo.ticker ?? repetido }
  }

function validar(valores: Valores): Errores {
  const falta = (campo: string) => (valores[campo]?.trim() ? undefined : MENSAJES_DE_COLUMNA[campo])
  const numero = (campo: CampoNumerico) => {
    const leido = leer(valores, campo)
    if (leido.ok) return undefined
    return valores[campo]?.trim() ? leido.error : MENSAJES_DE_COLUMNA[campo]
  }
  return {
    tipo: falta('tipo'),
    cuenta_id: falta('cuenta_id'),
    tipo_activo: valores.tipo_activo ? undefined : ELEGI_EL_TIPO_DE_ACTIVO,
    // Sin tipo todavía no hay de dónde elegirlo: alcanza con pedir el tipo.
    instrumento_id: !valores.tipo_activo || valores.instrumento_id ? undefined : ELEGI_EL_ACTIVO,
    fecha: falta('fecha'),
    cantidad: numero('cantidad'),
    precio_unitario: numero('precio_unitario'),
    comision: numero('comision'),
  }
}

/** La operación sin su instrumento: lo que se guarda igual con un activo cargado o con uno nuevo. */
function operacionDe(valores: ValoresDeOperacion) {
  const numero = (campo: CampoNumerico) => {
    const leido = leer(valores, campo)
    if (!leido.ok) throw new ErrorDeLaApp(leido.error, campo)
    return leido.valor
  }
  return {
    tipo: valores.tipo,
    cuenta_id: valores.cuenta_id,
    fecha: valores.fecha,
    cantidad: numero('cantidad'),
    precio_unitario: numero('precio_unitario'),
    comision: numero('comision'),
  }
}

function datosDe(valores: ValoresDeOperacion, instrumentos: Fila<'instrumento'>[]) {
  // Solo el que se ve elegido en la pantalla: el de ese tipo.
  const instrumento = elegidoDelTipo(valores, instrumentos)
  if (!instrumento) {
    const mensaje = CLAVES_FORANEAS.operacion_instrumento_fk?.alGuardar.mensaje ?? MENSAJE_GENERICO
    throw new ErrorDeLaApp(mensaje, 'instrumento_id')
  }
  return {
    ...operacionDe(valores),
    instrumento_id: instrumento.id,
    // La de su instrumento. La base no acepta otra.
    moneda: instrumento.moneda,
  }
}

const CAMPOS_DEL_ACTIVO = new Set(Object.keys(ACTIVO_VACIO))
const TIPO_DE_OPERACION_INEXISTENTE = CLAVES_FORANEAS.operacion_tipo_fk?.alGuardar.mensaje

/**
 * Lleva el error de la base a un campo que se ve. El formulario llama "tipo" a
 * compra o venta: un error sobre el tipo del activo nuevo va a "Tipo de
 * activo". Y con un activo ya cargado los campos del activo no están, así que
 * un error de esos (la moneda, por ejemplo) se muestra arriba del botón.
 */
function enUnCampoQueSeVe(error: unknown, nuevo: boolean): unknown {
  const { mensaje, campo } = traducirError(error)
  if (!campo) return error
  if (nuevo && campo === 'tipo' && mensaje !== TIPO_DE_OPERACION_INEXISTENTE) return new ErrorDeLaApp(mensaje, 'tipo_activo')
  if (!nuevo && CAMPOS_DEL_ACTIVO.has(campo)) return new ErrorDeLaApp(mensaje)
  return error
}

/** Lo que se paga en una compra o se cobra en una venta, antes de guardar. */
function Total({ moneda, falta, precioCada }: { moneda?: Moneda; falta: string; precioCada: number }) {
  const { valores } = useFormulario()
  const cantidad = leer(valores, 'cantidad')
  const precio = leer(valores, 'precio_unitario')
  const comision = leer(valores, 'comision')

  if (!moneda || !cantidad.ok || !precio.ok || !comision.ok) {
    return <p className="total-operacion campo-ayuda">{`El total aparece cuando ${falta} y ponés cantidad y precio.`}</p>
  }
  // Solo para mostrar: el costo que vale es el que calcula la base.
  const monto = (Number(cantidad.valor) * Number(precio.valor)) / precioCada
  const esVenta = valores.tipo === VENTA
  const total = esVenta ? monto - Number(comision.valor) : monto + Number(comision.valor)
  const cuenta = precioCada === 1 ? 'Cantidad por precio' : `Cantidad por precio, dividido ${formatearCantidad(precioCada)}`
  return (
    <div className="total-operacion">
      <p className="total-operacion-cifra">
        <span>Total</span>
        <Monto valor={total} moneda={moneda} />
      </p>
      <p className="campo-ayuda">{`${cuenta}, ${esVenta ? 'menos' : 'más'} la comisión`}</p>
    </div>
  )
}

type PropsCampos = Catalogos & {
  /** En el alta se puede cargar un activo que todavía no existe. Al editar, no. */
  admiteNuevo?: boolean
}

function CamposDeOperacion({
  cuentas,
  personas,
  instrumentos,
  tiposDeInstrumento,
  tiposDeOperacion,
  admiteNuevo = false,
}: PropsCampos) {
  const { valores, cambiar } = useFormulario()
  const tipoDeActivo = valores.tipo_activo
  const deEsteTipo = instrumentos.filter((i) => i.tipo === tipoDeActivo)
  const instrumento = deEsteTipo.find((i) => i.id === valores.instrumento_id)
  const nuevo = admiteNuevo && esActivoNuevo(valores, instrumentos)
  // La de un activo nuevo es la que se está eligiendo para él (C80).
  const monedaNueva = MONEDAS.find((moneda) => moneda === valores.moneda)
  const moneda = nuevo ? monedaNueva : instrumento?.moneda
  const repetido = nuevo ? activoRepetido(valores, instrumentos) : undefined
  const nombreDelTipo = (codigo: string) => tiposDeInstrumento.find((t) => t.codigo === codigo)?.nombre ?? codigo
  // Una ON cotiza cada 100 de valor nominal. El resto, por unidad.
  const precioCada = tiposDeInstrumento.find((t) => t.codigo === tipoDeActivo)?.precio_cada ?? 1
  const enNominales = precioCada !== 1

  const opcionesDeCuenta = cuentas
    .map((cuenta) => ({ valor: cuenta.id, texto: nombreDeCuentaConDueno(cuenta, personas) }))
    .sort((a, b) => compararTextos(a.texto, b.texto))
  const opcionesDeInstrumento = deEsteTipo
    .sort((a, b) => compararTextos(a.ticker, b.ticker))
    .map((i) => ({ valor: i.id, texto: `${i.ticker} · ${i.nombre} · ${NOMBRE_DE_MONEDA[i.moneda]}` }))
  const esVenta = valores.tipo === VENTA
  if (admiteNuevo && !esVenta) opcionesDeInstrumento.push({ valor: NUEVO, texto: 'Nuevo' })
  const sinActivos = Boolean(tipoDeActivo) && deEsteTipo.length === 0 && !nuevo
  // El nombre del tipo es un dato: la frase no puede suponer su género.
  const ningunoCargado = `No hay activos de tipo ${nombreDelTipo(tipoDeActivo ?? '')} cargados`
  // Lo escrito para un activo nuevo no sigue si cambia el tipo o se elige uno ya cargado (C79).
  const soltarElActivo = () => {
    cambiar('instrumento_id', '')
    if (admiteNuevo) for (const [campo, vacio] of Object.entries(ACTIVO_VACIO)) cambiar(campo, vacio)
  }

  return (
    <>
      <Campo
        nombre="tipo"
        etiqueta="Tipo"
        opciones={porNombre(tiposDeOperacion).map((tipo) => ({ valor: tipo.codigo, texto: tipo.nombre }))}
        sinElegir="Elegí el tipo"
        // Un activo nuevo no se puede vender (C86).
        alCambiar={(tipo) => {
          if (tipo === VENTA && valores.instrumento_id === NUEVO) cambiar('instrumento_id', '')
        }}
      />
      <Campo nombre="cuenta_id" etiqueta="Cuenta" opciones={opcionesDeCuenta} sinElegir="Elegí la cuenta" />
      <Campo
        nombre="tipo_activo"
        etiqueta="Tipo de activo"
        opciones={porNombre(tiposDeInstrumento).map((tipo) => ({ valor: tipo.codigo, texto: tipo.nombre }))}
        sinElegir={ELEGI_EL_TIPO_DE_ACTIVO}
        ayuda={sinActivos ? (esVenta ? `${ningunoCargado} para vender` : ningunoCargado) : undefined}
        // El activo elegido era del tipo anterior (C79).
        alCambiar={soltarElActivo}
      />
      {/* Con uno elegido que dejó de existir, el campo sigue para mostrar por qué. */}
      {tipoDeActivo && (deEsteTipo.length > 0 || hayUnoElegido(valores)) && (
        <Campo
          nombre="instrumento_id"
          etiqueta="Activo"
          opciones={opcionesDeInstrumento}
          sinElegir={ELEGI_EL_ACTIVO}
          ayuda={
            instrumento
              ? `Se opera en ${NOMBRE_DE_MONEDA[instrumento.moneda].toLowerCase()}`
              : nuevo
                ? 'Poné sus datos acá abajo. Se guarda junto con la operación'
                : 'La moneda sale del activo'
          }
        />
      )}
      {nuevo && (
        <>
          {deEsteTipo.length === 0 && (
            <p className="campo-ayuda">
              Todavía no hay ninguno de este tipo cargado. Poné sus datos y se guarda con la operación.
            </p>
          )}
          <CamposDelActivo
            tipo={tipoDeActivo}
            aviso={
              repetido && (
                <div role="status" className="formulario-aviso">
                  <p>
                    {`${repetido.ticker} en ${NOMBRE_DE_MONEDA[repetido.moneda].toLowerCase()} ya está cargado: ${repetido.nombre} (${nombreDelTipo(repetido.tipo)}).`}
                  </p>
                  <button
                    type="button"
                    className="boton boton-secundario"
                    onClick={() => {
                      soltarElActivo()
                      cambiar('tipo_activo', repetido.tipo)
                      cambiar('instrumento_id', repetido.id)
                    }}
                  >
                    Elegir el que ya está
                  </button>
                </div>
              )
            }
          />
        </>
      )}
      <Campo nombre="fecha" etiqueta="Fecha" type="date" />
      <Campo
        nombre="cantidad"
        etiqueta="Cantidad"
        inputMode="decimal"
        autoComplete="off"
        ayuda={enNominales ? 'En valor nominal' : undefined}
      />
      <Campo
        nombre="precio_unitario"
        etiqueta="Precio unitario"
        inputMode="decimal"
        autoComplete="off"
        ayuda={enNominales ? `Cada ${formatearCantidad(precioCada)} de valor nominal` : undefined}
      />
      <Campo nombre="comision" etiqueta="Comisión (opcional)" inputMode="decimal" autoComplete="off" />
      <Total moneda={moneda} falta={nuevo ? 'elegís la moneda' : 'elegís el activo'} precioCada={precioCada} />
    </>
  )
}

type CampoDeFiltro = 'persona' | 'cuenta' | 'instrumento'

/** Los filtros de la lista (C15). Van en la dirección, así volver de una operación no los pierde. */
function useFiltros() {
  const [busqueda, setBusqueda] = useSearchParams()
  const filtro = {
    persona: busqueda.get('persona') ?? '',
    cuenta: busqueda.get('cuenta') ?? '',
    instrumento: busqueda.get('instrumento') ?? '',
  }
  const cambiar = (cambios: Partial<Record<CampoDeFiltro, string>>) =>
    setBusqueda(
      Object.fromEntries(Object.entries({ ...filtro, ...cambios }).filter(([, valor]) => valor)),
      { replace: true },
    )
  return { filtro, cambiar, conFiltros: Object.values(filtro).some(Boolean) }
}

type PropsFiltro = { etiqueta: string; valor: string; todas: string; opciones: Opcion[]; alCambiar: (valor: string) => void }

function Filtro({ etiqueta, valor, todas, opciones, alCambiar }: PropsFiltro) {
  const id = useId()
  return (
    <div className="campo">
      <label htmlFor={id}>{etiqueta}</label>
      <select id={id} value={valor} onChange={(evento) => alCambiar(evento.target.value)}>
        <option value="">{todas}</option>
        {opciones.map((opcion) => (
          <option key={opcion.valor} value={opcion.valor}>
            {opcion.texto}
          </option>
        ))}
      </select>
    </div>
  )
}

export function ListaDeOperaciones() {
  const cargado = useListas({
    operaciones: 'operacion',
    cuentas: 'cuenta',
    personas: 'persona',
    instrumentos: 'instrumento',
    tipos: 'tipo_operacion',
  })
  const { filtro, cambiar, conFiltros } = useFiltros()

  return (
    <>
      <Encabezado titulo="Operaciones" accion={{ a: RUTAS.operacionNueva, texto: 'Nueva operación' }} />
      <Carga cargado={cargado}>
        {({ operaciones, cuentas, personas, instrumentos, tipos }) => {
          if (operaciones.length === 0) return <p className="vacio">Todavía no hay operaciones cargadas.</p>
          const tipo = (o: Fila<'operacion'>) => tipos.find((t) => t.codigo === o.tipo)?.nombre ?? o.tipo
          const ticker = (o: Fila<'operacion'>) => instrumentos.find((i) => i.id === o.instrumento_id)?.ticker ?? ''
          const cuentaDe = (o: Fila<'operacion'>) => cuentas.find((c) => c.id === o.cuenta_id)
          const cuenta = (o: Fila<'operacion'>) => {
            const encontrada = cuentaDe(o)
            return encontrada ? nombreDeCuentaConDueno(encontrada, personas) : ''
          }
          // Con una persona elegida, solo se ofrecen sus cuentas.
          const cuentasParaElegir = filtro.persona ? cuentas.filter((c) => c.persona_id === filtro.persona) : cuentas
          const visibles = operaciones.filter(
            (o) =>
              (!filtro.persona || cuentaDe(o)?.persona_id === filtro.persona) &&
              (!filtro.cuenta || o.cuenta_id === filtro.cuenta) &&
              (!filtro.instrumento || o.instrumento_id === filtro.instrumento),
          )
          // La más nueva primero. En un mismo día, la última cargada.
          const ordenadas = visibles.sort((a, b) => b.fecha.localeCompare(a.fecha) || b.orden - a.orden)
          return (
            <>
              <div className="filtros" role="group" aria-label="Filtros">
                <Filtro
                  etiqueta="Persona"
                  valor={filtro.persona}
                  todas="Todas"
                  opciones={porNombre(personas).map((p) => ({ valor: p.id, texto: p.nombre }))}
                  alCambiar={(persona) => {
                    // La cuenta elegida se suelta si no es de la persona nueva.
                    const sigue = cuentas.some((c) => c.id === filtro.cuenta && (!persona || c.persona_id === persona))
                    cambiar({ persona, cuenta: sigue ? filtro.cuenta : '' })
                  }}
                />
                <Filtro
                  etiqueta="Cuenta"
                  valor={filtro.cuenta}
                  todas="Todas"
                  opciones={cuentasParaElegir
                    .map((c) => ({ valor: c.id, texto: nombreDeCuentaConDueno(c, personas) }))
                    .sort((a, b) => compararTextos(a.texto, b.texto))}
                  alCambiar={(cuenta) => cambiar({ cuenta })}
                />
                <Filtro
                  etiqueta="Instrumento"
                  valor={filtro.instrumento}
                  todas="Todos"
                  opciones={[...instrumentos]
                    .sort((a, b) => compararTextos(a.ticker, b.ticker))
                    .map((i) => ({ valor: i.id, texto: `${i.ticker} · ${NOMBRE_DE_MONEDA[i.moneda]}` }))}
                  alCambiar={(instrumento) => cambiar({ instrumento })}
                />
                {conFiltros && (
                  <button
                    type="button"
                    className="boton boton-secundario"
                    onClick={() => cambiar({ persona: '', cuenta: '', instrumento: '' })}
                  >
                    Sacar los filtros
                  </button>
                )}
              </div>
              {ordenadas.length === 0 ? (
                <p className="vacio">No hay operaciones con estos filtros.</p>
              ) : (
                <ul className="grilla">
                  {ordenadas.map((operacion) => (
                    <li key={operacion.id}>
                      <Link to={rutaDeOperacion(operacion.id)} className="tarjeta tarjeta-enlace">
                        <span className="tarjeta-titulo">{`${tipo(operacion)} · ${ticker(operacion)}`}</span>
                        <span>
                          {formatearCantidad(operacion.cantidad)} a{' '}
                          <Monto valor={operacion.precio_unitario} moneda={operacion.moneda} precio />
                        </span>
                        <span className="tarjeta-detalle">{formatearFecha(operacion.fecha)}</span>
                        <span className="tarjeta-detalle">{cuenta(operacion)}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </>
          )
        }}
      </Carga>
    </>
  )
}

/** Toda operación sale de una cuenta (regla 4). El activo, en cambio, se puede cargar con ella (C89). */
function FaltaLaCuenta() {
  return (
    <div className="detalle">
      <p className="vacio">
        Para cargar una operación, primero cargá la cuenta de donde sale. <Link to={RUTAS.cuentaNueva}>Nueva cuenta</Link>
      </p>
    </div>
  )
}

export function NuevaOperacion() {
  const cargado = useListas(CATALOGOS)
  const { crear, guardarOperacionConInstrumento } = useCambios()
  const navegar = useNavigate()
  const [busqueda] = useSearchParams()

  return (
    <>
      <Encabezado titulo="Nueva operación" volver={volverALaLista} />
      <Carga cargado={cargado}>
        {(catalogos) => {
          const { cuentas, instrumentos } = catalogos
          if (cuentas.length === 0) return <FaltaLaCuenta />
          // Desde el detalle de una cuenta llega elegida. Si hay una sola, también.
          const pedida = cuentas.find((c) => c.id === busqueda.get('cuenta'))
          const cuenta = pedida ?? (cuentas.length === 1 ? cuentas[0] : undefined)
          return (
            <Formulario
              clave="operacion-nueva"
              inicial={{
                tipo: COMPRA,
                cuenta_id: cuenta?.id ?? '',
                tipo_activo: '',
                instrumento_id: '',
                fecha: hoy(),
                cantidad: '',
                precio_unitario: '',
                comision: '',
                ...ACTIVO_VACIO,
              }}
              validar={validarCon(instrumentos, true)}
              confirmar={confirmarFecha()}
              guardar={async (valores) => {
                const nuevo = esActivoNuevo(valores, instrumentos)
                try {
                  if (nuevo) {
                    // El activo y su operación se guardan juntos, o ninguno (C83).
                    const activo = datosDeActivo(valores.tipo_activo, valores)
                    await guardarOperacionConInstrumento(operacionDe(valores), activo)
                  } else {
                    await crear('operacion', datosDe(valores, instrumentos))
                  }
                } catch (error) {
                  throw enUnCampoQueSeVe(error, nuevo)
                }
              }}
              alGuardar={() => navegar(RUTAS.operaciones)}
            >
              <CamposDeOperacion {...catalogos} admiteNuevo />
            </Formulario>
          )
        }}
      </Carga>
    </>
  )
}

export function EditarOperacion() {
  const { id = '' } = useParams()
  // Por su id, y no buscándola en la lista, que trae hasta 1.000 operaciones.
  const cargadaOperacion = useFila('operacion', id)
  const cargado = useListas(CATALOGOS)
  const { editar, borrar } = useCambios()
  const navegar = useNavigate()

  return (
    <>
      <Encabezado titulo="Editar operación" volver={volverALaLista} />
      <Carga cargado={cargado}>
        {(catalogos) => (
          <Carga cargado={cargadaOperacion}>
            {(operacion) => {
              if (!operacion) {
                return (
                  <p role="alert" className="formulario-error">
                    {MENSAJE_NO_SE_ENCONTRO}
                  </p>
                )
              }
              const ticker = catalogos.instrumentos.find((i) => i.id === operacion.instrumento_id)?.ticker ?? ''
              return (
                <div className="detalle">
                  <Formulario
                    key={operacion.id}
                    clave={`operacion-${operacion.id}`}
                    inicial={{
                      tipo: operacion.tipo,
                      cuenta_id: operacion.cuenta_id,
                      tipo_activo: catalogos.instrumentos.find((i) => i.id === operacion.instrumento_id)?.tipo ?? '',
                      instrumento_id: operacion.instrumento_id,
                      fecha: operacion.fecha,
                      // En formato argentino, que es lo que lee el formulario.
                      cantidad: formatearCantidad(operacion.cantidad),
                      precio_unitario: formatearCantidad(operacion.precio_unitario),
                      comision: operacion.comision ? formatearCantidad(operacion.comision) : '',
                    }}
                    validar={validarCon(catalogos.instrumentos, false)}
                    confirmar={confirmarFecha(operacion.fecha)}
                    guardar={async (valores) => {
                      await editar('operacion', operacion.id, datosDe(valores, catalogos.instrumentos))
                    }}
                    alGuardar={() => navegar(RUTAS.operaciones)}
                  >
                    <CamposDeOperacion {...catalogos} />
                  </Formulario>
                  <Autoria fila={operacion} personas={catalogos.personas} />
                  <Borrar
                    pregunta={`¿Borrar la operación de ${ticker} del ${formatearFecha(operacion.fecha)}?`}
                    borrar={() => borrar('operacion', operacion.id)}
                    alBorrar={() => navegar(RUTAS.operaciones)}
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
