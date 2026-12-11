// T4 (precio de acciones, CEDEARs y ONs). El flujo que corre al abrir la app es
// un cascarón: pasa datos de un nodo a otro y llama a n8n/logica-mercado.js.
// Estos tests cuidan que el JSON versionado sea el que arma el script, que nada
// llegue a PPI sin pasar por la reserva de la base, que a PPI solo se le pidan
// precios, que avise como mucho una vez por día y que no lleve secretos.
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { buscarEmailsReales, buscarSecretos } from '../../scripts/guardas.ts'
import {
  ARCHIVO_DEL_FLUJO,
  ARCHIVO_DEL_FLUJO_DE_MERCADO,
  armarFlujo,
  armarFlujoDeMercado,
  lecturaDeLogica,
  normalizarSaltos,
} from '../../scripts/flujo.mjs'

type Nodo = {
  name: string
  type: string
  parameters: Record<string, unknown> & { jsCode?: string; url?: string }
  credentials?: Record<string, { id: string | null; name: string }>
}
type Flujo = {
  nodes: Nodo[]
  connections: Record<string, { main: { node: string }[][] }>
  settings: Record<string, unknown>
}

const textoVersionado = normalizarSaltos(readFileSync(ARCHIVO_DEL_FLUJO_DE_MERCADO, 'utf8'))
const versionado = JSON.parse(textoVersionado) as Flujo

const nodo = (nombre: string) => {
  const encontrado = versionado.nodes.find((n) => n.name === nombre)
  if (!encontrado) throw new Error(`No hay un nodo "${nombre}"`)
  return encontrado
}
const salidas = (nombre: string) => (versionado.connections[nombre]?.main ?? []).map((salida) => salida.map((c) => c.node))
const siguientes = (nombre: string) => salidas(nombre).flat()

/** Los nodos a los que se llega desde `desde` sin pasar por `evitando`. */
function alcanzables(desde: string, evitando: string | null = null): Set<string> {
  const vistos = new Set<string>()
  const pendientes = [desde]
  while (pendientes.length > 0) {
    const actual = pendientes.pop()!
    if (vistos.has(actual) || actual === evitando) continue
    vistos.add(actual)
    pendientes.push(...siguientes(actual))
  }
  return vistos
}

const PPI = 'portfoliopersonal.com'
const esDePpi = (n: Nodo) => String(n.parameters.url ?? '').includes(PPI)

describe('el JSON versionado', () => {
  it('es exactamente el que arma el script', () => {
    expect(textoVersionado).toBe(`${JSON.stringify(armarFlujoDeMercado(), null, 2)}\n`)
  })

  it('el flujo de los FCI no cambió', () => {
    expect(normalizarSaltos(readFileSync(ARCHIVO_DEL_FLUJO, 'utf8'))).toBe(`${JSON.stringify(armarFlujo(), null, 2)}\n`)
    expect(lecturaDeLogica()).toContain('Desde cuándo guarda valores el servicio de cuotapartes')
  })

  it('los nodos de código llevan la lógica de n8n/logica-mercado.js, la misma que prueban los tests', () => {
    const logica = lecturaDeLogica('n8n/logica-mercado.js')
    expect(logica).not.toMatch(/^export /m)
    const codigos = versionado.nodes.filter((n) => n.type === 'n8n-nodes-base.code')
    expect(codigos.length).toBeGreaterThanOrEqual(4)
    for (const n of codigos) expect(n.parameters.jsCode, n.name).toContain(logica)
  })
})

