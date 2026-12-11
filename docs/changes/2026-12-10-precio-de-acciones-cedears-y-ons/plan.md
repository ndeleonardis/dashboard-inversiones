# Plan del cambio: precio de las acciones, los CEDEARs y las ONs

> Cambio sobre la v1. Fecha 2026-12-11. Implementa la spec `docs/changes/2026-12-10-precio-de-acciones-cedears-y-ons/spec.md`. La spec dice qué se construye. Este plan dice cómo, con qué herramientas y en qué orden.
>
> Aprobado el 2026-12-11. Implementado (T1 a T10), probado contra PPI real y en el sitio publicado, y cerrado el mismo día con la fusión en la spec principal.

## 1. Objetivo

Que al abrir la app, como mucho una vez cada 20 minutos, las acciones, los CEDEARs y las ONs del grupo reciban su último precio de la API de PPI, sin que las claves de PPI salgan nunca del servidor, y que un mail por día avise si algo falló.

## 2. Contexto del problema

La tabla `precio`, `guardar_precios` y el valor actual ya existen, y los FCI ya llegan solos cada noche. Las acciones, los CEDEARs y las ONs siguen en "Sin precio". Open BYMA Data solo responde a pedidos que se disfrazan de navegador, así que la fuente es la API de PPI, con claves de una cuenta que casi no se usa. El precio importa al abrir la app, no cada 20 minutos.

## 3. Spec de referencia

`docs/changes/2026-12-10-precio-de-acciones-cedears-y-ons/spec.md`, aprobada el 2026-12-11.

## 4. Código existente

- **Se reusa.**
  - `precio`, el rol `carga_precios` y `guardar_precios(jsonb)`. Ya compara la clave con el ticker para todo lo que no es FCI, saltea la moneda que no coincide, pisa la fila del mismo día y rechaza fechas futuras.
  - `instrumentos_a_cotizar()`.
  - `es_miembro()`.
  - El patrón de los FCI: la lógica en un archivo de funciones puras que Vitest prueba, y el JSON del flujo armado por `scripts/flujo.mjs` con esa lógica pegada en los nodos de código.
  - La credencial de correo, `MAIL_AVISOS` y `MAIL_DE` de n8n.
  - `ProveedorDeSesion`, que ya sabe cuándo la base confirmó que quien entró es miembro.
  - React Query (`invalidateQueries`).
  - El repositorio falso y `crear-base.ts` con PGlite.
  - `scripts/guardas.ts`, que ya recorre todo archivo versionado.
- **Se toca.**
  - `instrumentos_a_cotizar()`, que suma `precio_cada`.
  - `scripts/flujo.mjs`, que pasa a armar los dos flujos.
  - `src/datos/repositorio.ts`, `tests/interfaz/repositorio-falso.ts` y `src/datos/tipos-base.ts`.
  - `src/acceso/Sesion.tsx`.
  - `docs/nginx-ejemplo.conf`, `docs/levantar-una-copia.md`, `docs/modelo-de-datos.md` y `PRD.md` (sección 5).
- **Nuevo.**
  - Una migración: la tabla `pedido_de_precios` y dos funciones.
  - `n8n/logica-mercado.js`.
  - `n8n/precios-mercado.json`.
  - Sus tests en `tests/n8n/`.
  - Un test de base, `tests/base/pedido-de-precios.test.ts`.
- **Fuera del repo.**
  - La API de PPI y la cuenta de Noelia.
  - La instancia de n8n y el Nginx de la VM.
- **No se toca.**
  - El flujo de los FCI, `n8n/logica.js` y `n8n/precios-fci.json`. Un test comprueba que el JSON de los FCI sigue igual.
  - La CSP.
  - `operacion` y el cálculo del valor.

## 5. Stack y arquitectura

Los tests siguen en **Vitest**, en cuatro grupos:
- `tests/base/` con PGlite;
- `src/` con jsdom;
- `tests/n8n/` para la lógica y el flujo;
- `tests/repo/`.

