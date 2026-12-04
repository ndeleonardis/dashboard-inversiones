// La evolución de un FCI en una cuenta: día por día, el valor de la tenencia y
// lo invertido a costo (C114), en la moneda del fondo, y el rinde del fondo
// (C118). La distancia entre las dos líneas es el rendimiento. Una compra o una
// venta mueve las dos líneas el mismo día, así no se lee como ganancia (C115).
// El eje horizontal respeta el tiempo: un fin de semana sin valor deja su hueco
// y nunca se dibuja como cero (C116, regla 5). Con menos de dos días no hay
// gráfico (C117). Tenencia y rinde están calculados por la base: acá solo se
// dibujan.
import { useCallback, useState, type PointerEvent } from 'react'
import type { PuntoDeEvolucion, RindeDelFondo } from '../datos/repositorio.ts'
import { formatearDiaYMes, formatearFecha, formatearMonto, formatearMontoCorto, formatearPorcentaje } from '../dominio/formato.ts'
import type { Moneda } from '../dominio/moneda.ts'
import { ALTO, ANCHO, MARGEN } from './GraficoDePeso.tsx'

type PropsEvolucionDelFondo = {
  nombre: string
  moneda: Moneda
  puntos: PuntoDeEvolucion[]
  rinde: RindeDelFondo | null
}

const dias = (fecha: string) => {
  const [anio, mes, dia] = fecha.slice(0, 10).split('-').map(Number)
  return Date.UTC(anio!, mes! - 1, dia!) / 86_400_000
}

// Margen izquierdo de este gráfico: los montos cortos ("$ 2,3 M") necesitan más lugar que un peso.
const MARGEN_IZQUIERDO = 76

export function EvolucionDelFondo({ nombre, moneda, puntos, rinde }: PropsEvolucionDelFondo) {
  return (
    <div className="evolucion">
      <Grafico nombre={nombre} moneda={moneda} puntos={puntos} />
      <Rinde rinde={rinde} />
    </div>
  )
}

