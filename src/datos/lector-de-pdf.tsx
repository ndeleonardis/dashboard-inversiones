// Quién saca el texto de un PDF en las pantallas. En la app es pdf.js del
// navegador, con su worker; los tests de pantallas pasan la versión para Node,
// porque jsdom no corre workers.
import { createContext, useContext, type ReactNode } from 'react'
import { textoDelPdf, type TextoDelPdf } from './pdf.ts'

export type LeerPdf = (datos: ArrayBuffer | Uint8Array) => Promise<TextoDelPdf>

const Contexto = createContext<LeerPdf>((datos) => textoDelPdf(datos))

export function ProveedorDeLectorDePdf({ leerPdf, children }: { leerPdf?: LeerPdf; children: ReactNode }) {
  return leerPdf ? <Contexto value={leerPdf}>{children}</Contexto> : children
}

export function useLeerPdf(): LeerPdf {
  return useContext(Contexto)
}
