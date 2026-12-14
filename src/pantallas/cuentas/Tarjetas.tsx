// Tarjetas de crédito: alta, edición y baja. Tienen dueño, como una cuenta
// (C181), pero no son cuentas: no tienen operaciones (regla 4). Sus resúmenes
// se suben desde Gastos, y una tarjeta con resúmenes no se borra.
import { Link, useNavigate, useParams } from 'react-router'
import { Autoria } from '../../componentes/Autoria.tsx'
import { Borrar } from '../../componentes/Borrar.tsx'
import { Campo } from '../../componentes/Campo.tsx'
import { Carga } from '../../componentes/Carga.tsx'
import { Encabezado } from '../../componentes/Encabezado.tsx'
import { Formulario, type Errores, type Valores } from '../../componentes/Formulario.tsx'
import { useCambios, useListas } from '../../datos/consultas.ts'
import { MENSAJE_NO_SE_ENCONTRO, MENSAJES_DE_COLUMNA } from '../../datos/errores.ts'
import type { Fila } from '../../datos/repositorio.ts'
import { porNombre } from '../../dominio/nombres.ts'
import { RUTAS } from '../../rutas.ts'

const volverALaLista = { a: RUTAS.cuentas, texto: 'Cuentas' }

type ValoresDeTarjeta = { persona_id: string; nombre: string }

function validar(valores: Valores): Errores {
  const falta = (campo: string) => (valores[campo]?.trim() ? undefined : MENSAJES_DE_COLUMNA[campo])
  return { persona_id: falta('persona_id'), nombre: falta('nombre') }
}

const datosDe = ({ persona_id, nombre }: ValoresDeTarjeta) => ({ persona_id, nombre: nombre.trim() })

function CamposDeTarjeta({ personas }: { personas: Fila<'persona'>[] }) {
  const opciones = porNombre(personas).map((persona) => ({ valor: persona.id, texto: persona.nombre }))
  return (
    <>
      <Campo nombre="persona_id" etiqueta="Dueño" opciones={opciones} sinElegir="Elegí a quién pertenece" />
      <Campo nombre="nombre" etiqueta="Nombre" ayuda="Como la reconocés: la marca y el banco" autoComplete="off" />
    </>
  )
}

export function NuevaTarjeta() {
  const cargado = useListas({ personas: 'persona' })
  const { crear } = useCambios()
  const navegar = useNavigate()

  return (
    <>
      <Encabezado titulo="Nueva tarjeta" volver={volverALaLista} />
      <Carga cargado={cargado}>
        {({ personas }) =>
          personas.length === 0 ? (
            <p className="vacio">
              Para cargar una tarjeta, primero cargá a su dueño. <Link to={RUTAS.personaNueva}>Nueva persona</Link>
            </p>
          ) : (
            <Formulario
              clave="tarjeta-nueva"
              // Con una sola persona, el dueño ya queda elegido.
              inicial={{ persona_id: personas.length === 1 ? personas[0]!.id : '', nombre: '' }}
              validar={validar}
              guardar={async (valores) => {
                await crear('tarjeta', datosDe(valores))
              }}
              alGuardar={() => navegar(RUTAS.cuentas)}
            >
              <CamposDeTarjeta personas={personas} />
            </Formulario>
          )
        }
      </Carga>
    </>
  )
}

export function DetalleDeTarjeta() {
  const { id = '' } = useParams()
  const cargado = useListas({ tarjetas: 'tarjeta', personas: 'persona' })
  const { editar, borrar } = useCambios()
  const navegar = useNavigate()
  const tarjeta = cargado.estado === 'listo' ? cargado.datos.tarjetas.find((t) => t.id === id) : undefined

  return (
    <>
      <Encabezado titulo={tarjeta?.nombre ?? 'Tarjeta'} volver={volverALaLista} />
      <Carga cargado={cargado}>
        {({ personas }) => {
          if (!tarjeta) {
            return (
              <p role="alert" className="formulario-error">
                {MENSAJE_NO_SE_ENCONTRO}
              </p>
            )
          }
          return (
            <div className="detalle">
              <Formulario
                key={tarjeta.id}
                clave={`tarjeta-${tarjeta.id}`}
                inicial={{ persona_id: tarjeta.persona_id, nombre: tarjeta.nombre }}
                validar={validar}
                guardar={async (valores) => {
                  await editar('tarjeta', tarjeta.id, datosDe(valores))
                }}
                alGuardar={() => navegar(RUTAS.cuentas)}
              >
                <CamposDeTarjeta personas={personas} />
              </Formulario>
              <Autoria fila={tarjeta} personas={personas} />
              <Borrar
                pregunta={`¿Borrar la tarjeta ${tarjeta.nombre}?`}
                borrar={() => borrar('tarjeta', tarjeta.id)}
                alBorrar={() => navegar(RUTAS.cuentas)}
              />
            </div>
          )
        }}
      </Carga>
    </>
  )
}