function Grafico({ nombre, moneda, puntos }: Omit<PropsEvolucionDelFondo, 'rinde'>) {
  const ordenados = [...puntos]
    .map((p) => ({ fecha: p.fecha.slice(0, 10), valor: Number(p.valor), invertido: Number(p.invertido) }))
    .sort((a, b) => a.fecha.localeCompare(b.fecha))
  const [activo, setActivo] = useState<number | null>(null)
  const [ancho, setAncho] = useState(ANCHO)
  const lienzo = useCallback((elemento: HTMLDivElement | null) => {
    if (!elemento || typeof ResizeObserver === 'undefined') return
    const observador = new ResizeObserver(([entrada]) => {
      const medido = Math.round(entrada?.contentRect.width ?? 0)
      if (medido > 0) setAncho(medido)
    })
    observador.observe(elemento)
    return () => observador.disconnect()
  }, [])

  if (ordenados.length < 2) {
    return <p className="vacio">El gráfico aparece cuando haya dos días con valor</p>
  }

  // Las dos líneas comparten escala: la distancia entre ellas es el rendimiento.
  const todos = ordenados.flatMap((p) => [p.valor, p.invertido])
  const minimo = Math.min(...todos)
  const maximo = Math.max(...todos)
  const aire = maximo === minimo ? Math.max(maximo * 0.01, 1) : (maximo - minimo) * 0.1
  const desde = minimo - aire
  const hasta = maximo + aire

  const primerDia = dias(ordenados[0]!.fecha)
  const totalDias = dias(ordenados.at(-1)!.fecha) - primerDia
  const anchoDelDibujo = ancho - MARGEN_IZQUIERDO - MARGEN.derecha
  const altoDelDibujo = ALTO - MARGEN.arriba - MARGEN.abajo
  const x = (fecha: string) => MARGEN_IZQUIERDO + ((dias(fecha) - primerDia) / totalDias) * anchoDelDibujo
  const y = (monto: number) => MARGEN.arriba + ((hasta - monto) / (hasta - desde)) * altoDelDibujo
  const trazo = (campo: 'valor' | 'invertido') =>
    ordenados.map((p, i) => `${i === 0 ? 'M' : 'L'}${x(p.fecha)},${y(p[campo])}`).join(' ')

  const primero = ordenados[0]!
  const ultimo = ordenados.at(-1)!
  const mostrado = ordenados[activo ?? ordenados.length - 1]!

  const alMoverElPuntero = (evento: PointerEvent<SVGSVGElement>) => {
    const caja = evento.currentTarget.getBoundingClientRect()
    if (caja.width === 0) return
    const enElDibujo = ((evento.clientX - caja.left) / caja.width) * ancho
    const cercano = ordenados.reduce(
      (mejor, p, i) => (Math.abs(x(p.fecha) - enElDibujo) < Math.abs(x(ordenados[mejor]!.fecha) - enElDibujo) ? i : mejor),
      0,
    )
    setActivo(cercano)
  }

  return (
    <figure className="grafico-peso evolucion-grafico">
      <p role="status" className="grafico-lectura">
        <strong>{formatearMonto(mostrado.valor, moneda)}</strong> la tenencia · {formatearMonto(mostrado.invertido, moneda)} invertido ·{' '}
        {formatearFecha(mostrado.fecha)}
      </p>
      <div ref={lienzo} className="grafico-lienzo">
        <svg
          viewBox={`0 0 ${ancho} ${ALTO}`}
          role="img"
          aria-label={`Evolución de ${nombre}: el ${formatearFecha(ultimo.fecha)} la tenencia vale ${formatearMonto(ultimo.valor, moneda)} y lo invertido es ${formatearMonto(ultimo.invertido, moneda)}`}
          onPointerMove={alMoverElPuntero}
          onPointerLeave={() => setActivo(null)}
        >
          {[minimo, maximo].filter((valor, i) => i === 0 || valor !== minimo).map((valor) => (
            <g key={valor} className="grafico-guia">
              <line x1={MARGEN_IZQUIERDO} x2={ancho - MARGEN.derecha} y1={y(valor)} y2={y(valor)} />
              <text x={MARGEN_IZQUIERDO - 8} y={y(valor)} dy="0.35em" textAnchor="end">
                {formatearMontoCorto(valor, moneda)}
              </text>
            </g>
          ))}
          <g className="grafico-fechas">
            <text x={x(primero.fecha)} y={ALTO - 6} textAnchor="start">
              {formatearDiaYMes(primero.fecha)}
            </text>
            <text x={x(ultimo.fecha)} y={ALTO - 6} textAnchor="end">
              {formatearDiaYMes(ultimo.fecha)}
            </text>
          </g>
          {activo !== null && (
            <line className="grafico-cruz" x1={x(mostrado.fecha)} x2={x(mostrado.fecha)} y1={MARGEN.arriba} y2={ALTO - MARGEN.abajo} />
          )}
          <path className="evolucion-invertido" d={trazo('invertido')} />
          <path className="grafico-linea evolucion-tenencia" d={trazo('valor')} />
          {ordenados.map((p) => (
            <circle
              key={`i${p.fecha}`}
              className="evolucion-punto-invertido"
              data-fecha={p.fecha}
              cx={x(p.fecha)}
              cy={y(p.invertido)}
              r={2.5}
              aria-hidden="true"
            />
          ))}
          {ordenados.map((p, i) => (
            <circle
              key={p.fecha}
              className="grafico-punto"
              data-fecha={p.fecha}
              data-activo={i === activo || undefined}
              cx={x(p.fecha)}
              cy={y(p.valor)}
              r={3}
              tabIndex={0}
              aria-label={`${formatearFecha(p.fecha)}: tenencia ${formatearMonto(p.valor, moneda)}, invertido ${formatearMonto(p.invertido, moneda)}`}
              onFocus={() => setActivo(i)}
              onBlur={() => setActivo(null)}
            />
          ))}
        </svg>
      </div>
      <ul className="evolucion-leyenda">
        <li>
          <span className="evolucion-muestra evolucion-muestra-tenencia" aria-hidden="true" />
          Valor de la tenencia
        </li>
        <li>
          <span className="evolucion-muestra evolucion-muestra-invertido" aria-hidden="true" />
          Lo invertido
        </li>
      </ul>
    </figure>
  )
}

function Rinde({ rinde }: { rinde: RindeDelFondo | null }) {
  if (!rinde) return null
  const filas = [
    { etiqueta: 'Rinde del fondo, últimos 30 días', fraccion: rinde.rinde_30_dias, desde: rinde.desde_30_dias },
    { etiqueta: 'Rinde del fondo, desde que hay datos', fraccion: rinde.rinde_total, desde: rinde.desde_total },
  ].filter((fila) => fila.fraccion !== null && fila.desde !== null)
  if (filas.length === 0) return null
  return (
    <dl className="evolucion-rinde">
      {filas.map((fila) => {
        // El signo del porcentaje ya redondeado, como se lee: "0%" no lleva color.
        const signo = Math.sign(Math.round(fila.fraccion! * 1000))
        const clase = signo > 0 ? 'rendimiento rendimiento-gana' : signo < 0 ? 'rendimiento rendimiento-pierde' : 'rendimiento'
        return (
          <div key={fila.etiqueta}>
            <dt>{fila.etiqueta}</dt>
            <dd className={clase}>{`${formatearPorcentaje(fila.fraccion!)} desde el ${formatearDiaYMes(fila.desde!)}`}</dd>
          </div>
        )
      })}
    </dl>
  )
}
