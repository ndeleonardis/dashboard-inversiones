# Plan del cambio: precio de los FCI

> Cambio sobre la v1. Fecha 2026-12-03. Implementa la spec `docs/changes/2026-12-03-precio-de-los-fci/spec.md`. La spec dice qué se construye. Este plan dice cómo, con qué herramientas y en qué orden.
>
> Aprobado el 2026-12-03. Implementado (T1 a T13) y verificado en el sitio publicado y con el flujo corriendo en n8n (T10, 2026-12-03). Cerrado el mismo día, con la fusión en la spec principal.

## 1. Objetivo

Que cada noche los FCI con código CAFCI reciban solos su último valor (y la primera vez, el histórico desde el 19/10/2026), que un mail avise cuando algo falla, y que cada FCI muestre un gráfico de la tenencia contra lo invertido y el rinde del fondo.

## 2. Contexto del problema

Las cuentas del valor actual ya existen (cambio del 2026-11-03) pero nadie escribe en `precio`: todo dice "Sin precio". El servicio `cuotapartes-ar` ya tiene los valores y los entrega por código. Falta la pieza que los copia, el aviso si falla, y la lectura del histórico.

## 3. Spec de referencia

`docs/changes/2026-12-03-precio-de-los-fci/spec.md`, aprobada el 2026-12-03.

## 4. Código existente

- **Se reusa.**
  - La tabla `precio`, el rol `carga_precios`, `guardar_precios(jsonb)` (ya es idempotente, rechaza fechas futuras, saltea claves o monedas que cambiaron y guarda todo o nada) e `instrumentos_a_cotizar()`.
  - `costo_promedio()` y la vista `posicion` (el costo de C12 sale de la misma cuenta).
  - `GraficoDePeso.tsx` como modelo del gráfico (SVG propio, medido con `ResizeObserver`, puntero, huecos sin dibujar como cero).
  - `Rendimiento.tsx` (signo y color de C42), `ValorActual.tsx`, `fechas.ts` y los estilos `grafico-*`.
  - El helper `guardarPrecios` de `tests/base/ayudas.ts`, `crear-base.ts` con PGlite y el repositorio falso de `tests/interfaz/`.
  - Las guardas de `scripts/guardas.ts`, que ya recorren todo archivo versionado, incluido el JSON del flujo.
- **Se toca.**
  - `instrumentos_a_cotizar()` (suma la fecha del último valor guardado).
  - `repositorio.ts`, `tests/interfaz/repositorio-falso.ts` y `tipos-base.ts` (regenerado).
  - `PosicionDeCuenta.tsx` y `componentes.css`.
  - `seed.sql` (valores ficticios de FCI), `docs/levantar-una-copia.md`, `docs/modelo-de-datos.md` y `DESIGN.md` (párrafo del gráfico).
- **Nuevo.**
  - Dos funciones de lectura en SQL.
  - `n8n/logica.js`, con la lógica del flujo, sin n8n.
  - `n8n/precios-fci.json`, el flujo, armado con un script.
  - `src/componentes/EvolucionDelFondo.tsx`.
- **Fuera del repo.** El servicio `cuotapartes-ar` (otro repo, ya desplegado, sin cambios) y la instancia de n8n de la VM.
- **No se toca.** `operacion`, el costo promedio, la CSP de Nginx. La app sigue hablando solo con Supabase.

## 5. Stack y arquitectura

Los tests siguen en **Vitest**: `tests/base/` con PGlite, `src/` con jsdom, `tests/repo/` y un grupo nuevo `tests/n8n/` para la lógica del flujo. Se corren desde PowerShell (ver memoria de tests).

