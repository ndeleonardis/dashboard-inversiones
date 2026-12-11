# Plan del cambio: precio de las acciones y los ETF de USA, y de la cripto

> Cambio sobre la v1. Fecha 2026-12-11. Implementa la spec `docs/changes/2026-12-11-precio-de-acciones-y-etf-de-usa/spec.md`. La spec dice qué se construye. Este plan dice cómo, con qué herramientas y en qué orden.
>
> Aprobado el 2026-12-11. Implementado (T1 a T11), probado contra Alpaca y PPI reales y en el sitio publicado, y cerrado el mismo día con la fusión en la spec principal.

## 1. Objetivo

Que cada instrumento diga su mercado (Argentina, USA o Cripto), y que al abrir la app, en el mismo pedido que hoy va a PPI, las acciones y los ETF de USA reciban de Alpaca el precio de todo el mercado con 15 minutos de demora, y la cripto su último precio contra el dólar. Las claves de Alpaca nunca salen del servidor, y si una fuente falla la otra guarda igual.

## 2. Contexto del problema

El pedido al abrir la app ya existe para PPI: tiene un tope de 20 minutos, una reserva en la base, mails con tope diario y la ruta `/api/precios`. Las acciones y los ETF de USA y la cripto siguen en "Sin precio". Además, nada distingue una acción argentina en dólares de una de USA, así que hoy `CRM` se le pide a PPI y el mail la nombra como error.

## 3. Spec de referencia

`docs/changes/2026-12-11-precio-de-acciones-y-etf-de-usa/spec.md`, aprobada el 2026-12-11.

## 4. Código existente

- **Se reusa.**
  - El flujo de n8n "Precios de mercado al abrir la app": la reserva, el switch, la respuesta al webhook, los mails y el Error Trigger.
  - `reservar_pedido_de_precios()`, `reservar_aviso_del_dia()` y `reservar_aviso_de_falla_del_dia()`.
  - `guardar_precios(jsonb)`, que ya compara la clave con el ticker, saltea la moneda que no coincide y pisa el mismo día.
  - El trigger `instrumento_borrar_precios`.
  - El patrón de lógica pura en `n8n/logica-mercado.js`, pegada en los nodos por `scripts/flujo.mjs`.
  - En la app, todo el pedido: `/api/precios`, `pedirPreciosDeMercado()` y `Sesion.tsx`. No cambia nada.
  - El catálogo `tipo_instrumento`, como modelo del catálogo nuevo.
- **Se toca.**
  - `instrumento`, que suma `mercado`.
  - El trigger de borrar precios.
  - `guardar_instrumento` y `guardar_operacion_con_instrumento`.
  - `instrumentos_a_cotizar()`.
  - `n8n/logica-mercado.js`, `scripts/flujo.mjs` y `n8n/precios-mercado.json`.
  - `src/pantallas/instrumentos/campos.tsx`, `Instrumentos.tsx` y `Operaciones.tsx`.
  - `src/datos/repositorio.ts`, `tipos-base.ts` y `consultas.ts`, y el repositorio falso.
  - `supabase/seed.sql`.
  - `PRD.md` (sección 5), `docs/modelo-de-datos.md` y `docs/levantar-una-copia.md`.
- **Nuevo.**
  - Dos migraciones: el mercado y las funciones que lo usan.
  - `tests/base/mercado.test.ts`.
- **Fuera del repo.**
  - La cuenta de práctica de Alpaca, que abre Noelia.
  - La credencial nueva en n8n.
- **No se toca.**
  - El flujo de los FCI y `n8n/logica.js`.
  - Nginx y la CSP. Alpaca se llama desde n8n, no desde el navegador.
  - `pedido_de_precios`.

## 5. Stack y arquitectura

Los tests siguen en **Vitest**, con los mismos cuatro grupos: `tests/base/` (PGlite), `src/` (jsdom), `tests/n8n/` y `tests/repo/`. Se corren desde PowerShell.