Se corren desde PowerShell, porque desde Git Bash Vitest falla con la mayúscula de `C:`.

| Decisión | Alternativa descartada y por qué |
|---|---|
| **n8n atiende el pedido al abrir la app**, con un flujo nuevo que empieza en un Webhook. Reusa el login de `carga_precios`, el correo y el patrón de lógica con tests de los FCI | Una función de Supabase (Edge Function). Suma otro entorno (Deno) sin tests en el repo y un proveedor de correo nuevo. Además, para escribir precios necesitaría la clave de servicio, que saltea todo el RLS |
| **La app llama a `/api/precios` en su propio dominio, y Nginx lo pasa al webhook de n8n por la red interna.** El PRD ya preveía publicar `/api` desde Nginx. La CSP (`connect-src 'self'`) no cambia y n8n no necesita CORS | Llamar directo a la dirección pública de n8n. Obliga a poner el dominio de n8n en la CSP y a configurar CORS en n8n, y el dominio quedaría en el código (regla 6) |
| **La base decide quién puede pedir y cada cuánto.** `reservar_pedido_de_precios()` es `security definer`, la ejecutan solo los usuarios con sesión, falla si quien llama no es miembro (C158) y devuelve `true` solo si el último pedido fue hace más de 20 minutos. En ese mismo `update` anota el pedido nuevo, así que dos aperturas a la vez dan un solo `true` (C149). n8n la llama por la API REST de Supabase con el token de quien abrió la app, que le reenvía Nginx. n8n no necesita el secreto de los tokens de Supabase | Validar el token en n8n. Necesita el secreto de firma del proyecto, otro secreto más en otro lugar |
| **El límite de 20 minutos se guarda en la base**, en una tabla de una sola fila (`pedido_de_precios`), con RLS, que solo escriben sus funciones. Los miembros la leen, como todo en la copia (lo exige `acceso.test.ts`) | Guardarlo en n8n (static data). No se puede probar con Vitest, y se pierde si se reimporta el flujo |
| **Un mail por día como mucho**, con `reservar_aviso_del_dia()`, que ejecuta solo `carga_precios`, en la misma tabla. Lo usan el mail de problemas y el de falla (C156) | Mandar un mail por apertura. Con varias aperturas por día se volvería ruido |
| **Login a PPI en cada pedido**, sin guardar tokens. Los pedidos están separados por 20 minutos o más, así que renovar no ahorra nada. Resuelve la pregunta abierta sobre la duración del token: no hace falta saberla | Guardar el token de renovación. Pide estado persistente en n8n y no tiene ventaja con esta frecuencia |
| **Por cada instrumento, dos consultas a PPI.** `MarketData/SearchInstrument` confirma que la especie existe con ese ticker exacto y dice su moneda (C151), y `MarketData/Current` trae el precio y su fecha y hora. El precio actual no trae la moneda, así que sin la búsqueda no habría cómo cumplir la regla 2 | Deducir la moneda del sufijo del ticker (`D`, `C`). Falla con tickers que terminan en esas letras sin serlo, y la spec pide que la fuente lo confirme |
| **Liquidación a 24 horas (`A-24HS`)** para todos los instrumentos. Es el plazo normal de BYMA desde 2024 y el más líquido. Resuelve la pregunta abierta | Inmediata. Opera menos y puede dar precios menos representativos |
| **La fecha del precio es la del día argentino de la fecha y hora que devuelve PPI**, convertida con `Intl` y la zona `America/Argentina/Buenos_Aires` explícita. Así no depende de la zona del contenedor (C153) | Cortar el texto ISO con `slice(0, 10)`. Toma el día UTC, que después de las 21 en Argentina ya es el siguiente |
| **`instrumentos_a_cotizar()` suma `precio_cada`** del tipo de instrumento: 100 para la ON y 1 para el resto (C152). La regla sigue en un solo lugar, la tabla `tipo_instrumento` | Una constante en `logica-mercado.js`. Repite un dato que ya está en la base |
| **La app pide sin esperar** (C150). Cuando la base confirma que quien entró es miembro, `Sesion.tsx` dispara un pedido por cada apertura de la app, no por pantalla, sin bloquear nada. Si la respuesta dice que se guardaron precios, invalida las consultas y la pantalla se actualiza sola | Esperar el pedido antes de mostrar Inversiones. Con PPI lento, la app se sentiría trabada |
| **Cualquier falla del pedido se ignora en la app** (C155). El repositorio devuelve `null` ante un error de red, un 404 (una copia sin n8n o el servidor de desarrollo), un 500, una respuesta que no es el JSON esperado o un tiempo de espera de 60 segundos. El aviso llega por mail | Mostrar un error en la app. La spec dejó los avisos dentro de la app fuera de alcance, y el precio guardado sigue sirviendo |
| **Lo que se le pide a PPI está limitado por una lista en el test del flujo**: el JSON solo puede tener `Account/LoginApi`, `MarketData/SearchInstrument` y `MarketData/Current` (C159) | Confiar en que nadie agregue otro nodo. C159 quedaría sin guarda |
| **Credenciales y datos de la copia por nombre**, como en los FCI. La credencial de n8n "PPI claves de API" es de tipo Custom Auth, con los cuatro encabezados que pide el login de PPI. `SUPABASE_URL` y `SUPABASE_CLAVE_PUBLICABLE` son variables de entorno de n8n | Ponerlas en el JSON. Son secretos o datos de la copia (reglas 6 y 7) |