| Decisión | Alternativa descartada y por qué |
|---|---|
| **El flujo de n8n es un cascarón fino y la lógica vive en `n8n/logica.js`**: pedir por partes, validar moneda y fecha, armar los precios, decidir qué va en el mail, el umbral de planilla vieja. Son funciones puras que Vitest prueba. El Code node del flujo lleva ese mismo código | Escribir la lógica directo en los nodos de n8n. Quedaría sin tests y fuera del repo, y C106, C107, C112 y C113 serían solo "navegador" |
| **`n8n/precios-fci.json` se arma con un script** (`npm run flujo`) que pega `logica.js` en el Code node. Un test compara el JSON versionado con lo que armaría el script | Pegar el código a mano en n8n cada vez que cambia. Se desincroniza sin que nadie lo note |
| **Un solo flujo con dos entradas**: el cron de las 23:30 y un Error Trigger que manda el mail de falla (C111). Un flujo puede ser su propio flujo de error | Dos flujos separados. Dos archivos y dos activaciones para algo que es una sola corrida |
| **La carga del histórico no es un paso aparte.** Cada noche, un FCI cuya última fecha guardada es null pide `/v1/serie` desde el 19/10/2026. Así sirve para la primera vez, para un FCI nuevo y para uno al que se le corrigió el código (C109, C110) | Un flujo manual de una sola vez. Es un paso a mano que C110 prohíbe |
| **`instrumentos_a_cotizar()` suma `ultima_fecha`** (la fecha del último valor guardado, o null). Es una fecha, no un dato personal: la base de mercado sigue sin saber cuánto tiene nadie. `carga_precios` no puede leer `precio`, así que no hay otra forma de saberlo | Darle a `carga_precios` lectura sobre `precio`. Abre una tabla con autoría y RLS, para saber una sola cosa |
| **El inicio del histórico (19/10/2026) es un parámetro del flujo**, no una constante del SQL. El gráfico arranca en el primer valor guardado desde la primera compra, así que la base no necesita conocerlo | Una constante en una migración. Es un dato de la fuente, y cambiaría con ella |
| **Gráfico y rinde se calculan en SQL**, con dos funciones `security invoker` (RLS de la persona sigue valiendo): `evolucion_de_la_posicion(cuenta, instrumento)` devuelve por cada día con valor la fecha, el valor de la tenencia y lo invertido a costo. `rinde_del_fondo(instrumento)` devuelve el rinde de 30 días y el de desde que hay datos, con su fecha de partida. Regla de la v1: las cuentas de plata se hacen en la base | Calcular en el navegador. Obligaría a bajar todas las operaciones y todos los precios, y a repetir `costo_promedio` en JS |
| **El gráfico solo tiene días con valor publicado.** Sin valor ese día, no hay punto y la línea va de un punto al siguiente (C116). Una compra en un día sin valor se ve desde el próximo día con valor | Rellenar los días con el último valor. Dibujaría un valor que nadie publicó (regla 5) |
| **El gráfico se pide al abrirlo**, no al cargar la cuenta. Una fila de FCI lleva un botón "Ver evolución" que abre una fila debajo con el gráfico y el rinde. No hay botón si el FCI no llegó a dos valores (C117) | Pedir todas las series al cargar la cuenta. Es trabajo de más para casi nadie |
| **Un gráfico de dos líneas nuevo** (`EvolucionDelFondo`): tenencia con la tinta de la marca, invertido en gris y punteado, sin color de ganancia. Comparte medición y puntero con `GraficoDePeso` | Reusar `GraficoDePeso` con dos series. Ese gráfico tiene objetivo, píldora y escala por persona, y torcerlo lo ensucia |
| **El mail lo manda n8n con su nodo de correo**, a una dirección que viene de la variable `MAIL_AVISOS` de n8n | Escribir la dirección en el flujo. Es un dato personal y el repo es público |
| **Umbral de planilla vieja: 4 días**, constante en `logica.js` (pregunta abierta de la spec, se ajusta con el uso) | Leerlo de una configuración. Es un número que se cambia con un commit |

## 6. Guardas de la constitución