| Decisión | Alternativa descartada y por qué |
|---|---|
| **El mercado sale de los datos.** Hay un catálogo `mercado` (`ARG` Argentina, `USA` USA, `CRIPTO` Cripto) y una tabla `tipo_mercado (tipo, mercado, por_defecto)` que dice qué mercados admite cada tipo y cuál arranca elegido. `instrumento.mercado` lleva una clave foránea doble `(tipo, mercado)` a esa tabla, así la base rechaza un CEDEAR en USA (C163) | Un `check` con los pares escritos a mano, y la lista repetida en la pantalla. La regla quedaría en dos lugares, y el formulario tendría que saber cuál tipo pregunta mercado |
| **`check (mercado not in ('USA', 'CRIPTO') or moneda = 'USD')`** en `instrumento` (C163, regla 2). El catálogo `mercado` lleva `solo_dolares`, que es lo que lee el formulario, y un test de base comprueba que el `check` y esa columna dicen lo mismo | Controlarlo solo en el formulario. Un cambio desde Instrumentos o desde la base podría saltearlo |
| **El formulario pregunta el mercado solo si el tipo admite más de uno**, según `tipo_mercado`. Hoy son acción y ETF (C161, C162). Con un solo mercado posible, la función de guardar lo pone sola | Escribir en la pantalla "si es acción o ETF". Sería otra copia de la regla |
| **Con un mercado `solo_dolares` (USA o Cripto), la moneda queda en dólares y el campo se deshabilita** (C161, C162) | Dejar elegir y mostrar el error al guardar. Es un paso evitable |
| **El trigger que borra precios suma `mercado`** (C164): `before update of ticker, moneda, mercado` | Un trigger aparte. Sería otra función igual |
| **Lo ya cargado toma el mercado de su tipo en la migración** (C165). Se suma la columna, se llena con `por_defecto` y recién después pasa a `not null` con la clave foránea. Un ETF en pesos queda en Argentina, porque USA en pesos no se permite (C163); la spec ya lo dice. Una cripto en pesos no tiene a dónde ir: la migración se corta con un error que nombra sus tickers, y T10 lo consulta antes de subir (C165) | Que la migración falle con un ETF en pesos: frenaría la subida al real por un dato que tiene arreglo solo. Pasar sola una cripto a dólares: cambiaría la moneda de sus operaciones |
| **Un solo pedido al abrir para las dos fuentes**, en el mismo flujo de n8n, después de la misma reserva (C149 modificado). Alpaca va primero, con un único pedido para todos los tickers. Después sigue PPI como hoy. Al final se arma una sola lista de precios y se hace un solo `guardar_precios` | Un flujo o un webhook aparte para Alpaca. Duplicaría la reserva y el tope, y dos aperturas podrían pedirle dos veces a cada fuente |
| **Las dos fuentes son independientes** (C155 modificado). Los nodos que hablan con Alpaca y con PPI llevan `onError: continueRegularOutput`, además de `neverError` en la respuesta. Una clave mala, una credencial que falta o una caída no cortan el flujo: la lógica lo lee como "la fuente no respondió" | Dejar que el error corte todo, como hoy con el login de PPI. Una falla de PPI dejaría sin precio a USA |
| **Cada tramo se saltea si no tiene instrumentos.** Un `if` antes de Alpaca y otro antes del login de PPI. "Armar los precios" mira `$('nodo').isExecuted` para saber qué fuentes respondieron. Una copia sin instrumentos de USA no llama a Alpaca ni necesita su credencial (spec, sección 7) | Llamar siempre a las dos. Una copia sin claves de Alpaca fallaría todos los días |
| **Una fuente que no responde es una falla, no un problema de un instrumento.** La lógica devuelve `fallas` aparte de `problemas`. Con fallas, el flujo manda el mail de falla por el camino normal, con su propio tope del día (`reservar_aviso_de_falla_del_dia`). Cada línea nombra la fuente (C156 modificado) | Meterla en el mail de instrumentos sin precio. Mezclaría "el ticker está mal" con "Alpaca está caído" |
| **Alpaca: `GET https://data.alpaca.markets/v2/stocks/snapshots?symbols=…&feed=delayed_sip`**. Un pedido trae todos los tickers con su última operación y sus barras diarias, con todo el mercado y 15 minutos de demora (C167). Si el plan gratis no acepta `delayed_sip`, la alternativa se decide en T9 con datos reales: las barras de un minuto con `feed=sip` y `end` 15 minutos atrás | `feed=iex`, descartado en la spec. `feed=sip` sin demora da error en el plan gratis |
| **Cripto: `GET https://data.alpaca.markets/v1beta3/crypto/us/snapshots?symbols=BTC/USD,…`**, con las mismas claves, en otro único pedido. El par es el ticker con `/USD` (C172). El precio es el de la última operación, con el día argentino de su hora (C173). Un par que no viene en la respuesta pasa a problemas con "Alpaca no tiene el par XYZ/USD" (C174) | CoinGecko, descartado en la spec: otra cuenta, otras claves y otro pedido |
| **Qué precio se toma** (C168), en la hora de Nueva York (`America/New_York` explícita): si la última operación es de un día hábil entre las 9:30 y las 16:00, se usa ese precio con ese día. Si no, se usa el cierre de la última rueda terminada: `dailyBar` si ya terminó y si no `prevDailyBar`, con la fecha de esa barra. Lo de antes de la apertura y después del cierre no cuenta. Que el cierre de la barra diaria sea el cierre oficial se confirma en T9 | Tomar siempre la última operación. Fuera de horario daría precios del after-market, que el broker no muestra como valor |
| **Lo que se le pide a Alpaca queda limitado por una lista en el test del flujo**: solo `data.alpaca.markets/v2/stocks/snapshots` y `data.alpaca.markets/v1beta3/crypto/us/snapshots`. Ningún nodo apunta a `api.alpaca.markets` ni a `paper-api.alpaca.markets`, que son las de operar (C170) | Confiar en que la cuenta sea de práctica. C170 pide además que el pedido solo consulte |
| **Credencial de n8n "Alpaca claves de API"**, de tipo Custom Auth con los encabezados `APCA-API-KEY-ID` y `APCA-API-SECRET-KEY`, igual que PPI (C170, regla 7) | Ponerlas en variables de entorno. Las credenciales de n8n quedan cifradas y fuera de las ejecuciones |
| **`fuente: 'Alpaca'` y `clave` igual al ticker**, así `guardar_precios` y el trigger de borrar precios funcionan sin cambios | Una clave propia de Alpaca. Hoy el ticker de USA es el mismo símbolo |