describe('C148. corre cuando alguien abre la app', () => {
  it('empieza en un webhook POST que responde desde el flujo', () => {
    const webhook = versionado.nodes.filter((n) => n.type === 'n8n-nodes-base.webhook')
    expect(webhook).toHaveLength(1)
    expect(webhook[0]!.parameters).toMatchObject({ httpMethod: 'POST', path: 'lemonhouse-precios', responseMode: 'responseNode' })
    expect(versionado.nodes.some((n) => n.type === 'n8n-nodes-base.scheduleTrigger')).toBe(false)
  })

  it('responde después de guardar los precios, así la app sabe que puede actualizar', () => {
    expect(siguientes('Guardar los precios')).toEqual(['Responder con lo guardado'])
    expect(String(nodo('Responder con lo guardado').parameters.responseBody)).toContain('guardados')
    expect(nodo('Guardar los precios').credentials?.postgres?.name).toBe('LemonHouse carga_precios')
    expect(String(nodo('Guardar los precios').parameters.query)).toContain('public.guardar_precios(')
  })

  it('el recorrido va de la lista a PPI y de ahí a armar los precios', () => {
    expect(salidas('¿Qué dijo la reserva?')[0]).toEqual(['Pedir los instrumentos'])
    expect(siguientes('Pedir los instrumentos')).toEqual(['Elegir los instrumentos'])
    expect(siguientes('Elegir los instrumentos')).toEqual(['¿Hay algo para pedir?'])
    expect(salidas('¿Hay algo para pedir?')).toEqual([['Entrar a PPI'], ['Responder sin nada para pedir']])
    expect(siguientes('Entrar a PPI')).toEqual(['Armar las consultas'])
    expect(siguientes('Armar las consultas')).toEqual(['Buscar la especie'])
    expect(siguientes('Buscar la especie')).toEqual(['Pedir el precio'])
    expect(siguientes('Pedir el precio')).toEqual(['Armar los precios'])
    expect(siguientes('Armar los precios')).toEqual(['Guardar los precios'])
    expect(nodo('Armar los precios').parameters.jsCode).toContain('armarPreciosDeMercado(')
  })
})

describe('C149 y C158. nada llega a PPI sin la reserva de la base', () => {
  it('lo primero después del webhook es reservar el pedido, con el token de quien abrió la app', () => {
    expect(siguientes('Al abrir la app')).toEqual(['Reservar el pedido'])
    const reserva = nodo('Reservar el pedido')
    const texto = JSON.stringify(reserva.parameters)
    expect(texto).toContain('$env.SUPABASE_URL')
    expect(texto).toContain('/rest/v1/rpc/reservar_pedido_de_precios')
    expect(texto).toContain('$env.SUPABASE_CLAVE_PUBLICABLE')
    expect(texto).toContain("$('Al abrir la app').first().json.headers.authorization")
  })

  it('sin pasar por la reserva no se llega a ningún pedido a PPI ni a la base', () => {
    const sinReserva = alcanzables('Al abrir la app', 'Reservar el pedido')
    expect([...sinReserva]).toEqual(['Al abrir la app'])
    // Y con la reserva, solo la salida "pedir" sigue: las otras responden y terminan.
    expect(nodo('Decidir con la reserva').parameters.jsCode).toContain('leerReserva(')
    const [pedir, reciente, rechazado] = salidas('¿Qué dijo la reserva?')
    expect(pedir).toEqual(['Pedir los instrumentos'])
    expect(reciente).toEqual(['Responder que ya se pidió'])
    expect(rechazado).toEqual(['Responder que no puede'])
    for (const n of versionado.nodes.filter(esDePpi)) {
      expect(alcanzables('Responder que ya se pidió').has(n.name)).toBe(false)
      expect(alcanzables('Responder que no puede').has(n.name)).toBe(false)
    }
  })

  it('quien no puede pedir recibe un 401', () => {
    expect(nodo('Responder que no puede').parameters).toMatchObject({ options: { responseCode: 401 } })
  })
})

describe('C159. a PPI solo se le piden precios', () => {
  it('las únicas direcciones de PPI son entrar, buscar el instrumento y pedir el precio', () => {
    const direcciones = textoVersionado.match(/https?:\/\/[^"\s]*portfoliopersonal\.com[^"\s]*/g) ?? []
    expect(direcciones.length).toBeGreaterThan(0)
    const permitidas = ['/Account/LoginApi', '/MarketData/SearchInstrument', '/MarketData/Current']
    for (const d of direcciones) expect(permitidas.some((p) => d.endsWith(p)), d).toBe(true)
    expect(versionado.nodes.filter(esDePpi).map((n) => n.name).sort()).toEqual(['Buscar la especie', 'Entrar a PPI', 'Pedir el precio'])
  })

  it('las consultas de precios son de lectura (GET) y solo el login es POST', () => {
    expect(nodo('Entrar a PPI').parameters.method).toBe('POST')
    expect(nodo('Buscar la especie').parameters.method ?? 'GET').toBe('GET')
    expect(nodo('Pedir el precio').parameters.method ?? 'GET').toBe('GET')
  })
})

