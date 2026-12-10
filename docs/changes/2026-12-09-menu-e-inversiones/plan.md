# Plan del cambio: Tablas Mant. en el menú y la pantalla Inversiones

> Cambio sobre la v2. Fecha 2026-12-10. Implementa la spec `docs/changes/2026-12-09-menu-e-inversiones/spec.md`. La spec dice qué se construye. Este plan dice cómo, con qué herramientas y en qué orden.
>
> Aprobado el 2026-12-10.

## 1. Objetivo

Que el menú separe lo de todos los días de las tablas de mantenimiento, y que una pantalla Inversiones muestre en qué está invertido todo: una fila por instrumento sumada entre cuentas y, al abrirla, cada cuenta con sus compras y ventas.

## 2. Contexto del problema

Hoy la posición solo se ve dentro de cada cuenta (`PosicionDeCuenta`), así que saber cuánto hay en un instrumento que está en dos cuentas obliga a sumar a mano. Además, solo se ve el costo promedio, no cada compra. El menú tiene ocho entradas al mismo nivel.

## 3. Spec de referencia

`docs/changes/2026-12-09-menu-e-inversiones/spec.md`, aprobada el 2026-12-10.

## 4. Código existente

- **Se reusa.**
  - La vista `posicion` (cantidad, costo, valor, fecha del valor, rendimiento y `sin_codigo_cafci` por cuenta e instrumento) y el agregado `costo_promedio`. El costo no cambia de método (C12).
  - El patrón de `invertido_grupo` para los totales: el valor es null si no hay ningún precio, `instrumentos_sin_precio` cuenta sin repetir y no hay rendimiento si falta algún precio (C41, C42).
  - `tipo_instrumento.precio_cada` (100 en la ON, 1 en el resto) y `precio.cada` (1.000 en el FCI) para pasar los precios a la unidad que se muestra.
  - `ValorActual`, `Rendimiento`, `Monto`, `Carga`, `EvolucionDelFondo`, `useEvolucionDelFondo` y `formatearCantidad`/`formatearPrecio`/`formatearFecha`.
  - Los filtros de Operaciones (`useFiltros` y `Filtro`, que hoy viven dentro de `Operaciones.tsx`), con los filtros guardados en la dirección.
  - `rutaDeOperacionesFiltradas` para ir de una cuenta a sus operaciones de un instrumento.
  - PGlite en `tests/base/`, `tests/interfaz/repositorio-falso.ts` y `abrir-app.tsx`.
- **Se toca.**
  - `src/componentes/Estructura.tsx` y `src/estilos/estructura.css` (el menú).
  - `src/rutas.ts`, `src/App.tsx`.
  - `src/pantallas/cuentas/Cuentas.tsx` (el detalle deja de mostrar la posición).
  - `src/pantallas/operaciones/Operaciones.tsx` (los filtros pasan a un componente compartido).
  - `src/datos/repositorio.ts`, `consultas.ts`, `tipos-base.ts` (regenerado) y el repositorio falso.
  - `src/estilos/componentes.css`, `DESIGN.md` (sección 10), `docs/modelo-de-datos.md` y `supabase/seed.sql`.
- **Nuevo.**
  - Una migración con la función `inversiones`, la función `totales_de_inversiones` y la vista `operacion_vigente`.
  - `src/componentes/Filtros.tsx`.
  - `src/pantallas/inversiones/Inversiones.tsx` y su detalle.
- **Se borra.** `src/pantallas/cuentas/PosicionDeCuenta.tsx`. Su test de evolución se muda a Inversiones.
- **No se toca.** `operacion`, `precio`, el flujo de n8n, el Resumen y las vistas `invertido_*`.

## 5. Stack y arquitectura

Mismo stack. Los tests siguen en **Vitest**: `tests/base/` con PGlite para el SQL y `src/` con jsdom y Testing Library para las pantallas. Se corren desde PowerShell (ver memoria de tests).