## 6. Guardas de la constitución

| Regla | Guarda | Tareas |
|---|---|---|
| 1. Español | Los motivos del mail salen en palabras, y un test lo exige ("PPI no encontró la especie YCA6O"). `mensajes.test.ts` sigue corriendo | T3 |
| 2. Pesos y dólares | Dos guardas. Lógica: un precio cuya especie está en otra moneda, o en una que PPI no informa, no entra en la lista a guardar. Base: la clave foránea doble de `precio` rechaza la moneda que no es la del instrumento, y `guardar_precios` la saltea | T2, T3 |
| 3. Datos reales solo en la base | Los tests usan tickers públicos de mercado y precios inventados. `guardas.test.ts` recorre el JSON nuevo y los documentos | T4, T7 |
| 4. Operación con cuenta | No cambia: el cambio no toca operaciones | — |
| 5. Sin precio no es cero | Lógica: un precio ausente, cero o negativo nunca se convierte en precio, pasa a problemas. Base: `precio_valor_positivo`. App: si el pedido falla no cambia nada de lo que se ve (C155) | T3, T6 |
| 6. Nada del grupo en el código | La app llama a una ruta relativa (`/api/precios`). La URL de Supabase, la clave publicable, el destinatario y las claves de PPI son variables o credenciales de n8n por nombre. El ejemplo de Nginx lleva marcadores. `sin-datos-del-grupo.test.ts` sigue corriendo | T4, T5, T7 |
| 7. Secretos solo en `.env` | Las claves de PPI viven solo en una credencial de n8n. Tres tests lo cubren: el JSON del flujo no lleva valores de encabezados de PPI, `src/` y `.env.example` no nombran nada de PPI, y la guarda de secretos recorre todo | T4, T7 |

## 7. Lista de tareas

Cada tarea sigue el ciclo de `CLAUDE.md`: test que falla, código, suite completa en verde y un commit con el id de la tarea.

### Fase 1. Base

**T1. Reservar el pedido y el aviso del día, y `precio_cada` en la lista a cotizar.** Migración nueva.
- Tabla `pedido_de_precios`, de una sola fila (`id boolean primary key default true check (id)`), con `pedido_en timestamptz` y `avisado_el date`. Tiene RLS y autoría. Los miembros la leen, porque la guarda de acceso exige que un miembro vea todas las tablas; nadie la escribe directo. Ajustado al implementar T1.
- `reservar_pedido_de_precios() returns boolean`:
  - es `security definer`;
  - la ejecuta solo `authenticated`;
  - si quien llama no es miembro, falla con un error propio;
  - si no, hace un `update ... where pedido_en is null or pedido_en < now() - interval '20 minutes' returning`.