| Regla | Guarda | Tareas |
|---|---|---|
| 1. Español | Los mensajes del mail y los textos del gráfico están en español, y un test de `logica.js` exige que cada motivo salga en palabras. `mensajes.test.ts` sigue corriendo | T4, T5, T8 |
| 2. Pesos y dólares | Dos guardas. La base: la clave foránea doble de `precio` rechaza un valor en otra moneda. La lógica: un valor cuya moneda no es la del instrumento no entra en la lista a guardar. El gráfico va en la moneda del fondo, y un test con el mismo instrumento en ARS y en USD comprueba que no se mezclan | T3, T4, T6 |
| 3. Datos reales solo en la base | Las semillas llevan valores ficticios. `semillas.test.ts` y las guardas de `guardas.test.ts` recorren el JSON del flujo | T9 |
| 4. Operación con cuenta | No cambia. `evolucion_de_la_posicion` pide la cuenta | T6 |
| 5. Sin precio no es cero | Tres guardas. SQL: los días sin valor no producen fila, así que no hay cero. Lógica: un resultado que no es `ok` nunca se convierte en precio. Componente: un FCI con menos de dos días no dibuja y dice el texto de C117 | T4, T6, T8 |
| 6. Nada del grupo en el código | Códigos CAFCI, fondos y destinatario son datos: salen de `instrumentos_a_cotizar()` y de `MAIL_AVISOS`. `sin-datos-del-grupo.test.ts` sigue corriendo | T4, T9 |
| 7. Secretos en `.env` | El flujo usa credenciales de n8n (clave del servicio, login de `carga_precios`, correo). El JSON no lleva valores, y la guarda de secretos lo recorre | T5 |

## 7. Lista de tareas

Cada tarea sigue el ciclo de `CLAUDE.md`: test que falla, código, suite completa en verde y un commit con el id de la tarea.

### Fase 1. Base

**T1. `ultima_fecha` en `instrumentos_a_cotizar()`.** Migración nueva (se borra y se vuelve a crear, cambian las columnas).
- **Test.** `tests/base/instrumentos-a-cotizar.test.ts`: un instrumento sin precios devuelve `ultima_fecha` null, y con precios devuelve la más reciente. Sigue devolviendo solo columnas de instrumento y mercado, sin cantidades ni personas, y solo lo ejecuta `carga_precios`. **C110.**
- **Depende de** nada.

**T2. `guardar_precios` es idempotente con corridas repetidas y con el histórico entero.** Sin código nuevo si el test pasa. Si algo falla, se arregla en una migración.
- **Test.** `tests/base/precio.test.ts`: cargar dos veces la misma serie de 60 días deja una fila por fecha, devuelve `guardados = 0` la segunda vez y no cambia `capturado_en`. Una corrida con un valor cero rechaza todo y no deja nada a medias. **C108, C109 (la mitad de la base), C111 (la base rechaza).**
- **Nota.** Si pasa sin código nuevo es esperado: esta tarea fija con un test el comportamiento que el flujo va a usar. Se anota en el commit.
- **Depende de** nada.

**T3. Un valor en otra moneda no se guarda.**
- **Test.** `tests/base/precio.test.ts`: un precio en USD para un FCI en ARS no entra y se cuenta como salteado, y los demás de la corrida sí. **C107 (mitad de la base).**
- **Depende de** nada.

**T6. Funciones de lectura `evolucion_de_la_posicion` y `rinde_del_fondo`.** Migración nueva, las dos `security invoker`, ejecutables por miembros.
- `evolucion_de_la_posicion(cuenta, instrumento)`: una fila por día con valor desde la primera compra. Trae `fecha`, `valor` y `invertido`, con la cantidad y el costo promedio que había con las operaciones hasta ese día.
- `rinde_del_fondo(instrumento)`: trae `rinde_30_dias`, `desde_30_dias`, `rinde_total` y `desde_total`. Los de 30 días miden desde el último valor anterior o igual a hace 30 días, y son null si no hay ninguno.
- **Test.** `tests/base/evolucion.test.ts`:
  - dos días con valor da dos filas con tenencia = cantidad × valor ÷ `cada` (**C114**);
  - una compra a mitad de serie sube las dos líneas ese día y la diferencia no cambia (**C115**);
  - un día sin valor no tiene fila y no hay ceros (**C116**);
  - empieza en la primera compra, no antes (**C114**);
  - un solo día con valor devuelve una fila, para que la app decida (**C117**);
  - el rinde mide el cambio de la cuotaparte y no cambia con una compra (**C118**);
  - sin valor a 30 días atrás usa el anterior, y sin ninguno anterior el de 30 días es null (**C119**);
  - el mismo test con el instrumento en ARS y en USD no mezcla monedas (regla 2);
  - un miembro lee, el anónimo no, y `carga_precios` no puede ejecutarlas.