## 6. Guardas de la constitución

| Regla | Guarda | Tareas |
|---|---|---|
| 1. Español | Los motivos y las fallas del mail salen en palabras y nombran la fuente, y un test lo exige ("Alpaca no encontró el ticker CRMX"). Los nombres de los mercados vienen del catálogo en español. `mensajes.test.ts` sigue corriendo y cubre los errores nuevos de la base | T1, T3 |
| 2. Pesos y dólares | Tres guardas. Base: `check` de USA y Cripto en dólares, más la clave foránea doble de `precio`. Lógica: un precio de Alpaca solo entra para un instrumento USA o Cripto en USD. Formulario: la moneda queda fija en USA y en cripto | T1, T3, T6 |
| 3. Datos reales solo en la base | Los tests usan tickers públicos (`SPY`, `AAPL`) y precios inventados. `guardas.test.ts` recorre los archivos nuevos | T3, T8 |
| 4. Operación con cuenta | No cambia: el cambio no toca operaciones | — |
| 5. Sin precio no es cero | Lógica: un snapshot sin precio, con cero o negativo, o un ticker que falta, pasa a problemas y nunca a precio. Base: `precio_valor_positivo` | T3 |
| 6. Nada del grupo en el código | Los mercados y qué admite cada tipo son datos del catálogo. Las claves de Alpaca son una credencial por nombre. Una copia sin instrumentos de USA no llama a Alpaca. `sin-datos-del-grupo.test.ts` sigue corriendo | T1, T4 |
| 7. Secretos solo en `.env` | Las claves de Alpaca viven solo en la credencial de n8n. Tres tests: el JSON del flujo no lleva valores de `APCA-…`, `src/` y `.env.example` no los nombran, y la guarda de secretos recorre todo | T4, T8 |

