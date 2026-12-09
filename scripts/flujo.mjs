// Arma n8n/precios-fci.json, el flujo de las 23:30 que copia los valores de los
// FCI. El flujo es un cascarón: pasa datos de un nodo a otro y las decisiones
// están en n8n/logica.js, que acá se pega en cada nodo de código (n8n no puede
// importar archivos). Se corre con `npm run flujo`, y un test comprueba que el
// JSON versionado sea el que sale de acá.
//
// Credenciales y destinatario van por nombre: los valores los carga quien
// administra la copia en n8n, nunca el repo (regla 7).
import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

export const ARCHIVO_DEL_FLUJO = 'n8n/precios-fci.json'
const ARCHIVO_DE_LOGICA = 'n8n/logica.js'

/** Donde escucha el servicio de cuotapartes dentro de la red del stack. */
const SERVICIO = 'http://cuotapartes:8000'
const ZONA = 'America/Argentina/Buenos_Aires'
const BASE = { postgres: { id: null, name: 'LemonHouse carga_precios' } }
const SERVICIO_CRED = { httpHeaderAuth: { id: null, name: 'Servicio de cuotapartes' } }
const CORREO = { smtp: { id: null, name: 'Correo de avisos' } }

/**
 * El mismo texto con saltos de línea LF. En Windows git puede traer los archivos
 * con CRLF, y el flujo armado tiene que ser el mismo en cualquier sistema.
 */
export const normalizarSaltos = (texto) => texto.replace(/\r\n/g, '\n')

/** La lógica tal como va en un nodo de código: sin las palabras `export`. */
export function lecturaDeLogica() {
  return normalizarSaltos(readFileSync(ARCHIVO_DE_LOGICA, 'utf8')).replace(/^export /gm, '')
}

const HOY = `const hoy = new Date().toLocaleDateString('en-CA', { timeZone: '${ZONA}' });`

const ARMAR_LOS_PEDIDOS = `${HOY}
const instrumentos = $input.all().map((i) => i.json);
const ultimos = partirEnPedidos(fondosAPedir(instrumentos).map((i) => i.clave)).map((codigos) => ({
  json: { url: \`${SERVICIO}/v1/ultimo?codigos=\${codigos.join(',')}\` },
}));
const series = pedidosDeHistorico(instrumentos, hoy).map((p) => ({
  json: { url: \`${SERVICIO}/v1/serie?codigos=\${p.codigos.join(',')}&desde=\${p.desde}&hasta=\${p.hasta}\` },
}));
return [...ultimos, ...series];`

const ARMAR_LOS_PRECIOS = `${HOY}
const instrumentos = $('Pedir los instrumentos').all().map((i) => i.json);
const respuestas = $('Pedir al servicio').all().map((i) => i.json);
const ultimos = respuestas.flatMap((r) => r.resultados ?? []);
const series = respuestas.flatMap((r) => r.series ?? []);
const estado = $input.first().json;
const { precios, problemas } = armarPrecios(instrumentos, ultimos, series);
return [{ json: { precios, problemas, mail: armarMail(problemas, estado, hoy) } }];`

const ARMAR_EL_MAIL_DE_FALLA = `const { execution } = $input.first().json;
const nodo = execution.lastNodeExecuted ?? 'sin dato';
const mensaje = execution.error?.message ?? 'sin dato';
return [{ json: armarMailDeFalla(nodo, mensaje) }];`

const conLogica = (cuerpo) => `${lecturaDeLogica()}\n${cuerpo}\n`

const nodoDeCodigo = (name, posicion, cuerpo) => ({
  parameters: { jsCode: conLogica(cuerpo) },
  type: 'n8n-nodes-base.code',
  typeVersion: 2,
  position: posicion,
  name,
})

const nodoDeCorreo = (name, posicion, origen) => ({
  parameters: {
    fromEmail: '={{ $env.MAIL_DE }}',
    toEmail: '={{ $env.MAIL_AVISOS }}',
    subject: `={{ ${origen}.asunto }}`,
    emailFormat: 'text',
    text: `={{ ${origen}.texto }}`,
    options: {},
  },
  type: 'n8n-nodes-base.emailSend',
  typeVersion: 2.1,
  position: posicion,
  name,
  credentials: CORREO,
})

const unir = (...nombres) => ({ main: [nombres.map((node) => ({ node, type: 'main', index: 0 }))] })