- `reservar_aviso_del_dia() returns boolean`: la ejecuta solo `carga_precios`, y devuelve `true` una vez por día (día argentino).
- `instrumentos_a_cotizar()` suma `precio_cada`. Se borra y se vuelve a crear, porque cambian sus columnas.
- **Test.** `tests/base/pedido-de-precios.test.ts`:
  - la primera reserva devuelve `true` y la segunda, enseguida, `false` (**C149**);
  - con `pedido_en` corrido 21 minutos atrás vuelve a dar `true` (**C148**);
  - un usuario con sesión que no es miembro recibe error, y el anónimo y `carga_precios` no pueden ejecutarla (**C158**);
  - `reservar_aviso_del_dia` da `true` una vez y `false` el mismo día, y solo la ejecuta `carga_precios` (**C156**);
  - nadie escribe la tabla directo; un miembro la lee y quien no es del grupo no ve nada.
- **Test.** `tests/base/instrumentos-a-cotizar.test.ts`: una ON trae `precio_cada` 100 y una acción 1 (**C152**). Sigue sin cantidades ni personas.
- **Depende de** nada.

**T2. `guardar_precios` con acciones, CEDEARs y ONs.** Sin código nuevo si el test pasa: fija con tests lo que el flujo va a usar.
- **Test.** `tests/base/precio.test.ts`:
  - un precio de `AAPLD` en USD con clave `AAPLD` se guarda;
  - el mismo con moneda ARS se saltea y los demás se guardan (**C151**, la mitad de la base);
  - un segundo precio del mismo día pisa al primero y deja una sola fila, y la fila del día anterior no cambia (**C154**);
  - una ON con `cada` 100 da el valor de C36 en `posicion` (**C152**).
- **Depende de** nada.

### Fase 2. Lógica y flujo

**T3. `n8n/logica-mercado.js`.** Funciones puras, en el mismo estilo que `logica.js`.
- `instrumentosDeMercado(instrumentos)`: solo `ACCION`, `CEDEAR` y `ON`.
- `consultaDePpi(instrumento)`: `{ ticker, type, settlement }`, con los tipos de PPI (`ACCIONES`, `CEDEARS`, `ON`) y `A-24HS`.
- `monedaDePpi(texto)`: `'ARS'`, `'USD'` o `null` si no la reconoce. Los textos exactos se confirman en T8.
- `fechaDelPrecio(fechaYHora)`: el día argentino.
- `armarPreciosDeMercado(instrumentos, busquedas, actuales)`:
  - devuelve `{ precios, problemas }`;
  - un precio lleva `instrumento_id`, `fecha`, `valor`, `cada` (de `precio_cada`), `moneda`, `fuente: 'PPI'` y `clave` (el ticker).
  - entra solo si la búsqueda encontró el ticker exacto en la moneda del instrumento y el precio es mayor que cero.
- `armarMailDeMercado(problemas, hoy)`: `null` si no hay nada que avisar.
- `armarMailDeFallaDeMercado(nodo, mensaje)`.
- **Test.** `tests/n8n/logica-mercado.test.ts`:
  - solo se piden acciones, CEDEARs y ONs: un FCI, un ETF o una cripto no (spec, alcance);
  - la consulta usa el ticker exacto y `A-24HS` (**C151**);
  - la moneda que no coincide, la que no se reconoce o la especie que no se encuentra no entran, y el problema dice el motivo en palabras (**C151, C156**);
  - una ON lleva `cada` 100 (**C152**);
  - un precio con fecha y hora del viernes, consultado el domingo, se guarda con la fecha del viernes (**C153**);
  - 22:30 de Argentina es ese día y no el siguiente (**C153**);
  - un precio cero, negativo o ausente nunca entra (regla 5);
  - sin problemas no hay mail, con problemas el mail nombra cada instrumento (**C156**);
  - el mail de falla dice el paso y el mensaje (**C156**).