## 7. Lista de tareas

Cada tarea sigue el ciclo de `CLAUDE.md`: test que falla, código, suite completa en verde y un commit con el id de la tarea.

### Fase 1. Base

**T1. El mercado del instrumento.** Migración `…_mercado.sql`.
- Tabla `mercado (codigo, nombre, solo_dolares)`, con `ARG` Argentina, `USA` USA y `CRIPTO` Cripto. Los dos últimos son `solo_dolares`. Sigue el patrón de `tipo_instrumento`: los miembros la leen y nadie la escribe.
- Tabla `tipo_mercado (tipo, mercado, por_defecto)`:
  - ACCION con ARG (por defecto) y USA;
  - ETF con ARG y USA (por defecto);
  - CEDEAR, ON y FCI con ARG;
  - CRIPTO con CRIPTO.
  - Hay un único por defecto por tipo.
- `instrumento.mercado`:
  - se suma la columna y se llena con el mercado por defecto del tipo;
  - un ETF en pesos queda en ARG;
  - si hay una cripto en pesos, la migración se corta con un error que nombra sus tickers;
  - después pasa a `not null`, con la clave foránea `(tipo, mercado)` y el `check` USA y Cripto solo en USD.
- El trigger `instrumento_borrar_precios` pasa a mirar también `mercado`.
- Se agregan los textos de los errores nuevos al traductor de errores de la base.
- `supabase/seed.sql`: el ETF de ejemplo queda en USA.
- **Test.** `tests/base/mercado.test.ts`:
  - un CEDEAR, una ON o un FCI en USA, una cripto en ARG o una acción en CRIPTO se rechazan (**C162, C163**);
  - una acción en USA y en pesos, o una cripto en pesos, se rechazan (**C163**, regla 2);
  - el `check` y `solo_dolares` dicen lo mismo para cada mercado;
  - cambiar el mercado de una acción con operaciones se puede, y borra sus precios (**C164**, la mitad de la base);
  - tras la migración, cada tipo tiene su mercado por defecto, ninguno queda nulo y un ETF en pesos queda en ARG (**C165**). Con una cripto en pesos, la migración falla y el error nombra el ticker (**C165**). Se prueba creando la base hasta la migración anterior, cargando instrumentos y aplicando la nueva;
  - un miembro lee los catálogos y nadie los escribe.
- `acceso.test.ts` y `autoria.test.ts` siguen pasando con las tablas nuevas.
- **Depende de** nada.

**T2. Las funciones que usan el mercado.** Migración `…_mercado_en_funciones.sql`.
- `guardar_instrumento` y `guardar_operacion_con_instrumento` suman `p_mercado`. Si viene nulo, usan el mercado por defecto del tipo. Si el tipo admite uno solo, cualquier otro valor lo rechaza la clave foránea.
- `instrumentos_a_cotizar()` suma `mercado`. Se borra y se vuelve a crear, porque cambian sus columnas.
- La consulta que lista los instrumentos devuelve el mercado con su nombre.
- **Test.** `tests/base/mercado.test.ts`:
  - una compra nueva sin mercado crea la acción en ARG y el ETF en USA (**C161, C162**);
  - con `USA` crea la acción en USA (**C161**);
  - editar el mercado desde `guardar_instrumento` lo cambia (**C164**).
- **Test.** `tests/base/instrumentos-a-cotizar.test.ts`: trae el mercado y sigue sin cantidades ni personas.
- **Depende de** T1.

### Fase 2. Lógica y flujo