- **Depende de** nada.

### Fase 2. Lógica del flujo

**T4. `n8n/logica.js`: de lo que contesta el servicio a lo que se guarda.** Funciones puras.
- `partirEnPedidos(codigos, tamano)`: pedidos de hasta 100 códigos, sin dejar ninguno afuera.
- `armarPrecios(instrumentos, resultados)`: devuelve `{ precios, problemas }`. Un precio lleva `instrumento_id`, `fecha` (la del valor), `valor`, `cada`, `moneda`, `fuente` y `clave`. Un problema lleva el fondo y el motivo en palabras.
- Qué entra y qué no:
  - entra solo un resultado `ok` con la misma moneda que el instrumento;
  - `no_encontrado`, `sin_valor`, `invalido`, moneda distinta o `desconocida` pasan a `problemas`;
  - el resto sigue.
- `rangoDelHistorico(instrumento, desde, hoy)`: si `ultima_fecha` es null pide desde el 19/10, si no, nada.
- `armarMail(problemas, estadoDelServicio, hoy)`: devuelve `null` si no hay nada que avisar. Si no, asunto y texto con cada fondo y su motivo. Suma el aviso de planilla de más de 4 días.
- **Test.** `tests/n8n/logica.test.ts`:
  - el valor se guarda con la fecha que trae el servicio, aunque la corrida sea otro día (**C105, C106**);
  - en fin de semana el servicio repite la fecha y no se inventa una de hoy (**C106**);
  - moneda distinta o desconocida no entra y el mail la nombra (**C107**);
  - dos corridas dan la misma lista (**C108**);
  - un FCI con `ultima_fecha` null pide histórico y uno con fecha no (**C109, C110**);
  - cada fondo con problema aparece con su motivo en palabras, "El código 1234 no existe en la CAFCI" (**C112**);
  - sin problemas no hay mail (**C112**);
  - planilla de más de 4 días avisa aunque todo haya salido bien, y de 4 o menos no (**C113**);
  - 250 códigos se piden en tres partes y ninguno queda sin pedir (spec, sección 7);
  - un FCI sin código no se pide ni se nombra en el mail (spec, sección 7).
- **Depende de** nada.

**T5. `n8n/precios-fci.json` y `npm run flujo`.** Un script arma el flujo con `logica.js` pegada en el Code node.
- Flujo:
  1. cron 23:30;
  2. `instrumentos_a_cotizar()` con el login de `carga_precios`;
  3. `/v1/ultimo` por partes;
  4. `/v1/serie` para los que no tienen valores;
  5. `/v1/estado`;
  6. `guardar_precios`, con `cada: 1000`;
  7. mail si `armarMail` devuelve algo.
- Un Error Trigger manda el mail de falla con el nombre del nodo y el mensaje (**C111**).
- Credenciales y destinatario por nombre, nunca por valor.
- **Test.** `tests/n8n/flujo.test.ts`:
  - el JSON versionado es igual a lo que arma el script, y su Code node es el contenido de `logica.js`;
  - el cron es a las 23:30;
  - existe un Error Trigger conectado a un nodo de mail;
  - ningún nodo lleva una contraseña, una clave ni una dirección de mail;
  - todo pedido a `/v1/ultimo` pasa por `partirEnPedidos`.
  - `guardas.test.ts` sigue pasando. **C111, regla 7.**
- **Depende de** T1 y T4.

### Fase 3. App