| Decisión | Alternativa descartada y por qué |
|---|---|
| **Las sumas entre cuentas se hacen en la base**, con una función `inversiones(p_persona, p_cuenta)` `security invoker` que agrupa `posicion` por instrumento y devuelve cantidad, costo, precio promedio, precio actual, fecha del valor, valor y rendimiento. Los filtros son parámetros, así la fila sumada de C130 suma solo las cuentas filtradas | Sumar en el navegador las filas de `posicion`. Rompe la regla de la v1 de hacer las cuentas de plata en la base, y JavaScript suma con decimales binarios |
| **Los totales salen de `totales_de_inversiones(p_persona, p_cuenta)`**, una fila por moneda, copiando la lógica de `invertido_grupo` (valor parcial, instrumentos sin precio, sin rendimiento si falta un precio) | Reusar `invertido_por_persona`. No filtra por cuenta, y agregarle un parámetro cambia una vista que usa el Resumen |
| **Los precios se pasan a la unidad que se muestra en la base**: precio promedio = costo ÷ cantidad × `precio_cada` del tipo, y precio actual = `valor ÷ cada × precio_cada`. Así el FCI da el valor de una cuotaparte (C35) y la ON el precio cada 100 de valor nominal (C36) | Convertir en la pantalla según el tipo. Repite en JavaScript una regla que ya vive en la base |
| **Una vista `operacion_vigente`** con cada operación de la tenencia actual: una suma acumulada de la cantidad (las compras suman y las ventas restan, en orden de fecha y de carga) marca la última vez que la cuenta quedó en cero, y solo pasan las operaciones posteriores (C143). Las compras traen lo invertido (cantidad × precio ÷ `precio_cada` + comisión), el valor actual y el rendimiento. Las ventas los traen en null | Mostrar todas las operaciones de la cuenta. Mezclaría tenencias ya cerradas (lo que C143 deja fuera) |
| **El detalle se pide al abrir la fila**: `operacion_vigente` filtrada por instrumento, y los filtros de persona y cuenta se aplican sobre esas filas, sin sumar nada. Las cuentas del detalle salen de `posicion`, que ya está cargada | Traer todas las operaciones vigentes al abrir la pantalla. Es trabajo de más y se acerca al límite de 1.000 filas de la API |
| **Una sola estructura para el celular y la notebook**: cada instrumento es un artículo con sus campos. En la notebook, una grilla CSS con `subgrid` alinea las columnas bajo el encabezado del grupo, y en el celular los mismos campos se ven como tarjeta. Los campos que la tarjeta cerrada no muestra (C144) se ocultan con una clase solo debajo de 768 px | Dos estructuras, una tabla y una lista de tarjetas, alternadas con CSS. Duplica el contenido, los tests encuentran todo dos veces y es fácil que una quede desactualizada |
| **Los encabezados por tipo (C140) son un mapa fijo por código de tipo** (`FCI`, `ON`, y el resto). Los códigos de tipo ya son fijos en la base y se usan en el código (como `'FCI'` en `PosicionDeCuenta`). El título del grupo es el `nombre` de `tipo_instrumento` | Guardar los nombres de las columnas en la base. Es texto de la interfaz, no un dato del grupo |
| **"Tablas Mant." es un botón con `aria-expanded` que muestra una sublista**, dentro del mismo `<nav>`. Arranca abierto si la dirección empieza con alguna de sus cuatro rutas (C125). En la notebook la sublista flota debajo del botón y se cierra al elegir una entrada o con Escape | Un `<details>`/`<summary>`. No se cierra solo al navegar ni con Escape, y en la barra de la notebook queda desacomodado |
| **Los filtros se mudan a `src/componentes/Filtros.tsx`** y los usan Operaciones e Inversiones. Un id de persona o cuenta que no existe se ignora y se avisa (sección 7 de la spec) | Copiar los filtros en Inversiones. Dos copias del mismo comportamiento terminan distintas |
| **La ruta nueva es `/inversiones`**, con los filtros en la dirección (`?persona=…&cuenta=…`, C134), y `rutaDeInversiones(filtro)` la arma | — |

## 6. Guardas de la constitución

