// Prueba cada lector y devuelve el resumen del formato que corresponde. Un
// formato que no se conoce, o uno conocido al que le falta algo, no se lee a
// medias: se dice que no se puede leer (C178).
import { icbc } from './icbc.ts'
import type { Lector } from './lector.ts'
import { mercadoPago } from './mercado-pago.ts'
import type { Formato, Pieza, ResumenLeido } from './resumen.ts'
import { santander } from './santander.ts'

export const LECTORES: readonly Lector[] = [santander, icbc, mercadoPago]

export type Reconocido =
  | { ok: true; resumen: ResumenLeido }
  | { ok: false; motivo: 'no_reconocido' }
  | { ok: false; motivo: 'no_se_lee'; formato: Formato; error: string }

export function reconocer(paginas: Pieza[][], hoy: string): Reconocido {
  const lector = LECTORES.find((candidato) => candidato.reconoce(paginas))
  if (!lector) return { ok: false, motivo: 'no_reconocido' }
  const lectura = lector.leer(paginas, hoy)
  return lectura.ok ? lectura : { ok: false, motivo: 'no_se_lee', formato: lector.formato, error: lectura.error }
}
