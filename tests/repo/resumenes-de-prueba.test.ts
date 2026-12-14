// T2 del resumen de tarjeta. Los PDFs de prueba no se arman a mano: salen del
// script, con datos inventados, y lo versionado es lo que el script arma (regla 3).
import { readdirSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { revisarRuta } from '../../scripts/guardas.ts'
import { armarResumenes, CARPETA } from '../../scripts/resumenes-de-prueba.mjs'

describe('PDFs de prueba de los resúmenes', () => {
  it('lo versionado es exactamente lo que arma el script', async () => {
    const armados = await armarResumenes()
    expect(readdirSync(CARPETA).sort()).toEqual(Object.keys(armados).sort())
    for (const [nombre, bytes] of Object.entries(armados)) {
      expect(Buffer.from(bytes).equals(readFileSync(`${CARPETA}/${nombre}`)), nombre).toBe(true)
    }
  })

  it('un PDF fuera de la carpeta de prueba no se versiona: puede ser un resumen real', () => {
    expect(revisarRuta('docs/resumen-visa.pdf')).toBe('PDF fuera de tests/fixtures/resumenes/')
    expect(revisarRuta('tests/fixtures/resumen.PDF')).toBe('PDF fuera de tests/fixtures/resumenes/')
    expect(revisarRuta('tests/fixtures/resumenes/icbc.pdf')).toBeNull()
  })
})