**T3. La lógica de Alpaca y de las dos fuentes, en `n8n/logica-mercado.js`.**
- `instrumentosDeMercado` (PPI) pasa a pedir además `mercado === 'ARG'` (**C148** modificado).
- `instrumentosDeAlpaca(instrumentos)`: acción y ETF con `mercado === 'USA'`.
- `simbolosDeAlpaca(instrumentos)`: los tickers separados por coma.
- `criptoDeAlpaca(instrumentos)`: las cripto, con `mercado === 'CRIPTO'`. `paresDeAlpaca` las arma como `TICKER/USD` (**C172**).
- `precioDeCripto(snapshot)`: la última operación, con el día argentino de su hora (**C173**).
- `armarPreciosDeCripto(instrumentos, respuesta, hoy)`: igual que el de acciones. Un par que falta da "Alpaca no tiene el par XYZ/USD" (**C174**).
- `precioDeAlpaca(snapshot, ahora)`: devuelve `{ valor, fecha }` o `null`, con la regla de C168 en hora de Nueva York.
- `armarPreciosDeAlpaca(instrumentos, respuesta, ahora, hoy)`: devuelve `{ precios, problemas }`.
  - Un precio lleva `fuente: 'Alpaca'`, `cada` 1, `moneda: 'USD'` y `clave` igual al ticker.
  - Un ticker que falta en la respuesta, o sin precio, pasa a problemas (**C169**).
  - Un instrumento que no está en USD, o con fecha posterior a hoy, no entra.
- Los motivos de PPI que ya existen siguen igual. Los de Alpaca empiezan con "Alpaca".
- `fallaDeFuente(nombre, respuesta)`: si la respuesta no es 200 o el nodo dio error, devuelve "Alpaca no respondió (código 401)" o "PPI no respondió …".
- `juntarFuentes(...)`: une precios, problemas y fallas.
- `armarMailDeFallaDeFuentes(fallas)`: un mail que dice qué fuentes fallaron y que las demás guardaron igual.
- **Test.** `tests/n8n/logica-mercado.test.ts`:
  - una acción USA no va a PPI y una ARG no va a Alpaca. Un ETF ARG no va a ninguna. Una cripto va solo al pedido de cripto (**C148** modificado, spec alcance);
  - `BTC` se pide como `BTC/USD` y su precio se guarda en USD (**C172**);
  - una operación de cripto a las 23:30 de Argentina se guarda con ese día, no con el siguiente en UTC (**C173**);
  - un par que falta pasa a problemas con "Alpaca no tiene el par XYZ/USD" (**C174**);
  - en rueda, el precio es la última operación con la fecha de Nueva York (**C167**);
  - antes de la apertura, después del cierre y el fin de semana, el precio es el cierre de la última rueda con su fecha, nunca la de hoy. Una operación de after-market no se usa (**C168**);
  - a las 22:30 de Argentina de un viernes de diciembre la fecha es ese viernes en Nueva York;
  - un ticker que falta o un precio cero o ausente pasa a problemas con el motivo en palabras (**C169**, regla 5);
  - un instrumento USA en pesos nunca da precio (regla 2);
  - si Alpaca falla, los precios de PPI salen igual, y al revés (**C155** modificado);
  - el mail de problemas y el de falla nombran la fuente (**C156** modificado);
  - sin fallas no hay mail de falla.
- **Depende de** T2.

**T4. El flujo con las dos fuentes, en `scripts/flujo.mjs` y `n8n/precios-mercado.json`.** El orden después de "¿Hay algo para pedir?":
1. **Armar el pedido a Alpaca.**
2. **¿Hay algo de USA?** Si lo hay, sigue en el 3. Si no, salta al 4.
3. **Pedir a Alpaca**: un HTTP con la credencial "Alpaca claves de API", `executeOnce`, `neverError` y `onError: continueRegularOutput`.
   - Después, **¿Hay cripto?** Si la hay, **Pedir la cripto a Alpaca**, con los mismos ajustes. Si no, se sigue.
