// T7 (precio de acciones, CEDEARs y ONs). El ejemplo de Nginx publica
// /api/precios del mismo sitio de la app hacia el webhook de n8n. Así la app
// solo habla con su propio sitio y con Supabase: la CSP no cambia (C157) y n8n
// no necesita CORS. Solo acepta POST, con un límite de pedidos.
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const conf = readFileSync('docs/nginx-ejemplo.conf', 'utf8').replace(/\r\n/g, '\n')

/** El bloque de una location, de la llave que abre a la que cierra. */
function bloque(cabecera: string): string {
  const inicio = conf.indexOf(cabecera)
  if (inicio < 0) throw new Error(`No está "${cabecera}"`)
  let profundidad = 0
  for (let i = conf.indexOf('{', inicio); i < conf.length; i++) {
    if (conf[i] === '{') profundidad++
    if (conf[i] === '}' && --profundidad === 0) return conf.slice(inicio, i + 1)
  }
  throw new Error(`"${cabecera}" no cierra`)
}

const sinComentarios = (texto: string) => texto.replace(/#.*$/gm, '')

describe('/api/precios en el ejemplo de Nginx', () => {
  const api = sinComentarios(bloque('location = /api/precios'))

  it('pasa el pedido al webhook de n8n por la red interna, con un marcador en vez de la dirección (regla 6)', () => {
    expect(api).toMatch(/proxy_pass\s+DIRECCION-INTERNA-DEL-WEBHOOK;/)
    expect(conf).toContain('webhook/lemonhouse-precios')
  })

  it('acepta solo POST', () => {
    expect(api).toMatch(/limit_except\s+POST\s*\{\s*deny\s+all;\s*\}/)
  })

  it('limita los pedidos por minuto y el tamaño del cuerpo', () => {
    expect(sinComentarios(conf)).toMatch(/limit_req_zone\s+\$binary_remote_addr\s+zone=lemonhouse_precios:\S+\s+rate=\d+r\/m;/)
    expect(api).toMatch(/limit_req\s+zone=lemonhouse_precios/)
    expect(api).toMatch(/client_max_body_size\s+1k;/)
  })

  it('pasa la sesión (Authorization) y no las cookies (C158)', () => {
    expect(api).toMatch(/proxy_set_header\s+Authorization\s+\$http_authorization;/)
    expect(api).toMatch(/proxy_set_header\s+Cookie\s+"";/)
  })

  it('no agrega encabezados: si lo hiciera, dejaría de mandar los de seguridad del sitio', () => {
    expect(api).not.toMatch(/add_header/)
  })
})

describe('el worker de pdf.js, que lee los resúmenes de tarjeta (C178)', () => {
  // Vite lo publica como assets/pdf.worker.min-HASH.mjs. Nginx no conoce la
  // extensión y lo manda como application/octet-stream: el navegador no
  // ejecuta un worker que no viene como JavaScript, y ningún resumen se lee.
  it('assets/ manda los .mjs como JavaScript', () => {
    const assets = sinComentarios(bloque('location /assets/'))
    expect(assets).toMatch(/location\s+~\s+\\\.mjs\$\s*\{/)
    const mjs = sinComentarios(bloque('location ~ \\.mjs$'))
    expect(mjs).toMatch(/types\s*\{\s*application\/javascript\s+mjs;\s*\}/)
  })

  it('no agrega encabezados: si lo hiciera, dejaría de mandar los de seguridad del sitio', () => {
    expect(sinComentarios(bloque('location /assets/'))).not.toMatch(/add_header/)
  })
})

describe('la CSP no cambia (C157)', () => {
  it('la app solo habla con su propio sitio y con su proyecto de Supabase', () => {
    const csp = /Content-Security-Policy "([^"]+)"/.exec(conf)?.[1] ?? ''
    expect(csp).toContain("connect-src 'self' https://TU-PROYECTO.supabase.co;")
    expect(csp).not.toMatch(/portfoliopersonal|n8n/)
  })
})