export function armarFlujo() {
  const nodes = [
    {
      parameters: { rule: { interval: [{ field: 'cronExpression', expression: '30 23 * * *' }] } },
      type: 'n8n-nodes-base.scheduleTrigger',
      typeVersion: 1.2,
      position: [0, 0],
      name: 'Cada noche a las 23:30',
    },
    {
      // ultima_fecha va como texto: el nodo Postgres convierte un `date` en
      // "2026-12-04T00:00:00.000Z" y "Armar los pedidos" espera "2026-12-04".
      parameters: {
        operation: 'executeQuery',
        query:
          'select id, tipo, ticker, moneda, codigo_cafci, clave, ultima_fecha::text as ultima_fecha from public.instrumentos_a_cotizar()',
        options: {},
      },
      type: 'n8n-nodes-base.postgres',
      typeVersion: 2.5,
      position: [240, 0],
      name: 'Pedir los instrumentos',
      credentials: BASE,
    },
    nodoDeCodigo('Armar los pedidos', [480, 0], ARMAR_LOS_PEDIDOS),
    {
      parameters: {
        url: '={{ $json.url }}',
        authentication: 'genericCredentialType',
        genericAuthType: 'httpHeaderAuth',
        options: {},
      },
      type: 'n8n-nodes-base.httpRequest',
      typeVersion: 4.2,
      position: [720, 0],
      name: 'Pedir al servicio',
      credentials: SERVICIO_CRED,
    },
    {
      parameters: {
        url: `${SERVICIO}/v1/estado`,
        authentication: 'genericCredentialType',
        genericAuthType: 'httpHeaderAuth',
        options: {},
      },
      type: 'n8n-nodes-base.httpRequest',
      typeVersion: 4.2,
      position: [960, 0],
      name: 'Pedir el estado del servicio',
      executeOnce: true,
      credentials: SERVICIO_CRED,
    },
    nodoDeCodigo('Armar los precios y el mail', [1200, 0], ARMAR_LOS_PRECIOS),
    {
      parameters: {
        operation: 'executeQuery',
        query: 'select guardados, salteados from public.guardar_precios($1::jsonb)',
        options: { queryReplacement: '={{ [JSON.stringify($json.precios)] }}' },
      },
      type: 'n8n-nodes-base.postgres',
      typeVersion: 2.5,
      position: [1440, 0],
      name: 'Guardar los precios',
      credentials: BASE,
    },
    {
      parameters: {
        conditions: {
          options: { caseSensitive: true, leftValue: '', typeValidation: 'strict', version: 2 },
          conditions: [
            {
              id: 'hay-mail',
              leftValue: "={{ $('Armar los precios y el mail').first().json.mail !== null }}",
              rightValue: '',
              operator: { type: 'boolean', operation: 'true', singleValue: true },
            },
          ],
          combinator: 'and',
        },
        options: {},
      },
      type: 'n8n-nodes-base.if',
      typeVersion: 2.2,
      position: [1680, 0],
      name: '¿Hay algo que avisar?',
    },
    nodoDeCorreo('Mandar el aviso', [1920, -80], "$('Armar los precios y el mail').first().json.mail"),
    {
      parameters: {},
      type: 'n8n-nodes-base.errorTrigger',
      typeVersion: 1,
      position: [0, 320],
      name: 'Si la corrida falla',
    },
    nodoDeCodigo('Armar el mail de falla', [240, 320], ARMAR_EL_MAIL_DE_FALLA),
    nodoDeCorreo('Mandar el aviso de falla', [480, 320], '$json'),
  ]

  const connections = {
    'Cada noche a las 23:30': unir('Pedir los instrumentos'),
    'Pedir los instrumentos': unir('Armar los pedidos'),
    'Armar los pedidos': unir('Pedir al servicio'),
    'Pedir al servicio': unir('Pedir el estado del servicio'),
    'Pedir el estado del servicio': unir('Armar los precios y el mail'),
    'Armar los precios y el mail': unir('Guardar los precios'),
    'Guardar los precios': unir('¿Hay algo que avisar?'),
    '¿Hay algo que avisar?': unir('Mandar el aviso'),
    'Si la corrida falla': unir('Armar el mail de falla'),
    'Armar el mail de falla': unir('Mandar el aviso de falla'),
  }

  return {
    name: 'Precios de los FCI',
    nodes,
    connections,
    active: false,
    settings: { executionOrder: 'v1', timezone: ZONA },
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  writeFileSync(ARCHIVO_DEL_FLUJO, `${JSON.stringify(armarFlujo(), null, 2)}\n`)
  console.log(`Escribí ${ARCHIVO_DEL_FLUJO}`)
}
