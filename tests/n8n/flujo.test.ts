// T5 (precio de los FCI). El flujo de n8n es un cascarón: pasa datos de un nodo
// a otro y llama a la lógica de n8n/logica.js. Estos tests cuidan que el JSON
// versionado sea el que arma el script, que corra a las 23:30, que avise si
// falla y que no lleve secretos ni direcciones (reglas 3 y 7).
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { buscarEmailsReales, buscarSecretos } from '../../scripts/guardas.ts'
import { ARCHIVO_DEL_FLUJO, armarFlujo, lecturaDeLogica, normalizarSaltos } from '../../scripts/flujo.mjs'

type Nodo = {
  name: string
  type: string
  parameters: Record<string, unknown> & { jsCode?: string }
  credentials?: Record<string, { id: string | null; name: string }>
}
type Flujo = {
  nodes: Nodo[]
  connections: Record<string, { main: { node: string }[][] }>
  settings: Record<string, unknown>
}

// En Windows, git puede traer el archivo con CRLF: el contenido es el mismo.
const textoVersionado = normalizarSaltos(readFileSync(ARCHIVO_DEL_FLUJO, 'utf8'))
const versionado = JSON.parse(textoVersionado) as Flujo

const nodo = (nombre: string) => {
  const encontrado = versionado.nodes.find((n) => n.name === nombre)
  if (!encontrado) throw new Error(`No hay un nodo "${nombre}"`)
  return encontrado
}
const siguientes = (nombre: string) => (versionado.connections[nombre]?.main ?? []).flat().map((c) => c.node)

describe('el JSON versionado', () => {
  it('es exactamente el que arma el script', () => {
    expect(textoVersionado).toBe(`${JSON.stringify(armarFlujo(), null, 2)}\n`)
  })

  it('los nodos de código llevan la lógica de n8n/logica.js, la misma que prueban los tests', () => {
    const logica = lecturaDeLogica()
    expect(logica).not.toMatch(/^export /m)
    const codigos = versionado.nodes.filter((n) => n.type === 'n8n-nodes-base.code')
    expect(codigos.length).toBeGreaterThanOrEqual(3)
    for (const n of codigos) expect(n.parameters.jsCode, n.name).toContain(logica)
  })
})

describe('saltos de línea', () => {
  it('un texto con CRLF da lo mismo que con LF, así el test no depende del sistema donde se clonó', () => {
    expect(normalizarSaltos('uno\r\ndos\r\n')).toBe('uno\ndos\n')
    expect(normalizarSaltos('uno\ndos\n')).toBe('uno\ndos\n')
  })
})

describe('C105. corre cada noche a las 23:30', () => {
  it('el disparador es un cron a las 23:30 en hora argentina', () => {
    const disparador = versionado.nodes.find((n) => n.type === 'n8n-nodes-base.scheduleTrigger')
    expect(JSON.stringify(disparador?.parameters)).toContain('30 23 * * *')
    expect(versionado.settings.timezone).toBe('America/Argentina/Buenos_Aires')
  })

  it('el recorrido va de los instrumentos al servicio y de ahí a guardar y avisar', () => {
    expect(siguientes('Cada noche a las 23:30')).toEqual(['Pedir los instrumentos'])
    expect(siguientes('Pedir los instrumentos')).toEqual(['Armar los pedidos'])
    expect(siguientes('Armar los pedidos')).toEqual(['Pedir al servicio'])
    expect(siguientes('Pedir al servicio')).toEqual(['Pedir el estado del servicio'])
    expect(siguientes('Pedir el estado del servicio')).toEqual(['Armar los precios y el mail'])
    expect(siguientes('Armar los precios y el mail')).toEqual(['Guardar los precios'])
    expect(siguientes('Guardar los precios')).toEqual(['¿Hay algo que avisar?'])
    expect(siguientes('¿Hay algo que avisar?')).toEqual(['Mandar el aviso'])
  })

  it('todo pedido de últimos valores se arma con partirEnPedidos, así ningún fondo queda sin pedir', () => {
    expect(nodo('Armar los pedidos').parameters.jsCode).toContain('partirEnPedidos(fondosAPedir(instrumentos)')
  })

  it('los precios se guardan con guardar_precios, todos juntos, como el rol carga_precios', () => {
    const guardar = nodo('Guardar los precios')
    expect(String(guardar.parameters.query)).toContain('public.guardar_precios(')
    expect(guardar.credentials?.postgres?.name).toBe('LemonHouse carga_precios')
    expect(nodo('Pedir los instrumentos').credentials?.postgres?.name).toBe('LemonHouse carga_precios')
  })
})

describe('C111. si la corrida falla, llega un mail', () => {
  it('un Error Trigger arma el mail de falla y lo manda por el mismo nodo de mail', () => {
    const disparador = versionado.nodes.find((n) => n.type === 'n8n-nodes-base.errorTrigger')
    expect(disparador).toBeDefined()
    expect(siguientes(disparador!.name)).toEqual(['Armar el mail de falla'])
    expect(siguientes('Armar el mail de falla')).toEqual(['Mandar el aviso de falla'])
    expect(nodo('Mandar el aviso de falla').type).toBe('n8n-nodes-base.emailSend')
    expect(nodo('Armar el mail de falla').parameters.jsCode).toContain('armarMailDeFalla(')
  })

  it('los dos mails salen a la dirección de las variables de n8n, no a una escrita en el flujo', () => {
    for (const nombre of ['Mandar el aviso', 'Mandar el aviso de falla']) {
      expect(String(nodo(nombre).parameters.toEmail), nombre).toContain('$env.MAIL_AVISOS')
    }
  })
})

describe('reglas 3 y 7. nada personal ni secreto en el flujo', () => {
  it('no hay secretos, ni direcciones de mail reales, ni contraseñas', () => {
    expect(buscarSecretos(textoVersionado)).toEqual([])
    expect(buscarEmailsReales(textoVersionado)).toEqual([])
    expect(textoVersionado).not.toMatch(/"(password|apiKey|token|secret)"\s*:/i)
  })

  it('las credenciales van por nombre y sin id: se eligen al importar', () => {
    const credenciales = versionado.nodes.flatMap((n) => Object.values(n.credentials ?? {}))
    expect(credenciales.length).toBeGreaterThan(0)
    for (const c of credenciales) expect(c.id).toBeNull()
  })
})