4. **Armar las consultas** a PPI.
5. **¿Hay algo de Argentina?** Si lo hay, sigue en el 6. Si no, salta al 7.
6. **Entrar a PPI**, ahora con `onError: continueRegularOutput`. Si el login falló, no se busca ni se pide: la lógica lo lee como falla. Después siguen **Buscar la especie** y **Pedir el precio**, como hoy.
7. **Armar los precios.** Junta las dos fuentes, mirando qué nodos corrieron.
8. **Guardar los precios** y **Responder con lo guardado**, como hoy.
9. **Avisar**, en dos ramas:
   - el mail de problemas, como hoy;
   - si hay fallas, `reservar_aviso_de_falla_del_dia()` y el mail de falla.

El Error Trigger queda para lo que no es una fuente: la base, por ejemplo.
- **Test.** `tests/n8n/flujo-mercado.test.ts`:
  - el JSON versionado es igual a lo que arma el script, y `precios-fci.json` no cambió;
  - ningún camino llega a Alpaca ni a PPI sin pasar por la reserva (**C149** modificado, **C158**);
  - las únicas direcciones de Alpaca son `data.alpaca.markets/v2/stocks/snapshots` con `feed=delayed_sip` y `data.alpaca.markets/v1beta3/crypto/us/snapshots`, y no aparecen `api.alpaca.markets` ni `paper-api` (**C167, C172, C170**);
  - las direcciones de PPI siguen siendo las tres de siempre (C159);
  - la llamada a Alpaca usa la credencial por nombre y ningún nodo lleva valores de `APCA-…` (**C170**, regla 7);
  - los dos nodos de Alpaca y el login de PPI tienen `onError: continueRegularOutput` (**C155** modificado);
  - con "¿Hay algo de USA?" en falso, el camino llega a PPI sin pasar por Alpaca, y al revés;
  - la rama de fallas pasa por `reservar_aviso_de_falla_del_dia` antes del mail (**C156** modificado);
  - se mantienen los ajustes: no guardar las ejecuciones exitosas y la zona horaria.
- **Depende de** T3.

### Fase 3. App

**T5. El mercado en los datos de la app.**
- `tipos-base.ts`, `repositorio.ts` y el repositorio falso:
  - el instrumento trae `mercado` y su nombre;
  - hay una consulta nueva `mercadosPorTipo()`, que lee `tipo_mercado` con los nombres;
  - guardar un instrumento o una compra nueva manda `mercado`.
- `consultas.ts` suma su hook.
- **Test.** `src/datos/repositorio.test.ts`: guardar manda `p_mercado`, y `mercadosPorTipo` devuelve los pares con el por defecto.
- **Depende de** T2.

**T6. El campo Mercado en "Nueva operación".** En `campos.tsx` y `Operaciones.tsx`:
- con "Nuevo", si el tipo admite más de un mercado, aparece "Mercado", con el por defecto elegido;
- con USA, la moneda pasa a dólares y queda deshabilitada;
- con el tipo Cripto, la moneda queda en dólares y deshabilitada, sin campo Mercado;
- volver a Argentina la habilita sin borrar lo elegido;
- si el tipo admite uno solo, el campo no aparece.
- **Test.** `src/pantallas/operaciones/operaciones.test.tsx`:
  - una acción nueva muestra Mercado en Argentina y un ETF en USA (**C161**);
  - un CEDEAR, un FCI, una ON y una cripto no muestran Mercado (**C162**);
  - una cripto nueva queda en dólares y no se puede cambiar, y lo guardado lleva CRIPTO y USD (**C162**, regla 2);
  - con USA la moneda queda en dólares y no se puede cambiar, y lo guardado lleva USA y USD (**C161**, regla 2);
  - un error de la base sobre el mercado marca el campo (**C163**).
- **Depende de** T5.

**T7. El mercado en Instrumentos.**
- Al editar una acción o un ETF se puede cambiar el mercado, aunque tenga operaciones, con la misma regla de la moneda.
- La lista muestra el mercado de cada instrumento.
- **Test.** `src/pantallas/instrumentos/instrumentos.test.tsx`:
  - editar una acción con operaciones deja cambiar Argentina por USA y guarda (**C164**);
  - un CEDEAR no muestra Mercado al editar (**C162**);
  - la lista muestra "USA" y "Argentina" (**C166**, P1).