| Regla | Guarda | Tareas |
|---|---|---|
| 1. Español | Los textos nuevos están en español y la nota de ventas (C142) tiene su test literal. `mensajes.test.ts` sigue corriendo | T5, T6 |
| 2. Pesos y dólares | Tres guardas. Base: `inversiones` agrupa por instrumento, que tiene una sola moneda, y `totales_de_inversiones` agrupa por moneda. Un test con un instrumento en pesos y otro en dólares exige que ningún total los mezcle. Tipo: `Monto` y `ValorActual` piden la moneda | T1, T5 |
| 3. Datos reales solo en la base | Las operaciones nuevas de la semilla son ficticias. `semillas.test.ts` y `sin-datos-del-grupo.test.ts` siguen corriendo | T10 |
| 4. Operación con cuenta | No cambia la tabla. Cada operación del detalle está bajo el título de su cuenta, y un test lo comprueba | T2, T6 |
| 5. Sin precio no es cero | Base: sin precio, el valor, el precio actual y el rendimiento son null, nunca 0, en `inversiones`, en `totales_de_inversiones` y en cada compra de `operacion_vigente`, cada caso con su test. Pantalla: la fila y cada compra dicen "Sin precio" y no muestran rendimiento | T1, T2, T5, T6 |
| 6. Nada del grupo en el código | Los tipos, las personas y las cuentas salen de la base. Los únicos códigos en el código son los de tipo, que ya son fijos. `sin-datos-del-grupo.test.ts` sigue corriendo | T5 |
| 7. Secretos en `.env` | No hay secretos nuevos. `guardas.test.ts` sigue corriendo | — |

## 7. Lista de tareas

Cada tarea sigue el ciclo de `CLAUDE.md`: test que falla, código, suite completa en verde y un commit con el id de la tarea.

### Fase 1. Base

**T1. `inversiones` y `totales_de_inversiones`.** Migración nueva `supabase/migrations/20261210100000_inversiones.sql`.
- `inversiones(p_persona uuid default null, p_cuenta uuid default null)` devuelve por instrumento: `instrumento_id`, `tipo`, `moneda`, `cantidad`, `costo`, `precio_promedio`, `precio_actual`, `fecha_valor`, `valor`, `rendimiento`, `rendimiento_pct` y `sin_codigo_cafci`. Si vienen los dos parámetros, vale la cuenta (C130).
- `totales_de_inversiones(p_persona, p_cuenta)` devuelve una fila por moneda con posiciones: `costo`, `valor`, `instrumentos_sin_precio`, `rendimiento` y `rendimiento_pct`.
- **Test.** `tests/base/inversiones.test.ts`:
  - El mismo FCI con 1.000 cuotapartes en una cuenta y 500 en otra da una fila con 1.500 y la suma de los costos (C127, C135).
  - El ejemplo de C139: 10 a $ 100 y 5 a $ 80 con precio $ 90 dan $ 93,33, $ 1.400, $ 1.350 y −$ 50 (−3,6%).
  - Un FCI con valor publicado 1.090 cada 1.000 da precio actual 1,09, y una ON a 102,5 cada 100 da 102,5 (C140).
  - Filtrar por persona deja solo sus cuentas. Filtrar por cuenta deja solo esa cuenta. Con los dos, vale la cuenta (C130).
  - Los totales separan pesos y dólares, y una moneda sin posiciones no trae fila (C131, C24).
  - Sin precio, el valor, el precio actual y el rendimiento son null; en los totales, el valor es parcial y cuenta los instrumentos sin precio una sola vez (C132, C37).
  - Un miembro solo ve lo suyo por RLS, como en `posicion` (`security invoker`).
- **Depende de** nada.

**T2. Vista `operacion_vigente`.** En la misma migración o en una nueva si T1 ya se commiteó.
- Columnas: `id`, `cuenta_id`, `persona_id`, `instrumento_id`, `tipo`, `fecha`, `orden`, `cantidad`, `precio_unitario`, `comision`, `moneda`, `invertido`, `valor`, `rendimiento` y `rendimiento_pct`.
- **Test.** `tests/base/operacion-vigente.test.ts`:
  - Las dos compras de C141 con su invertido (incluida la comisión), su valor y su rendimiento, en orden de fecha.
  - Una venta aparece con `invertido`, `valor` y `rendimiento` en null, y las compras siguen completas (C142).
  - Una cuenta que vendió todo y volvió a comprar trae solo las operaciones desde la recompra (C143).
  - Dos compras el mismo día salen en el orden de carga.
  - Sin precio, `valor` y `rendimiento` son null y nunca 0 (C37).
  - Una ON calcula lo invertido cada 100 de valor nominal.
- **Depende de** nada.

### Fase 2. Datos

