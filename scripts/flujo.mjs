// Arma los dos flujos de n8n que traen precios:
// - n8n/precios-fci.json, el de las 23:30 que copia los valores de los FCI, con
//   la lógica de n8n/logica.js;
// - n8n/precios-mercado.json, el que trae los precios de mercado cuando alguien
//   abre la app, con n8n/logica-mercado.js: de PPI las acciones, los CEDEARs y
//   las ONs argentinas, y de Alpaca las acciones y los ETF de USA y la cripto.
// Los flujos son cascarones: pasan datos de un nodo a otro y las decisiones
// están en la lógica, que acá se pega en cada nodo de código (n8n no puede
// importar archivos). Se corre con `npm run flujo`, y un test comprueba que
// cada JSON versionado sea el que sale de acá.
//
// Credenciales y destinatario van por nombre: los valores los carga quien
// administra la copia en n8n, nunca el repo (regla 7).
import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

export const ARCHIVO_DEL_FLUJO = 'n8n/precios-fci.json'
const ARCHIVO_DE_LOGICA = 'n8n/logica.js'
export const ARCHIVO_DEL_FLUJO_DE_MERCADO = 'n8n/precios-mercado.json'
const ARCHIVO_DE_LOGICA_DE_MERCADO = 'n8n/logica-mercado.js'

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
export function lecturaDeLogica(archivo = ARCHIVO_DE_LOGICA) {
  return normalizarSaltos(readFileSync(archivo, 'utf8')).replace(/^export /gm, '')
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

const conLogica = (cuerpo, archivo) => `${lecturaDeLogica(archivo)}\n${cuerpo}\n`

const nodoDeCodigo = (name, posicion, cuerpo, archivo = ARCHIVO_DE_LOGICA) => ({
  parameters: { jsCode: conLogica(cuerpo, archivo) },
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

// ---------------------------------------------------------------------------
// El flujo de los precios de mercado, al abrir la app: PPI para lo argentino y
// Alpaca para USA y la cripto.

/** La API de PPI. Las claves no van acá: son la credencial "PPI claves de API". */
const PPI = 'https://clientapi.portfoliopersonal.com/api/1.0'
const PPI_CRED = { httpCustomAuth: { id: null, name: 'PPI claves de API' } }
/**
 * La API de datos de Alpaca: solo los snapshots, que son de lectura. Las de
 * operar (api y paper-api) no aparecen nunca (C170). Las claves son la
 * credencial "Alpaca claves de API", de una cuenta de práctica.
 */
const ALPACA = 'https://data.alpaca.markets'
const ALPACA_CRED = { httpCustomAuth: { id: null, name: 'Alpaca claves de API' } }
/** Un nodo que, si da error, sigue con el error como dato: una fuente no frena a las otras (C155). */
const SIGUE_SI_FALLA = 'continueRegularOutput'
const WEBHOOK = 'Al abrir la app'
const LOGICA_MERCADO = ARCHIVO_DE_LOGICA_DE_MERCADO

const codigoDeMercado = (name, posicion, cuerpo) => nodoDeCodigo(name, posicion, cuerpo, LOGICA_MERCADO)

/** Un pedido HTTP que devuelve el código de estado y no corta el flujo si falla: la lógica decide. */
const respuestaCompleta = { response: { response: { fullResponse: true, neverError: true } } }

const respuestaAlWebhook = (name, posicion, cuerpo, codigo = 200) => ({
  parameters: { respondWith: 'json', responseBody: cuerpo, options: { responseCode: codigo } },
  type: 'n8n-nodes-base.respondToWebhook',
  typeVersion: 1.1,
  position: posicion,
  name,
})

const condicionVerdadera = (id, expresion) => ({
  conditions: {
    options: { caseSensitive: true, leftValue: '', typeValidation: 'strict', version: 2 },
    conditions: [{ id, leftValue: expresion, rightValue: '', operator: { type: 'boolean', operation: 'true', singleValue: true } }],
    combinator: 'and',
  },
  options: {},
})

const si = (name, posicion, id, expresion) => ({
  parameters: condicionVerdadera(id, expresion),
  type: 'n8n-nodes-base.if',
  typeVersion: 2.2,
  position: posicion,
  name,
})

const reservarElAviso = (name, posicion, funcion = 'reservar_aviso_del_dia') => ({
  parameters: { operation: 'executeQuery', query: `select public.${funcion}() as primero`, options: {} },
  type: 'n8n-nodes-base.postgres',
  typeVersion: 2.5,
  position: posicion,
  name,
  credentials: BASE,
})

const pedidoAPpi = (name, posicion, ruta, consulta) => ({
  parameters: {
    url: `${PPI}${ruta}`,
    authentication: 'genericCredentialType',
    genericAuthType: 'httpCustomAuth',
    sendQuery: true,
    queryParameters: { parameters: consulta },
    sendHeaders: true,
    headerParameters: {
      parameters: [{ name: 'Authorization', value: "=Bearer {{ $('Entrar a PPI').first().json.body.accessToken }}" }],
    },
    options: respuestaCompleta,
  },
  type: 'n8n-nodes-base.httpRequest',
  typeVersion: 4.2,
  position: posicion,
  name,
  // Un error de red no frena a Alpaca: el instrumento queda sin respuesta y la lógica lo avisa (C155).
  onError: SIGUE_SI_FALLA,
  credentials: PPI_CRED,
})

const DECIDIR_CON_LA_RESERVA = `return [{ json: { estado: leerReserva($input.first().json) } }];`

const ELEGIR_LOS_INSTRUMENTOS = `return instrumentosAPedir($input.all().map((i) => i.json)).map((json) => ({ json }));`

const ARMAR_EL_PEDIDO_A_ALPACA = `return [{ json: pedidoAAlpaca($input.all().map((i) => i.json)) }];`

const ARMAR_LAS_CONSULTAS = `const instrumentos = instrumentosDeMercado($('¿Hay algo para pedir?').all().map((i) => i.json));
return instrumentos.map((i) => ({ json: { instrumento_id: i.id, ...consultaDePpi(i) } }));`

// Cada fuente cuenta solo si se le pidió: un nodo que se salteó no es una
// falla. Si se entró a PPI pero no a pedir precios (el ingreso falló), las
// respuestas quedan vacías y la falla la dice el ingreso.
const ARMAR_LOS_PRECIOS_DE_MERCADO = `${HOY}
const instrumentos = $('¿Hay algo para pedir?').all().map((i) => i.json);
const respuestasDePpi = () => {
  if (!$('Pedir el precio').isExecuted) return [];
  const consultas = $('Armar las consultas').all().map((i) => i.json);
  const busquedas = $('Buscar la especie').all().map((i) => i.json);
  const actuales = $('Pedir el precio').all().map((i) => i.json);
  return consultas.map((c, n) => respuestaDePpi(c.instrumento_id, busquedas[n], actuales[n]));
};
const ppi = $('Entrar a PPI').isExecuted ? { login: $('Entrar a PPI').first().json, respuestas: respuestasDePpi() } : null;
const usa = $('Pedir a Alpaca').isExecuted ? $('Pedir a Alpaca').first().json : null;
const cripto = $('Pedir la cripto a Alpaca').isExecuted ? $('Pedir la cripto a Alpaca').first().json : null;
const ahora = new Date().toISOString();
return [{ json: armarPrecios({ instrumentos, ppi, usa, cripto, ahora, hoy }) }];`

const ARMAR_EL_MAIL_DE_FALLA_DE_MERCADO = `const { execution } = $('Si el pedido falla').first().json;
const nodo = execution.lastNodeExecuted ?? 'sin dato';
const mensaje = execution.error?.message ?? 'sin dato';
return [{ json: armarMailDeFallaDeMercado(nodo, mensaje) }];`

const salidaDelSwitch = (estado) => ({
  conditions: {
    options: { caseSensitive: true, leftValue: '', typeValidation: 'strict', version: 2 },
    conditions: [{ leftValue: '={{ $json.estado }}', rightValue: estado, operator: { type: 'string', operation: 'equals' } }],
    combinator: 'and',
  },
  renameOutput: true,
  outputKey: estado,
})

const PEDIDO_A_ALPACA = "$('Armar el pedido a Alpaca').first().json"

const pedidoAAlpacaHttp = (name, posicion, ruta, simbolos, extra = []) => ({
  parameters: {
    url: `${ALPACA}${ruta}`,
    authentication: 'genericCredentialType',
    genericAuthType: 'httpCustomAuth',
    sendQuery: true,
    queryParameters: { parameters: [{ name: 'symbols', value: `={{ ${PEDIDO_A_ALPACA}.${simbolos} }}` }, ...extra] },
    options: respuestaCompleta,
  },
  type: 'n8n-nodes-base.httpRequest',
  typeVersion: 4.2,
  position: posicion,
  name,
  executeOnce: true,
  onError: SIGUE_SI_FALLA,
  credentials: ALPACA_CRED,
})

const unirSalidas = (...salidas) => ({ main: salidas.map((nombres) => nombres.map((node) => ({ node, type: 'main', index: 0 }))) })

export function armarFlujoDeMercado() {
  const nodes = [
    {
      parameters: { httpMethod: 'POST', path: 'lemonhouse-precios', responseMode: 'responseNode', options: {} },
      type: 'n8n-nodes-base.webhook',
      typeVersion: 2,
      position: [0, 0],
      name: WEBHOOK,
      webhookId: 'lemonhouse-precios',
    },
    {
      // La base decide con la sesión de quien abrió la app: si no es del
      // grupo, o si alguien pidió hace menos de 20 minutos, no se pide nada.
      parameters: {
        method: 'POST',
        url: '={{ $env.SUPABASE_URL }}/rest/v1/rpc/reservar_pedido_de_precios',
        sendHeaders: true,
        headerParameters: {
          parameters: [
            { name: 'apikey', value: '={{ $env.SUPABASE_CLAVE_PUBLICABLE }}' },
            { name: 'Authorization', value: `={{ $('${WEBHOOK}').first().json.headers.authorization }}` },
          ],
        },
        sendBody: true,
        specifyBody: 'json',
        jsonBody: '{}',
        options: respuestaCompleta,
      },
      type: 'n8n-nodes-base.httpRequest',
      typeVersion: 4.2,
      position: [240, 0],
      name: 'Reservar el pedido',
    },
    codigoDeMercado('Decidir con la reserva', [480, 0], DECIDIR_CON_LA_RESERVA),
    {
      parameters: {
        rules: { values: ['pedir', 'reciente', 'rechazado'].map(salidaDelSwitch) },
        options: {},
      },
      type: 'n8n-nodes-base.switch',
      typeVersion: 3.2,
      position: [720, 0],
      name: '¿Qué dijo la reserva?',
    },
    respuestaAlWebhook('Responder que ya se pidió', [960, 200], '={{ { pedido: false, guardados: 0 } }}'),
    respuestaAlWebhook('Responder que no puede', [960, 400], '={{ { pedido: false, guardados: 0 } }}', 401),
    {
      parameters: {
        operation: 'executeQuery',
        query:
          'select id, tipo, ticker, moneda, codigo_cafci, clave, ultima_fecha::text as ultima_fecha, precio_cada, mercado from public.instrumentos_a_cotizar()',
        options: {},
      },
      type: 'n8n-nodes-base.postgres',
      typeVersion: 2.5,
      position: [960, 0],
      name: 'Pedir los instrumentos',
      credentials: BASE,
      // Sin filas, n8n no pasaría ningún dato y el webhook se quedaría sin respuesta.
      alwaysOutputData: true,
    },
    { ...codigoDeMercado('Elegir los instrumentos', [1200, 0], ELEGIR_LOS_INSTRUMENTOS), alwaysOutputData: true },
    si('¿Hay algo para pedir?', [1440, 0], 'hay-instrumentos', '={{ Boolean($json.id) }}'),
    respuestaAlWebhook('Responder sin nada para pedir', [1680, 200], '={{ { pedido: true, guardados: 0 } }}'),
    codigoDeMercado('Armar el pedido a Alpaca', [1680, 0], ARMAR_EL_PEDIDO_A_ALPACA),
    si('¿Hay algo de USA?', [1920, 0], 'hay-usa', `={{ ${PEDIDO_A_ALPACA}.simbolos !== '' }}`),
    pedidoAAlpacaHttp('Pedir a Alpaca', [2160, -200], '/v2/stocks/snapshots', 'simbolos', [{ name: 'feed', value: 'delayed_sip' }]),
    si('¿Hay cripto?', [2400, 0], 'hay-cripto', `={{ ${PEDIDO_A_ALPACA}.pares !== '' }}`),
    pedidoAAlpacaHttp('Pedir la cripto a Alpaca', [2640, -200], '/v1beta3/crypto/us/snapshots', 'pares'),
    si('¿Hay algo de Argentina?', [2880, 0], 'hay-argentina', `={{ ${PEDIDO_A_ALPACA}.hayArgentina === true }}`),
    {
      parameters: {
        method: 'POST',
        url: `${PPI}/Account/LoginApi`,
        authentication: 'genericCredentialType',
        genericAuthType: 'httpCustomAuth',
        options: respuestaCompleta,
      },
      type: 'n8n-nodes-base.httpRequest',
      typeVersion: 4.2,
      position: [3120, -200],
      name: 'Entrar a PPI',
      executeOnce: true,
      onError: SIGUE_SI_FALLA,
      credentials: PPI_CRED,
    },
    si('¿Entró a PPI?', [3360, -200], 'entro-a-ppi', '={{ $json.statusCode === 200 }}'),
    codigoDeMercado('Armar las consultas', [3600, -200], ARMAR_LAS_CONSULTAS),
    pedidoAPpi('Buscar la especie', [3840, -200], '/MarketData/SearchInstrument', [
      { name: 'ticker', value: '={{ $json.ticker }}' },
      { name: 'type', value: '={{ $json.type }}' },
    ]),
    pedidoAPpi('Pedir el precio', [4080, -200], '/MarketData/Current', [
      { name: 'ticker', value: "={{ $('Armar las consultas').item.json.ticker }}" },
      { name: 'type', value: "={{ $('Armar las consultas').item.json.type }}" },
      { name: 'settlement', value: "={{ $('Armar las consultas').item.json.settlement }}" },
    ]),
    codigoDeMercado('Armar los precios', [4320, 0], ARMAR_LOS_PRECIOS_DE_MERCADO),
    {
      parameters: {
        operation: 'executeQuery',
        query: 'select guardados, salteados from public.guardar_precios($1::jsonb)',
        options: { queryReplacement: '={{ [JSON.stringify($json.precios)] }}' },
      },
      type: 'n8n-nodes-base.postgres',
      typeVersion: 2.5,
      position: [4560, 0],
      name: 'Guardar los precios',
      credentials: BASE,
    },
    respuestaAlWebhook('Responder con lo guardado', [4800, 0], '={{ { pedido: true, guardados: $json.guardados } }}'),
    si('¿Hay algo que avisar?', [5040, 0], 'hay-mail', "={{ $('Armar los precios').first().json.mail !== null }}"),
    reservarElAviso('Reservar el aviso del día', [5280, 0]),
    si('¿Es el primer aviso del día?', [5520, 0], 'primer-aviso', '={{ $json.primero === true }}'),
    nodoDeCorreo('Mandar el aviso', [5760, 0], "$('Armar los precios').first().json.mail"),
    // Una fuente que no respondió: su aviso, con su propio tope por día, aparte del de falla del flujo.
    si('¿Alguna fuente falló?', [5040, 240], 'fuente-fallo', "={{ $('Armar los precios').first().json.mailDeFalla !== null }}"),
    reservarElAviso('Reservar el aviso de falla de las fuentes', [5280, 240], 'reservar_aviso_de_fuente_del_dia'),
    si('¿Es el primer aviso de falla de las fuentes?', [5520, 240], 'primer-aviso-de-falla-de-fuentes', '={{ $json.primero === true }}'),
    nodoDeCorreo('Mandar el aviso de falla de las fuentes', [5760, 240], "$('Armar los precios').first().json.mailDeFalla"),
    {
      parameters: {},
      type: 'n8n-nodes-base.errorTrigger',
      typeVersion: 1,
      position: [0, 640],
      name: 'Si el pedido falla',
    },
    // La falla tiene su propio tope por día: un aviso de problemas no la tapa.
    reservarElAviso('Reservar el aviso de la falla', [240, 640], 'reservar_aviso_de_falla_del_dia'),
    si('¿Es el primer aviso de falla del día?', [480, 640], 'primer-aviso-de-falla', '={{ $json.primero === true }}'),
    codigoDeMercado('Armar el mail de falla', [720, 640], ARMAR_EL_MAIL_DE_FALLA_DE_MERCADO),
    nodoDeCorreo('Mandar el aviso de falla', [960, 640], '$json'),
  ]

  const connections = {
    [WEBHOOK]: unir('Reservar el pedido'),
    'Reservar el pedido': unir('Decidir con la reserva'),
    'Decidir con la reserva': unir('¿Qué dijo la reserva?'),
    '¿Qué dijo la reserva?': unirSalidas(['Pedir los instrumentos'], ['Responder que ya se pidió'], ['Responder que no puede']),
    'Pedir los instrumentos': unir('Elegir los instrumentos'),
    'Elegir los instrumentos': unir('¿Hay algo para pedir?'),
    '¿Hay algo para pedir?': unirSalidas(['Armar el pedido a Alpaca'], ['Responder sin nada para pedir']),
    'Armar el pedido a Alpaca': unir('¿Hay algo de USA?'),
    '¿Hay algo de USA?': unirSalidas(['Pedir a Alpaca'], ['¿Hay cripto?']),
    'Pedir a Alpaca': unir('¿Hay cripto?'),
    '¿Hay cripto?': unirSalidas(['Pedir la cripto a Alpaca'], ['¿Hay algo de Argentina?']),
    'Pedir la cripto a Alpaca': unir('¿Hay algo de Argentina?'),
    '¿Hay algo de Argentina?': unirSalidas(['Entrar a PPI'], ['Armar los precios']),
    'Entrar a PPI': unir('¿Entró a PPI?'),
    '¿Entró a PPI?': unirSalidas(['Armar las consultas'], ['Armar los precios']),
    'Armar las consultas': unir('Buscar la especie'),
    'Buscar la especie': unir('Pedir el precio'),
    'Pedir el precio': unir('Armar los precios'),
    'Armar los precios': unir('Guardar los precios'),
    'Guardar los precios': unir('Responder con lo guardado'),
    'Responder con lo guardado': unirSalidas(['¿Hay algo que avisar?', '¿Alguna fuente falló?']),
    '¿Hay algo que avisar?': unir('Reservar el aviso del día'),
    'Reservar el aviso del día': unir('¿Es el primer aviso del día?'),
    '¿Es el primer aviso del día?': unir('Mandar el aviso'),
    '¿Alguna fuente falló?': unir('Reservar el aviso de falla de las fuentes'),
    'Reservar el aviso de falla de las fuentes': unir('¿Es el primer aviso de falla de las fuentes?'),
    '¿Es el primer aviso de falla de las fuentes?': unir('Mandar el aviso de falla de las fuentes'),
    'Si el pedido falla': unir('Reservar el aviso de la falla'),
    'Reservar el aviso de la falla': unir('¿Es el primer aviso de falla del día?'),
    '¿Es el primer aviso de falla del día?': unir('Armar el mail de falla'),
    'Armar el mail de falla': unir('Mandar el aviso de falla'),
  }

  return {
    name: 'Precios de mercado al abrir la app',
    nodes,
    connections,
    active: false,
    // Las ejecuciones que salen bien no se guardan: llevan el token de sesión de
    // quien abrió la app en los encabezados del webhook. Las que fallan sí, para
    // ver qué pasó; el token vence en una hora.
    settings: { executionOrder: 'v1', timezone: ZONA, saveDataSuccessExecution: 'none', saveDataErrorExecution: 'all' },
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  writeFileSync(ARCHIVO_DEL_FLUJO, `${JSON.stringify(armarFlujo(), null, 2)}\n`)
  console.log(`Escribí ${ARCHIVO_DEL_FLUJO}`)
  writeFileSync(ARCHIVO_DEL_FLUJO_DE_MERCADO, `${JSON.stringify(armarFlujoDeMercado(), null, 2)}\n`)
  console.log(`Escribí ${ARCHIVO_DEL_FLUJO_DE_MERCADO}`)
}