**T7. Repositorio.** `repositorio.ts`, `tests/interfaz/repositorio-falso.ts` y `tipos-base.ts` (regenerado). Dos métodos: `evolucionDeLaPosicion(cuentaId, instrumentoId)` y `rindeDelFondo(instrumentoId)`.
- **Test.** `src/datos/repositorio.test.ts`: llama a las dos funciones con los parámetros y devuelve números, no textos. Un error de la base sale en español (`errores.ts`).
- **Depende de** T6.

**T8. `EvolucionDelFondo` y su lugar en la posición.** Componente nuevo, `PosicionDeCuenta.tsx` y `componentes.css`.
- El botón "Ver evolución" aparece en cada fila de FCI.
- Al abrir muestra:
  - el gráfico de dos líneas, con la tenencia y lo invertido, y los valores del día bajo el puntero;
  - el rinde del fondo, "+2,1% desde el 03/11", con signo y color como `Rendimiento`.
- Con menos de dos días con valor no hay gráfico y dice "El gráfico aparece cuando haya dos días con valor".
- **Test.** `src/componentes/EvolucionDelFondo.test.tsx` y `src/pantallas/cuentas/cuentas.test.tsx`:
  - dos líneas con los puntos de cada día, en la moneda del fondo (**C114**);
  - una compra se ve como un escalón en las dos líneas (**C115**);
  - un día sin valor no deja un punto en cero (**C116**);
  - menos de dos días muestra el texto y no dibuja (**C117**);
  - el rinde sale con signo, color y fecha de partida, y el de 30 días no sale si es null (**C118, C119**);
  - el texto dice "rinde del fondo", no "rendimiento";
  - un instrumento que no es FCI no tiene el botón.
- **Depende de** T7.

### Fase 4. Datos y documentos

**T9. Semillas y documentos.** `seed.sql` suma valores ficticios de un FCI a lo largo de varios días, con un fin de semana sin valor. `docs/levantar-una-copia.md` suma cómo importar y activar el flujo, qué credenciales crea, la variable `MAIL_AVISOS`, cómo leer un mail y qué hacer con cada uno. `docs/modelo-de-datos.md` y `DESIGN.md` suman las dos funciones y el gráfico.
- **Test.** `tests/base/semillas.test.ts` sigue pasando y se suma un caso: el FCI de las semillas tiene gráfico y rinde. `tests/repo/guardas.test.ts` recorre los documentos nuevos. **Regla 3 y regla 6.**
- **Depende de** T6 y T5.

### Fase 5. Puesta en marcha en la copia real

Los pasos que tocan el real los corre Noelia, con la guía en la mano.

### Fase 4b. Ajustes de la verificación (2026-12-03)

Salieron de `verify-after-changes` y del `/code-review`, y se resolvieron con Noelia.

**T11. Recuperar los días que faltan (C121).** `n8n/logica.js`: `pedidosDeHistorico` pide la serie desde el día siguiente al último valor guardado si ese día es anterior a ayer, y desde el 19/10 si no hay ninguno. Los fondos con el mismo desde se piden juntos.
- **Test.** `tests/n8n/logica.test.ts`: un hueco de varios días pide desde el día siguiente al último valor, un FCI al día no pide nada, y un fin de semana normal no cuenta como hueco. **C121.**

**T12. El gráfico no dibuja días sin cuotapartes (C122).** Migración nueva de `evolucion_de_la_posicion`.
- **Test.** `tests/base/evolucion.test.ts`: tras vender todo, los días siguientes no tienen fila. **C122.**

**T13. Ajustes menores.** Saltos de línea (`.gitattributes` y normalización en `scripts/flujo.mjs` y su test), tipos con null en `tipos-base.ts` y `RindeDelFondo`, y la semilla anclada al último día hábil.
- **Test.** Un texto con CRLF da el mismo flujo, la semilla deja siempre el último valor en 13.250,75, y el typecheck exige tratar `ultima_fecha` como posible null.