**T3. Repositorio y consultas.** `tipos-base.ts` (con `npm run db:tipos`), `repositorio.ts`, `consultas.ts` y `tests/interfaz/repositorio-falso.ts`.
- Métodos nuevos: `inversiones(filtro)`, `totalesDeInversiones(filtro)` y `operacionesVigentes(instrumentoId)`. Hooks nuevos: `useInversiones(filtro)` y `useOperacionesVigentes(instrumentoId)`, con claves de consulta que se invalidan después de cada cambio, como las demás (C13).
- **Test.** `src/datos/repositorio.test.ts`: cada método llama a la función o vista correcta con los parámetros que corresponden, sin mandar los filtros vacíos. `src/datos/consultas.test.tsx`: después de guardar una operación, Inversiones vuelve a pedir los datos.
- **Depende de** T1 y T2.

**T4. Filtros compartidos.** `src/componentes/Filtros.tsx`, sacados de `Operaciones.tsx`.
- **Test.** `src/componentes/Filtros.test.tsx`: elegir una persona deja solo sus cuentas en el filtro de cuenta; un id que no existe se ignora y se ve el aviso "Esa persona ya no existe" o "Esa cuenta ya no existe". `operaciones.test.tsx` sigue pasando sin cambios (C15).
- **Depende de** nada.

### Fase 3. Pantallas

**T5. La pantalla Inversiones.** `src/rutas.ts` (`RUTAS.inversiones` y `rutaDeInversiones`), `src/App.tsx` y `src/pantallas/inversiones/Inversiones.tsx`.
- Filtros arriba, después los totales por moneda, después un grupo por tipo con su título y su encabezado, y en cada grupo una fila por instrumento ordenada por ticker.
- **Test.** `src/pantallas/inversiones/inversiones.test.tsx`:
  - Hay una fila por instrumento con sus siete datos (C127, C139).
  - Los grupos van con su título, los tipos sin nada no aparecen y dentro de cada grupo las filas van por ticker (C128).
  - El encabezado de un FCI dice "Cuotapartes", "VCP promedio" y "VCP actual", y el de una ON dice "Precio c/100 VN" (C140).
  - Los totales van en un renglón por moneda (C131).
  - El valor parcial muestra cuántos instrumentos no tienen precio y no muestra rendimiento (C132).
  - Se ven los dos mensajes de vacío, con quitar el filtro y con "Nueva operación" (C133).
  - Al abrir `/inversiones?persona=…` ya está filtrado (C134).
  - "Falta el código CAFCI" se muestra en la fila (C136).
- **Depende de** T3 y T4.

**T6. El detalle de un instrumento.** `src/pantallas/inversiones/DetalleDeInversion.tsx`. Se muda `EvolucionDeLaPosicion` desde `PosicionDeCuenta.tsx`.
- **Test.** En `inversiones.test.tsx`, más `evolucion.test.tsx`, que se muda desde `cuentas/`:
  - Al abrir la fila se ve el título de cada cuenta con su dueño, su subtotal y el enlace a sus operaciones. Al tocar la fila de nuevo se cierra (C129).
  - Cada compra muestra fecha, cantidad, precio, invertido, valor y rendimiento, sin ticker (C141).
  - Una venta va marcada y en orden, sin valor ni rendimiento, y con la nota literal de C142. Sin ventas, no hay nota.
  - Sin precio, cada compra dice "Sin precio" (C37).
  - El botón "Ver evolución" está en el título de la cuenta, no en la fila ni en las compras (C137, C114).
  - Con el filtro de cuenta, el detalle muestra solo esa cuenta (C130).
  - Lo que devuelve la base se muestra tal cual: no hace falta repetir C143 en la pantalla.
- **Depende de** T5.

**T7. La cuenta sin posición.** `src/pantallas/cuentas/Cuentas.tsx`. Se borra `PosicionDeCuenta.tsx`.
- **Test.** `src/pantallas/cuentas/cuentas.test.tsx`: el detalle no tiene la sección "Posición", tiene "Ver sus inversiones" con la dirección `/inversiones?cuenta=<id>` y "Nueva operación" con la cuenta elegida (C138).
- **Depende de** T5 y T6.

**T8. El menú.** `src/componentes/Estructura.tsx` y `src/estilos/estructura.css`.
- **Test.** `src/componentes/Estructura.test.tsx`:
  - El orden es Resumen, Gastos, Ingresos, Operaciones, Inversiones, Tablas Mant., Pesaje (si está activo) y Salir, y las cuatro tablas no están sueltas (C123, C44).
  - Tocar "Tablas Mant." despliega las cuatro en orden, con `aria-expanded` en true, y tocarlo de nuevo las pliega (C124).
  - En `/cuentas/<id>` arranca desplegado y "Cuentas" tiene `aria-current="page"` (C125).
  - Se abre con Enter, se recorre con Tab y se cierra con Escape, que devuelve el foco al botón (C126).
