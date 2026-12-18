// Sin ninguna inversión, se invita a cargar una (C133). Lo usan Inversiones sin
// filtro y el resumen (C199), así los dos dicen lo mismo.
import { Link } from 'react-router'
import { RUTAS } from '../rutas.ts'

export function TodaviaSinInversiones() {
  return (
    <p className="vacio">
      Todavía no hay inversiones. Se suman al cargar una compra. <Link to={RUTAS.operacionNueva}>Nueva operación</Link>
    </p>
  )
}
