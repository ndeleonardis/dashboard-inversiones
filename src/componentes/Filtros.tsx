// Los filtros de una lista, guardados en la dirección: así volver de un detalle
// o recargar la página no los pierde (C15, C134). Los de persona y cuenta los
// comparten Operaciones e Inversiones: con una persona elegida solo se ofrecen
// sus cuentas (C130), y un id que ya no existe (se borró la persona o la
// cuenta) se ignora y se avisa, en lugar de mostrar una lista vacía sin motivo.
import { useId, type ReactNode } from 'react'
import { useSearchParams } from 'react-router'
import type { Fila } from '../datos/repositorio.ts'
import { compararTextos, nombreDeCuentaConDueno, porNombre } from '../dominio/nombres.ts'
import type { Opcion } from './Campo.tsx'

/** Los filtros de la dirección, uno por campo, vacío si no está. */
export function useFiltros<C extends string>(campos: readonly C[]) {
  const [busqueda, setBusqueda] = useSearchParams()
  const filtro = Object.fromEntries(campos.map((campo) => [campo, busqueda.get(campo) ?? ''])) as Record<C, string>
  const cambiar = (cambios: Partial<Record<C, string>>) =>
    setBusqueda(
      Object.fromEntries(Object.entries<string>({ ...filtro, ...cambios }).filter(([, valor]) => valor)),
      { replace: true },
    )
  return { filtro, cambiar }
}

type PropsFiltro = { etiqueta: string; valor: string; todas: string; opciones: Opcion[]; alCambiar: (valor: string) => void }

export function Filtro({ etiqueta, valor, todas, opciones, alCambiar }: PropsFiltro) {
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

type DePersonaYCuenta = { persona: string; cuenta: string }

type PropsFiltrosDePersonaYCuenta<F extends DePersonaYCuenta> = {
  /** Lo que pide la dirección, que puede nombrar algo que ya no existe. */
  pedido: F
  cambiar: (cambios: Partial<F>) => void
  personas: Fila<'persona'>[]
  cuentas: Fila<'cuenta'>[]
  /**
   * Otros filtros de la misma lista, que van después de persona y cuenta. Reciben
   * con qué cambiar el filtro, que de paso saca de la dirección lo que se ignoró.
   */
  otros?: (cambiar: (cambios: Partial<F>) => void) => ReactNode
  /** Lo que se muestra con los filtros que valen. */
  children: (filtro: F) => ReactNode
}

export function FiltrosDePersonaYCuenta<F extends DePersonaYCuenta>({
  pedido,
  cambiar,
  personas,
  cuentas,
  otros,
  children,
}: PropsFiltrosDePersonaYCuenta<F>) {
  const personaBorrada = pedido.persona !== '' && !personas.some((p) => p.id === pedido.persona)
  const cuentaPedida = cuentas.find((c) => c.id === pedido.cuenta)
  const cuentaBorrada = pedido.cuenta !== '' && !cuentaPedida
  const persona = personaBorrada ? '' : pedido.persona
  // Una cuenta que no es de la persona elegida se suelta, como al cambiar de
  // persona: así Operaciones e Inversiones filtran lo mismo (C130).
  const cuenta = cuentaPedida && (!persona || cuentaPedida.persona_id === persona) ? pedido.cuenta : ''
  const filtro: F = { ...pedido, persona, cuenta }
  // Al elegir otro filtro, lo que se ignoró sale de la dirección y el aviso se va.
  const cambiarDesdeLoQueVale = (cambios: Partial<F>) => cambiar({ persona, cuenta, ...cambios } as Partial<F>)
  const avisos = [
    personaBorrada && 'Esa persona ya no existe. Se ve todo.',
    cuentaBorrada && 'Esa cuenta ya no existe. Se ve todo.',
  ].filter(Boolean)
  const conFiltros = Object.values(filtro).some(Boolean)
  const vacio = Object.fromEntries(Object.keys(pedido).map((campo) => [campo, ''])) as Partial<F>
  // Con una persona elegida, solo se ofrecen sus cuentas.
  const cuentasParaElegir = filtro.persona ? cuentas.filter((c) => c.persona_id === filtro.persona) : cuentas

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
            cambiarDesdeLoQueVale({ persona, cuenta: sigue ? filtro.cuenta : '' } as Partial<F>)
          }}
        />
        <Filtro
          etiqueta="Cuenta"
          valor={filtro.cuenta}
          todas="Todas"
          opciones={cuentasParaElegir
            .map((c) => ({ valor: c.id, texto: nombreDeCuentaConDueno(c, personas) }))
            .sort((a, b) => compararTextos(a.texto, b.texto))}
          alCambiar={(cuenta) => cambiarDesdeLoQueVale({ cuenta } as Partial<F>)}
        />
        {otros?.(cambiarDesdeLoQueVale)}
        {conFiltros && (
          <button type="button" className="boton boton-secundario" onClick={() => cambiar(vacio)}>
            Sacar los filtros
          </button>
        )}
      </div>
      {avisos.length > 0 && (
        <p role="status" className="formulario-aviso">
          {avisos.join(' ')}
        </p>
      )}
      {children(filtro)}
    </>
  )
}