- **Depende de** T5, por la ruta de Inversiones.

**T9. Estilos de Inversiones.** `src/estilos/componentes.css`.
- La grilla con `subgrid` en la notebook. En el celular, la tarjeta, con los campos que se ven cerrada y los que se ven al abrirla (C144). Las compras van en dos renglones.
- **Test.** En `inversiones.test.tsx`, que los campos que la tarjeta cerrada esconde lleven la clase que los oculta en el celular. El resto es **solo navegador** (C144 y C126 visual), y queda para `verify-after-changes` en 375 px y en 1280 px.
- **Depende de** T6.

### Fase 4. Documentos y semilla

**T10. Semilla y documentos.** `supabase/seed.sql`, `docs/modelo-de-datos.md` y `DESIGN.md` (sección 10, con la tarjeta de Inversiones y el desplegable del menú).
- La semilla suma, con datos ficticios, una segunda compra y una venta de un instrumento que ya existe, y el mismo instrumento en una segunda cuenta, para que la copia de prueba muestre el detalle completo.
- **Test.** `tests/base/semillas.test.ts`: la semilla carga y `inversiones()` devuelve al menos un instrumento con dos cuentas. `sin-datos-del-grupo.test.ts` sigue pasando.
- **Depende de** T1 y T2.

Después de T10 sigue `verify-after-changes`. Ahí se fusiona el cambio en la spec principal: C12, C34, C37, C39 y C114 quedan modificados, y en "Entra" la posición por cuenta pasa a ser la pantalla Inversiones.

## 8. Cobertura

| Criterio | Tarea | Test |
|---|---|---|
| C123 | T8 | `Estructura.test.tsx`, el orden del menú |
| C124 | T8 | `Estructura.test.tsx`, desplegar y plegar |
| C125 | T8 | `Estructura.test.tsx`, desplegado en una pantalla de tablas |
| C126 | T8, T9 | `Estructura.test.tsx` con el teclado y `aria-expanded`. Cómo se ve en celular y notebook: **solo navegador** |
| C127 | T1, T5 | `inversiones.test.ts` (suma entre cuentas), `inversiones.test.tsx` (fila) |
| C128 | T5 | `inversiones.test.tsx`, los grupos y el orden |
| C129 | T6 | `inversiones.test.tsx`, el detalle por cuenta |
| C130 | T1, T4, T6 | `inversiones.test.ts` (filtros en la base), `Filtros.test.tsx`, `inversiones.test.tsx` (detalle filtrado) |
| C131 | T1, T5 | `inversiones.test.ts` (totales por moneda), `inversiones.test.tsx` |
| C132 | T1, T5 | `inversiones.test.ts` (parcial y sin rendimiento), `inversiones.test.tsx` |
| C133 | T5 | `inversiones.test.tsx`, los dos vacíos |
| C134 | T5 | `inversiones.test.tsx`, el filtro en la dirección |
| C135 (modifica C12) | T1 | `inversiones.test.ts`, la suma de los costos por cuenta |
| C136 (modifica C34, C37 y C39) | T5, T6 | `inversiones.test.tsx`, el valor con fecha, "Sin precio" y "Falta el código CAFCI" |
| C137 (modifica C114) | T6 | `evolucion.test.tsx` mudado, con el botón en el título de la cuenta |
| C138 | T7 | `cuentas.test.tsx` |
| C139 | T1, T5 | `inversiones.test.ts` (los números del ejemplo), `inversiones.test.tsx` (las columnas) |
| C140 | T1, T5 | `inversiones.test.ts` (unidad del FCI y de la ON), `inversiones.test.tsx` (encabezados) |
| C141 | T2, T6 | `operacion-vigente.test.ts` y `inversiones.test.tsx` |
| C142 | T2, T6 | `operacion-vigente.test.ts` (venta en null) e `inversiones.test.tsx` (nota) |
| C143 | T2 | `operacion-vigente.test.ts`, la recompra |
| C144 | T9 | `inversiones.test.tsx`, las clases. La tarjeta: **solo navegador** |

Todos los criterios tienen al menos un test automático. C126 y C144 además se miran en el navegador, porque una parte es solo visual.