- **Depende de** T1.

**T4. `n8n/precios-mercado.json`, armado por `npm run flujo`.** `scripts/flujo.mjs` pasa a armar los dos flujos. El flujo:
1. **Webhook** `POST /webhook/lemonhouse-precios`, que responde desde un nodo de respuesta.
2. **Reservar el pedido.** Un HTTP a `{{$env.SUPABASE_URL}}/rest/v1/rpc/reservar_pedido_de_precios`, con `apikey` = `{{$env.SUPABASE_CLAVE_PUBLICABLE}}` y el `Authorization` que llegó al webhook.
   - Si da error, se responde 401.
   - Si da `false`, se responde `{ pedido: false }`.
3. **Pedir los instrumentos**, con `carga_precios`.
4. **Armar las consultas.**
5. **Login a PPI**, con la credencial "PPI claves de API".
6. **SearchInstrument y Current** por instrumento, con el token del login.
7. **Armar los precios.**
8. **`guardar_precios`.**
9. **Responder** `{ pedido: true, guardados }`.
10. **Avisar.** Si hay mail, `reservar_aviso_del_dia()` y, si da `true`, se envía.

Un Error Trigger del mismo flujo hace lo mismo con el mail de falla.
- **Test.** `tests/n8n/flujo.test.ts`:
  - el JSON versionado es igual a lo que arma el script, y sus nodos de código llevan `logica-mercado.js`;
  - `precios-fci.json` no cambió;
  - el primer nodo después del Webhook es la reserva, y ningún camino llega a PPI sin pasar por ella (**C149, C158**);
  - las únicas direcciones de PPI son `Account/LoginApi`, `MarketData/SearchInstrument` y `MarketData/Current` (**C159**);
  - ningún nodo lleva claves, tokens, la URL de Supabase ni direcciones de mail (**C157**, reglas 6 y 7);
  - el login usa la credencial "PPI claves de API" por nombre;
  - la respuesta se manda después de `guardar_precios` (**C148**);
  - el Error Trigger llega al mail pasando por `reservar_aviso_del_dia` (**C156**).
  - `guardas.test.ts` sigue pasando.
- **Depende de** T1 y T3.

### Fase 3. App

**T5. `pedirPreciosDeMercado()` en el repositorio.** En `repositorio.ts` es un `fetch('/api/precios', { method: 'POST' })` con `Authorization: Bearer` y el token de la sesión de Supabase, y un tiempo de espera de 60 segundos. Devuelve `{ pedido, guardados }` o `null`, y nunca lanza un error. El repositorio falso lo implementa con una respuesta configurable.
- **Test.** `src/datos/repositorio.test.ts`, con `fetch` simulado:
  - manda el token de la sesión y nada más: ninguna clave de PPI (**C157**);
  - sin sesión no llama (**C158**, la mitad de la app);
  - un 404, un 500, un error de red, una respuesta HTML (el servidor de desarrollo) o el tiempo de espera vencido dan `null` sin lanzar (**C155**);
  - una respuesta válida devuelve los números.
- **Depende de** nada.

**T6. El pedido al abrir la app.** En `Sesion.tsx`, cuando la base confirma que quien entró es miembro, se llama una vez a `pedirPreciosDeMercado()` sin esperarlo. Si vuelve con `guardados > 0`, invalida las consultas.
- **Test.** `src/acceso/precios-al-abrir.test.tsx`, con la app de `tests/interfaz/abrir-app.tsx` y el repositorio falso:
  - con el pedido todavía sin responder, Inversiones ya muestra los precios guardados (**C150**);
  - cuando responde con precios nuevos, la pantalla muestra el valor nuevo sin recargar (**C148**);
  - si el pedido falla, se ve lo mismo que antes y no aparece ningún error (**C155**);
  - navegar entre pantallas no vuelve a pedir: es una vez por apertura (**C149**, la mitad de la app);
  - quien no es miembro o no entró no dispara el pedido (**C158**).