describe('revisión de código', () => {
  it('no guarda las ejecuciones que salen bien: llevan el token de sesión de quien abrió la app', () => {
    expect(versionado.settings.saveDataSuccessExecution).toBe('none')
    expect(versionado.settings.saveDataErrorExecution).toBe('all')
  })

  it('una copia sin instrumentos igual recibe respuesta: la consulta devuelve algo aunque no haya filas', () => {
    expect((nodo('Pedir los instrumentos') as Nodo & { alwaysOutputData?: boolean }).alwaysOutputData).toBe(true)
  })
})

describe('C157. las claves de PPI quedan en n8n', () => {
  it('los tres pedidos a PPI usan la credencial por nombre, sin id', () => {
    for (const n of versionado.nodes.filter(esDePpi)) {
      expect(n.credentials?.httpCustomAuth, n.name).toEqual({ id: null, name: 'PPI claves de API' })
    }
  })

  it('no hay secretos, ni direcciones de mail reales, ni la dirección del proyecto de Supabase', () => {
    expect(buscarSecretos(textoVersionado)).toEqual([])
    expect(buscarEmailsReales(textoVersionado)).toEqual([])
    expect(textoVersionado).not.toMatch(/"(password|apiKey|apiSecret|token|secret)"\s*:/i)
    expect(textoVersionado).not.toMatch(/supabase\.co/)
  })

  it('todas las credenciales van por nombre y sin id: se eligen al importar', () => {
    const credenciales = versionado.nodes.flatMap((n) => Object.values(n.credentials ?? {}))
    expect(credenciales.length).toBeGreaterThan(0)
    for (const c of credenciales) expect(c.id).toBeNull()
  })
})

describe('C156. un aviso por día como mucho', () => {
  it('el mail de problemas pasa por la reserva del aviso del día', () => {
    expect(siguientes('Responder con lo guardado')).toEqual(['¿Hay algo que avisar?'])
    expect(salidas('¿Hay algo que avisar?')[0]).toEqual(['Reservar el aviso del día'])
    expect(String(nodo('Reservar el aviso del día').parameters.query)).toContain('public.reservar_aviso_del_dia()')
    expect(salidas('¿Es el primer aviso del día?')[0]).toEqual(['Mandar el aviso'])
  })

  it('si el pedido falla, el Error Trigger también pasa por la reserva antes de mandar el mail de falla', () => {
    const disparador = versionado.nodes.find((n) => n.type === 'n8n-nodes-base.errorTrigger')
    expect(disparador).toBeDefined()
    expect(siguientes(disparador!.name)).toEqual(['Reservar el aviso de la falla'])
    expect(String(nodo('Reservar el aviso de la falla').parameters.query)).toContain('public.reservar_aviso_de_falla_del_dia()')
    expect(salidas('¿Es el primer aviso de falla del día?')[0]).toEqual(['Armar el mail de falla'])
    expect(siguientes('Armar el mail de falla')).toEqual(['Mandar el aviso de falla'])
    expect(nodo('Armar el mail de falla').parameters.jsCode).toContain('armarMailDeFallaDeMercado(')
  })

  it('los mails salen a la dirección de las variables de n8n', () => {
    for (const nombre of ['Mandar el aviso', 'Mandar el aviso de falla']) {
      expect(nodo(nombre).type).toBe('n8n-nodes-base.emailSend')
      expect(String(nodo(nombre).parameters.toEmail), nombre).toContain('$env.MAIL_AVISOS')
    }
  })
})
