// La evolución de un FCI en una cuenta, que se pide recién cuando se abre (C114).
import { Carga } from '../../componentes/Carga.tsx'
import { EvolucionDelFondo } from '../../componentes/EvolucionDelFondo.tsx'
import { useEvolucionDelFondo } from '../../datos/consultas.ts'
import type { Moneda } from '../../dominio/moneda.ts'

type Props = { cuentaId: string; instrumentoId: string; ticker: string; moneda: Moneda }

export function EvolucionDeLaPosicion({ cuentaId, instrumentoId, ticker, moneda }: Props) {
  const cargado = useEvolucionDelFondo(cuentaId, instrumentoId)
  return <Carga cargado={cargado}>{({ puntos, rinde }) => <EvolucionDelFondo nombre={ticker} moneda={moneda} puntos={puntos} rinde={rinde} />}</Carga>
}