- **Depende de** T5.

### Fase 4. Servidor y documentos

**T7. Nginx, guía, modelo y PRD.**
- `docs/nginx-ejemplo.conf`:
  - suma `location = /api/precios`, que pasa a `http://127.0.0.1:PUERTO-DE-N8N/RUTA-DE-N8N/webhook/lemonhouse-precios` con el `Authorization`;
  - acepta solo `POST`, con un cuerpo chico y un límite de pedidos por minuto;
  - no agrega encabezados, para no perder los de seguridad.
- `docs/levantar-una-copia.md` suma el paso 14:
  - activar la API en PPI y aceptar los términos;
  - crear la credencial "PPI claves de API";
  - cargar `SUPABASE_URL` y `SUPABASE_CLAVE_PUBLICABLE` en n8n;
  - importar y activar el flujo;
  - sumar la `location` en Nginx;
  - qué hacer con cada mail;
  - cómo anular las claves en PPI si se sospecha una filtración.
- `docs/modelo-de-datos.md` suma `pedido_de_precios`.
- `PRD.md`, sección 5:
  - las acciones argentinas, los CEDEARs y las ONs pasan a PPI, con claves de cada copia;
  - ETF y cripto quedan como estaban.
- **Test.** `tests/repo/publicacion.test.ts`:
  - el ejemplo de Nginx tiene la `location` de `/api/precios`, solo `POST`, sin `add_header` adentro;
  - la CSP sigue con `connect-src 'self'` y el proyecto de Supabase, sin otro dominio (**C157, C158**).
- **Test.** `tests/repo/guardas.test.ts`: ni `src/` ni `.env.example` nombran claves de PPI (`ApiKey`, `ApiSecret`), y las guardas recorren los documentos nuevos (reglas 6 y 7).
- **Depende de** T4.

### Fase 5. Con PPI real

Los pasos que tocan la cuenta de PPI, n8n o el servidor los corre Noelia, con la guía en la mano. Las claves nunca pasan por el chat.

**T8. Probar contra PPI antes de activar.**
- Noelia activa la API en PPI, genera las claves y las carga en la credencial de n8n.
- Con el flujo importado y desactivado, se corre una vez desde n8n con una acción en pesos, un CEDEAR en dólares (`…D`) y una ON.
- Se anota qué texto de moneda devuelve `SearchInstrument` y se ajusta `monedaDePpi`, con su test.
- Se confirma que `Current` trae fecha y hora, y se mira una ON amortizada para la pregunta del valor nominal residual.
- Se prueba si el sandbox sirve. Si sirve, queda en la guía como forma de probar.
- Lo que cambie respecto del plan se resuelve con Noelia y se corrige en el mismo commit.
- **Depende de** T4 y T7.

**T9. Subir al real y activar.**
- `npm run db:subir:produccion` (lo corre Noelia).
- Cargar las dos variables en n8n y activar el flujo.
- Sumar la `location` en el Nginx de la VM, con `sudo nginx -t` antes del `reload` (lo corre Noelia).
- `npm run publicar` (lo corre Noelia).
- Abrir la app en horario de mercado y comparar un valor con el que muestra PPI (las dos señales de éxito).
- **Depende de** T1 a T8.

### Fase 6. Revisión de código (2026-12-11)

Salieron del `/code-review` y se resolvieron con Noelia.