- **Depende de** T5 y T6.

### Fase 4. Documentos

**T8. PRD, modelo, guía y guardas.**
- `PRD.md`, sección 5: Alpaca para USA y para cripto (reemplaza a CoinGecko), con una cuenta de práctica, el precio de todo el mercado con 15 minutos de demora, claves de cada copia, y que no se pueden redistribuir sus datos.
- `docs/modelo-de-datos.md`: `mercado`, `tipo_mercado` e `instrumento.mercado`.
- `docs/levantar-una-copia.md`, paso 15:
  - abrir la cuenta de práctica en Alpaca y generar las claves de práctica;
  - crear la credencial "Alpaca claves de API";
  - reimportar el flujo, con las mismas advertencias del paso 14: settings, credencial del mail y flujo de error;
  - corregir el mercado de las acciones de USA ya cargadas;
  - cómo anular las claves.
- **Test.** `tests/repo/guardas.test.ts`: ni `src/` ni `.env.example` nombran `APCA-API`, y las guardas recorren los documentos nuevos (reglas 6 y 7).
- **Depende de** T4.

### Fase 5. Con Alpaca real

Los pasos que tocan la cuenta de Alpaca, n8n o el servidor los corre Noelia, con la guía en la mano. Las claves nunca pasan por el chat.

**T9. Probar contra Alpaca antes de activar.**
- Noelia abre la cuenta de práctica, genera las claves y crea la credencial en n8n.
- Con el flujo importado y sin publicar, se corre con `SPY`, `AAPL`, `BTC`, las cripto que tenga el grupo y un ticker inexistente. Se confirma:
  - que Alpaca tiene contra el dólar todas las cripto del grupo (pregunta abierta 3);
  - que `delayed_sip` funciona en el plan gratis con varios tickers en un pedido (pregunta abierta 1);
  - la forma real del snapshot;
  - que el cierre de la barra diaria coincide con el cierre oficial.
- Se prueba una vez en rueda y otra fuera de horario.
- Se prueba sacando la credencial de Alpaca: PPI tiene que guardar igual y tiene que llegar el mail de falla.
- Se anota si la cuenta de práctica tiene alguna regla de baja por no usarla (pregunta abierta 2).
- Lo que cambie respecto del plan se resuelve con Noelia y se corrige en el mismo commit.
- **Depende de** T4 y T8.

**T10. Subir al real y publicar.**
- Antes de subir, una consulta en el real busca cripto cargadas en pesos. Si hay, se corrigen con Noelia (C165).
- `npm run db:subir:produccion` (lo corre Noelia).
- Reemplazar el flujo en n8n como en el paso 14 de la guía y publicarlo.
- `npm run publicar` (lo corre Noelia).
- Corregir en Instrumentos el mercado de `CRM` si está en un broker de USA (pregunta abierta 4).
- Abrir la app y mirar las dos señales de éxito.
- **Depende de** T1 a T9.

## 8. Cobertura

