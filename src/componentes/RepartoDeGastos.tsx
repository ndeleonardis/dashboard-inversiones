// En qué se fue la plata del mes: una barra por categoría, de mayor a menor,
// con su monto y su parte del total (C90). Se ve una moneda a la vez (C91): con
// las dos monedas en el mes se elige con Pesos y Dólares, y con una sola se dice
// cuál es (C92). Cada barra es un botón: tocarla elige la categoría, y tocar la
// elegida la suelta (C98, C99). El monto y la parte van escritos, así el
// gráfico se entiende sin depender del color ni del largo de la barra.
import { formatearMonto, formatearParte } from '../dominio/formato.ts'
import { NOMBRE_DE_MONEDA, type Moneda } from '../dominio/moneda.ts'
import type { ParteDelReparto } from '../dominio/reparto.ts'
import { Monto } from './Monto.tsx'

type PropsRepartoDeGastos = {
  reparto: ParteDelReparto[]
  moneda: Moneda
  /** Las monedas con gastos en el mes. Con una sola no hay que elegir. */
  monedas: Moneda[]
  /** La categoría elegida, o vacía si no hay. */
  categoria: string
  alElegirMoneda: (moneda: Moneda) => void
  alElegirCategoria: (categoria: string) => void
}

/** El largo de la barra, como parte de la más grande, que ocupa todo el riel. */
const largo = (fraccion: number, mayor: number) => `${Math.round((fraccion / mayor) * 10_000) / 100}%`

export function RepartoDeGastos({ reparto, moneda, monedas, categoria, alElegirMoneda, alElegirCategoria }: PropsRepartoDeGastos) {
  const mayor = Math.max(...reparto.map((parte) => parte.fraccion))
  return (
    <div className="reparto">
      {monedas.length > 1 ? (
        <div className="reparto-monedas" role="group" aria-label="Moneda del gráfico">
          {monedas.map((opcion) => (
            <button
              key={opcion}
              type="button"
              className="reparto-moneda"
              aria-pressed={opcion === moneda}
              onClick={() => alElegirMoneda(opcion)}
            >
              {NOMBRE_DE_MONEDA[opcion]}
            </button>
          ))}
        </div>
      ) : (
        <p className="reparto-moneda-unica">{`En ${NOMBRE_DE_MONEDA[moneda].toLowerCase()}`}</p>
      )}
      <ul className="reparto-lista" aria-label="Gastos por categoría">
        {reparto.map((parte) => {
          const elegida = parte.categoriaId === categoria
          return (
            <li key={parte.categoriaId}>
              <button
                type="button"
                className="reparto-barra"
                aria-label={`${parte.nombre}, ${formatearMonto(parte.total, moneda)}, ${formatearParte(parte.fraccion)}`}
                aria-pressed={elegida}
                onClick={() => alElegirCategoria(elegida ? '' : parte.categoriaId)}
              >
                <span className="reparto-nombre">{parte.nombre}</span>
                <span className="reparto-cifras">
                  <Monto valor={parte.total} moneda={moneda} />
                  <span className="reparto-parte">{formatearParte(parte.fraccion)}</span>
                </span>
                <span className="reparto-riel" aria-hidden="true">
                  <span className="reparto-relleno" style={{ width: largo(parte.fraccion, mayor) }} />
                </span>
              </button>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