**T10. Arreglos de la revisión.**
- Migración `20261211110000_aviso_de_falla`: columna `falla_avisada_el` y `reservar_aviso_de_falla_del_dia()`, así el aviso de falla tiene su propio tope (C156 modificado).
- El flujo no guarda las ejecuciones que salen bien (`saveDataSuccessExecution: 'none'`), porque llevan el token de sesión en los encabezados del webhook; las fallidas sí.
- "Pedir los instrumentos" lleva `alwaysOutputData`, así una copia sin instrumentos igual recibe respuesta.
- El mail de falla dice que se reintenta a los 20 minutos, no en la próxima apertura.
- Un precio que redondeado a 8 decimales da cero pasa a problemas.
- Al salir se reinicia la marca de "ya se pidió", así volver a entrar en la misma pestaña pide de nuevo.
- Queda anotado como límite conocido: con unos 40 instrumentos el pedido puede pasar los 60 segundos.
- **Test.** `pedido-de-precios.test.ts` (topes separados), `logica-mercado.test.ts` (texto del mail y precio que da cero), `flujo-mercado.test.ts` (ajustes, aviso de falla y `alwaysOutputData`) y `precios-al-abrir.test.tsx` (salir y volver a entrar).

## 8. Cobertura

| Criterio | Tarea | Test |
|---|---|---|
| C148 | T1, T4, T6 | `pedido-de-precios.test.ts` (la reserva vuelve a dar `true` pasados 20 minutos); `flujo.test.ts` (responde después de guardar); `precios-al-abrir.test.tsx` (el valor nuevo aparece). Con PPI real: T9, en el navegador |
| C149 | T1, T4, T6 | `pedido-de-precios.test.ts` (segunda reserva `false`); `flujo.test.ts` (nada llega a PPI sin reserva); `precios-al-abrir.test.tsx` (una vez por apertura). La simultaneidad real la resuelve el `update` con bloqueo de fila de Postgres. PGlite tiene una sola conexión y no la puede reproducir, así que queda probada por diseño |
| C150 | T6 | `precios-al-abrir.test.tsx` (se ve antes de que responda) |
| C151 | T2, T3 | `precio.test.ts` (moneda distinta salteada); `logica-mercado.test.ts` (ticker exacto, moneda distinta o desconocida, especie inexistente). El texto real de la moneda en PPI se confirma en T8 |
| C152 | T1, T2, T3 | `instrumentos-a-cotizar.test.ts` (`precio_cada` 100); `precio.test.ts` (valor de C36); `logica-mercado.test.ts` (`cada` 100) |
| C153 | T3 | `logica-mercado.test.ts` (viernes consultado el domingo; día argentino). Que PPI dé la fecha y hora del último precio operado se confirma en T8 |
| C154 | T2 | `precio.test.ts` (pisa el mismo día, no toca el anterior) |
| C155 | T5, T6 | `repositorio.test.ts` (toda falla da `null`); `precios-al-abrir.test.tsx` (sin error visible) |
| C156 | T1, T3, T4 | `pedido-de-precios.test.ts` (un aviso por día); `logica-mercado.test.ts` (motivos en palabras, sin problemas no hay mail); `flujo.test.ts` (la falla pasa por el aviso del día). Que el mail llegue: T8, en n8n |
| C157 | T4, T5, T7 | `flujo.test.ts` (sin claves en el JSON); `repositorio.test.ts` (solo el token de la sesión); `guardas.test.ts` (nada de PPI en `src/` ni en `.env.example`); `publicacion.test.ts` (CSP sin cambios) |
| C158 | T1, T4, T5, T6 | `pedido-de-precios.test.ts` (quien no es miembro, el anónimo y `carga_precios` no reservan); `flujo.test.ts` (la reserva va primero); `repositorio.test.ts` y `precios-al-abrir.test.tsx` (sin sesión no se pide) |
| C159 | T4 | `flujo.test.ts` (lista cerrada de direcciones de PPI) |
| C160 (P2) | — | No se construye. No queda impedido: la lógica no depende de quién dispara el flujo, y una corrida al cierre sería otro disparador en el mismo flujo, sin la reserva |
| Modifica "Queda fuera" y la pregunta de las ON amortizadas | T7, T8 | Se fusionan en la spec principal al cerrar el cambio. La pregunta de las ON se responde en T8 |

Lo que no se puede probar sin PPI real (los textos de moneda, la fecha del último operado, el sandbox y el mail que llega) queda en T8 y en `verify-after-changes`.