**T10. Subir al real lo pendiente y activar el flujo.**
- Subir las migraciones de "valor actual", de "instrumento en la operación" y las de este cambio.
- Darle login y contraseña a `carga_precios` desde el panel, y guardar la credencial en n8n.
- Crear en n8n las credenciales del servicio (la clave `lemonhouse`) y del correo.
- Poner `MAIL_AVISOS`.
- Antes de activar, comprobar que IOL Dólar Ahorro Plus tiene el código de su Clase D (spec, sección 7).
- Importar el flujo, ejecutarlo a mano una vez y activarlo.
- **Verificación, solo con el real.**
  - IOL Dólar Ahorro Plus muestra su valor con la fecha del día anterior y coincide con el del banco (señal de éxito 1).
  - Un código inventado provoca un mail con el motivo (C112).
  - Con el servicio apagado, llega el mail de falla (C111).
  - Se confirma la moneda de la Clase D (pregunta abierta 3).
  - Se confirma que un flujo puede ser su propio flujo de error. Si no, se separa en dos archivos y se ajusta T5.
- **Depende de** T1 a T9.

## 8. Cobertura

| Criterio | Tarea | Test |
|---|---|---|
| C105 | T4, T10 | `logica.test.ts`: fecha del valor. Real: IOL Dólar Ahorro Plus muestra su valor |
| C106 | T4 | `logica.test.ts`: fin de semana sin fecha inventada. La marca de desactualizado es de C38, ya cubierta |
| C107 | T3, T4 | `precio.test.ts` (la base no guarda). `logica.test.ts` (no entra y el mail lo nombra) |
| C108 | T2, T4 | `precio.test.ts` y `logica.test.ts`: una fila por fondo y fecha |
| C109 | T2, T4 | `precio.test.ts` (serie larga) y `logica.test.ts` (desde el 19/10). Primera corrida real en T10 |
| C110 | T1, T4 | `instrumentos-a-cotizar.test.ts` (`ultima_fecha`) y `logica.test.ts` |
| C111 | T2, T5, T10 | `precio.test.ts` (la base rechaza) y `flujo.test.ts` (Error Trigger y mail). **El envío real del mail se prueba solo en T10** |
| C112 | T4, T10 | `logica.test.ts`: motivos y "sin problemas no hay mail". Mail real en T10 |
| C113 | T4 | `logica.test.ts`: umbral de 4 días |
| C114 | T6, T8 | `evolucion.test.ts` y `EvolucionDelFondo.test.tsx` |
| C115 | T6, T8 | `evolucion.test.ts` y `EvolucionDelFondo.test.tsx` |
| C116 | T6, T8 | `evolucion.test.ts` y `EvolucionDelFondo.test.tsx` |
| C117 | T6, T8 | `evolucion.test.ts` y `cuentas.test.tsx` |
| C118 | T6, T8 | `evolucion.test.ts` y `EvolucionDelFondo.test.tsx` |
| C119 | T6, T8 | `evolucion.test.ts` y `EvolucionDelFondo.test.tsx` |
| C121 | T11 | `logica.test.ts`: hueco de días |
| C122 | T12 | `evolucion.test.ts`: tras vender todo |
| C120 (P2) | — | No se construye. Se cumple si `evolucion_de_la_posicion` no pide nada que el resto no tenga: queda anotado en `modelo-de-datos.md` (T9) |

**Solo navegador, para `verify-after-changes`.** El aspecto del gráfico en el celular (390 px) y en la notebook, la legibilidad de las dos líneas y el color del rinde.

**Solo en el real (T10).** El envío del mail de verdad, el horario de las 23:30, que la Clase D venga en dólares y la señal de éxito 1. Ningún test automático puede cubrirlos, porque dependen de n8n, del correo y de lo que publique la CAFCI.

## 9. Riesgos

- **n8n.** La lógica probada es la de `logica.js`, no la de los nodos que la rodean. Por eso los nodos son pocos y sin decisiones, y T10 prueba el flujo entero una vez a mano.
- **Primera corrida larga.** El histórico de un FCI son unos 45 días hábiles y entra en un solo pedido de `/v1/serie`. Si se suman fondos con mucho más historial, el servicio acepta hasta 400 días por pedido y `logica.js` parte el rango.
- **El real no tiene todas las migraciones.** Hasta T10, la copia real no tiene `posicion` con valor. No hay que activar el flujo antes.