| Criterio | Tarea | Test |
|---|---|---|
| C161 | T2, T6 | `mercado.test.ts` (por defecto y USA al comprar); `operaciones.test.tsx` (campo, por defecto, moneda fija) |
| C162 | T1, T2, T6, T7 | `mercado.test.ts` (tipos con un solo mercado); `operaciones.test.tsx` (no aparece el campo; cripto fija en dólares) e `instrumentos.test.tsx` |
| C163 | T1, T6 | `mercado.test.ts` (tipo y mercado que no van, USA o cripto en pesos, `check` igual a `solo_dolares`); `operaciones.test.tsx` (el error marca el campo) |
| C164 | T1, T2, T7 | `mercado.test.ts` (se cambia con operaciones y borra precios); `instrumentos.test.tsx` |
| C165 | T1, T10 | `mercado.test.ts` (la migración sobre datos existentes, ETF en pesos a ARG, cripto en pesos corta). En el real: la consulta previa de T10 |
| C166 (P1) | T7 | `instrumentos.test.tsx` (la lista muestra el mercado) |
| C167 | T3, T4 | `logica-mercado.test.ts` (precio en rueda); `flujo-mercado.test.ts` (dirección y `delayed_sip`). C150 y C154 siguen cubiertos por sus tests. Con Alpaca real: T9 y T10 |
| C168 | T3 | `logica-mercado.test.ts` (fuera de horario, fin de semana, after-market, zona de Nueva York). Que la barra diaria cierre igual que el mercado se confirma en T9 |
| C169 | T3 | `logica-mercado.test.ts` (ticker que falta, sin precio) |
| C172 | T3, T4 | `logica-mercado.test.ts` (par `/USD`, guardado en USD); `flujo-mercado.test.ts` (dirección de cripto). Con Alpaca real: T9 |
| C173 | T3 | `logica-mercado.test.ts` (día argentino de la última operación) |
| C174 | T3 | `logica-mercado.test.ts` (par que falta, con su motivo). Qué cripto tiene Alpaca: T9 |
| C148 modificado | T3 | `logica-mercado.test.ts` (USA no va a PPI) |
| C149 modificado | T4 | `flujo-mercado.test.ts` (las dos fuentes detrás de la misma reserva). La reserva ya está probada en `pedido-de-precios.test.ts` |
| C155 modificado | T3, T4 | `logica-mercado.test.ts` (una fuente cae y la otra guarda); `flujo-mercado.test.ts` (`onError` en los nodos de las fuentes). Con Alpaca real: T9, sacando la credencial |
| C156 modificado | T3, T4 | `logica-mercado.test.ts` (los mails nombran la fuente); `flujo-mercado.test.ts` (tope de la falla). Que llegue el mail: T9 |
| C170 | T4, T8 | `flujo-mercado.test.ts` (solo snapshots, sin direcciones de operar, credencial por nombre); `guardas.test.ts` (nada de `APCA-API` en `src/` ni en `.env.example`). Que la cuenta sea de práctica: T9, solo a mano |
| C171 (P2) | — | No se construye. No queda impedido: `precio` guarda una fila por día con su fuente, y los históricos de Alpaca entrarían por el mismo `guardar_precios` |

Lo que no se puede probar sin Alpaca real queda en T9 y en `verify-after-changes`: que `delayed_sip` funcione en el plan gratis, la forma del snapshot, el cierre oficial y que llegue el mail.

### Fase 6. Revisión de código (2026-12-11)

Salieron del `/code-review` y se resolvieron con Noelia.

**T11. Arreglos de la revisión.** Migración `20261211130000_revision_mercado`:
- `fuente_avisada_el` y `reservar_aviso_de_fuente_del_dia()`: el aviso de una fuente que no respondió tiene su propio tope (C156 modificado).
- `guardar_precios` saltea un precio pedido con otro mercado que el actual. La lógica manda `mercado` en cada precio.
- El trigger del mercado por defecto pasa a llamarse `instrumento_a_mercado_por_defecto`, así corre antes del que borra precios (C164).

Fuera de la base:
- **Flujo:** los pedidos por instrumento a PPI siguen de largo si dan error de red, así no frenan a Alpaca (C155).
- **Pantalla:** pide el mercado si el tipo admite más de uno, y vuelve a fijar el único mercado y los dólares si algo los soltó.
- **Errores:** `instrumento_solo_dolares` se muestra sin campo.

Queda anotado que la migración del mercado pisó la autoría de los instrumentos en el real. Noelia decidió dejarlo así.

- **Test.** `pedido-de-precios.test.ts` (tope propio), `mercado.test.ts` (mercado viejo salteado, orden de los triggers), `logica-mercado.test.ts` y `logica-alpaca.test.ts` (mercado en cada precio), `flujo-mercado.test.ts` (onError en PPI, reserva nueva) y `operaciones.test.tsx` (mercado vacío, cripto en dólares).
