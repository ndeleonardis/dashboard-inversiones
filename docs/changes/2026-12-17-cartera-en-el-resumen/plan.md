# Plan del cambio: el Resumen muestra lo que hay en cartera

> Cambio sobre la v2. Fecha 2026-12-18. Implementa la spec `docs/changes/2026-12-17-cartera-en-el-resumen/spec.md`. La spec dice qué se construye. Este plan dice cómo, con qué herramientas y en qué orden.
>
> Aprobado el 2026-12-18. Implementado (T1 a T6), verificado en el navegador con el repositorio falso en 360 y 1280 px, revisado con /code-review (se arregló la letra del total) y cerrado el mismo día con la fusión en la spec principal. Falta mirarlo con la cartera real en el celular al publicar.

## 1. Objetivo

Que el bloque Inversiones del Resumen muestre cada activo en cartera una sola vez, con su valor y su rendimiento, en una tarjeta por moneda con su total, con los mismos números que Inversiones sin filtro.

## 2. Contexto del problema

Hoy el bloque muestra una tarjeta "Todo el grupo" y una por persona, con costo, valor y rendimiento por moneda (C40). Contesta cuánto tiene cada uno, cuando la pregunta del Resumen es qué hay en cartera y cuánto vale. Para eso hoy hay que ir a Inversiones.

## 3. Spec de referencia

`docs/changes/2026-12-17-cartera-en-el-resumen/spec.md`, aprobada el 2026-12-18 (C193 a C200).

## 4. Código existente

- **Se reusa.**
  - Las funciones de la base `inversiones` y `totales_de_inversiones`, llamadas sin persona ni cuenta. Ya suman entre cuentas, dejan afuera lo vendido del todo (la vista `posicion` filtra `cantidad > 0`), devuelven el valor en null sin precio y el rendimiento en null con un total parcial (C41, C42).
  - `useInversiones(filtro)` de `src/datos/consultas.ts`. Con `{}` usa la misma clave de caché que Inversiones sin filtro, así las dos pantallas leen los mismos datos. Las altas ya invalidan todas las consultas.
  - `ValorActual` (con `fecha` y `sinPrecio`), `FechaDelValor`, `Rendimiento`, `Carga`, el `Dato` destacado y la `Tarjeta` de `Resumen.tsx`, `NOMBRE_DE_MONEDA`, `MONEDAS`, `compararTextos` y `estaDesactualizado`.
  - El vacío de Inversiones (`SinInversiones` sin filtro: "Todavía no hay inversiones. Se suman al cargar una compra." con el enlace a Nueva operación).
  - La clase `enlace-secundario` de Gastos para el enlace chico.
  - `tests/interfaz/repositorio-falso.ts`, que ya sirve `inversiones` y `totales` por filtro (la clave `"|"` es sin filtro), y `abrir-app.tsx` con `TIPOS_DE_INSTRUMENTO`.
- **Se toca.**
  - `src/pantallas/Resumen.tsx`: se reescribe `BloqueDeInversiones` y se borran `porPersona`, `Invertidos` y los tipos que solo usaban ellos.
  - `src/pantallas/resumen.test.tsx`: el dato de ejemplo `INVERSIONES` pasa de las vistas por persona a `inversiones` y `totales`. Se borran los tests de las tarjetas por persona (C23 viejo y C40) y se reemplazan por los de este cambio. C41 y C42 se siguen probando en el total y en cada activo.
  - `src/pantallas/inversiones/Inversiones.tsx`: el vacío sin filtro sale a un componente compartido.
  - `src/estilos/componentes.css`, `DESIGN.md` (sección 10) y el comentario de arriba de `Resumen.tsx`.
- **No se toca.** La base (ni migraciones ni semillas), el repositorio real, el bloque del mes y sus selectores, los últimos movimientos.

## 5. Stack y arquitectura

Sin cambios de stack: React 19, React Router, TanStack Query, CSS propio con los tokens de `DESIGN.md`. Tests con **Vitest** y Testing Library sobre el repositorio falso. Desde PowerShell, porque desde Git Bash Vitest falla por la mayúscula de `C:`.

| Decisión | Alternativa descartada y por qué |
|---|---|
| El bloque pide `inversiones` y `totales_de_inversiones` sin filtro, lo mismo que Inversiones | Una vista nueva por instrumento para el Resumen: duplica la cuenta y el riesgo es justo que los dos números no coincidan |
| Las vistas `invertido_por_persona` e `invertido_grupo` quedan en la base, aunque la app deje de usarlas | Borrarlas ahora: pide una migración para subir al real sin ninguna ganancia visible, y `db:subir` no anda desde esta PC. Se pueden borrar en un cambio de limpieza |
| El orden por valor (C194) se hace en la pantalla, al armar cada tarjeta | Ordenar en la base: pide migración y cambia el orden de Inversiones, que va por ticker |
| Cada tarjeta es una lista (`ul`), un renglón por activo con el ticker y el nombre a la izquierda y las cifras a la derecha | Una tabla: con tres columnas no entra cómoda en 360 px, y el patrón de tabla de Inversiones está pensado para siete |
| El total va en el `Dato` destacado de la tarjeta, como "Queda para invertir" en el bloque del mes | Un renglón más de la lista: el total se confundiría con un activo |
| La fecha del valor se pasa a `ValorActual` solo si el valor está desactualizado (C197) | Mostrarla siempre: alarga cada renglón, y la fecha ya está en Inversiones |
| El vacío sin filtro de Inversiones sale a un componente compartido (`TodaviaSinInversiones`) | Copiar el texto en el Resumen: los dos vacíos se desfasan al primer cambio |

## 6. Guardas de la constitución

| Regla | Guarda |
|---|---|
| 1. Español | Los textos nuevos están en el código en español y los tests los buscan textuales ("Ver de quién es cada uno", "Total", "Todavía no hay inversiones"). |
| 2. Nunca sumar pesos con dólares | La pantalla no suma nada: cada total viene de `totales_de_inversiones`, una fila por moneda. Cada tarjeta filtra por `moneda`, que en el tipo de la fila es el enum de la base. Test de T2: la tarjeta de pesos no tiene ningún "US$" y la de dólares ningún monto en pesos. El test de C24 sigue corriendo sobre la pantalla entera. |
| 3. Datos reales solo en la base | Los datos de los tests son ficticios (Ana, Beto y tickers de ejemplo). No se tocan semillas. `tests/base/semillas.test.ts` y `sin-datos-del-grupo.test.ts` siguen corriendo. |
| 4. Toda operación tiene cuenta | No se toca. Lo siguen guardando las restricciones de la base. El bloque lee posiciones, que salen de operaciones con cuenta. |
| 5. Sin precio no es cero | `ValorActual` recibe el valor como `number \| null` y sin precio escribe "Sin precio". Test de T1: un activo sin precio dice "Sin precio", su renglón no tiene "$ 0,00" ni rendimiento. Test de T2: el total con un activo sin precio dice "Parcial" y no muestra rendimiento. |
| 6. Nada específico de un grupo en el código | El bloque no nombra personas, cuentas ni instrumentos: todo sale de los datos. Test de T1: el bloque no muestra nombres de persona. |
| 7. Secretos solo en `.env` | No se agrega configuración ni servicios. Sin cambios. |

## 7. Lista de tareas

Cada tarea: primero el test, que tiene que fallar, después el código, la suite completa (`npm run verificar` desde PowerShell) y un commit con el id de la tarea.

### T1. Lo que hay en cartera, por moneda

- **Archivos.** `src/pantallas/Resumen.tsx`, `src/pantallas/resumen.test.tsx`.
- **Qué hace.** `BloqueDeInversiones` usa `useInversiones({})` y la lista de instrumentos, para el ticker y el nombre. Arma una tarjeta por moneda, pesos primero, solo con las monedas que tienen activos, cada una con el nombre de la moneda como título. Cada activo es un renglón con su ticker, su nombre, `ValorActual` y `Rendimiento`. Orden: valor de mayor a menor; los que no tienen precio van al final; empates y sin precio, por ticker. Se borran las tarjetas por persona y la de "Todo el grupo". Cambia la nota de la sección ("Lo que hay en cartera, de todos, con el último precio conocido de cada instrumento."). Se actualiza el dato de ejemplo `INVERSIONES` y el test de C24.
- **Tests.**
  - C193: con dos activos en pesos y uno en dólares, el bloque tiene las tarjetas "Pesos" y "Dólares", cada una con sus tickers, nombres, valor y rendimiento. No hay tarjeta "Todo el grupo" ni nombres de persona. El repositorio recibe el pedido de inversiones sin persona ni cuenta.
  - C193: con activos solo en pesos, el bloque no tiene tarjeta "Dólares".
  - C194: el orden es por valor de mayor a menor; con el mismo valor, por ticker; los que no tienen precio van al final, por ticker.
  - C196: un activo sin precio dice "Sin precio", sin "$ 0,00" y sin porcentaje en su renglón.
- **Depende de.** Nada.

### T2. El total de cada moneda

- **Archivos.** `src/pantallas/Resumen.tsx`, `src/pantallas/resumen.test.tsx`.
- **Qué hace.** Cada tarjeta cierra con un `Dato` destacado, "Total", con el `ValorActual` del total de esa moneda (con `sinPrecio`) y su `Rendimiento`, tomados de `totales_de_inversiones` sin filtro.
- **Tests.**
  - C195: el total de cada tarjeta es el de su moneda, con valor y rendimiento.
  - C195 y C41: con un activo sin precio, el total dice "Parcial: 1 instrumento sin precio" y no tiene porcentaje (C42).
  - Regla 2: la tarjeta de pesos no tiene "US$", y en la de dólares todos los montos llevan "US$".
- **Depende de.** T1.

### T3. El valor desactualizado

- **Archivos.** `src/pantallas/Resumen.tsx`, `src/pantallas/resumen.test.tsx`.
- **Qué hace.** A `ValorActual` de cada activo se le pasa la fecha del valor solo si `estaDesactualizado` es verdadero. Si no, va null y el renglón no muestra fecha.
- **Tests.**
  - C197: un activo con valor de hoy no muestra "Valor al". Uno con valor de hace 30 días muestra "Valor al" con su fecha y "desactualizado". Las fechas se arman relativas a hoy (`hoy()` de `src/dominio/fechas.ts` y una resta de días en el test), así el test no vence.
- **Depende de.** T1.

### T4. El enlace a Inversiones y los mismos números

- **Archivos.** `src/pantallas/Resumen.tsx`, `src/pantallas/resumen.test.tsx`.
- **Qué hace.** Debajo de las tarjetas, un enlace chico en `enlace-secundario`, "Ver de quién es cada uno", lleva a `RUTAS.inversiones`, sin filtro.
- **Tests.**
  - C198: al tocar el enlace se abre Inversiones, con los filtros de persona y cuenta vacíos.
  - C193: con los mismos datos, el valor y el rendimiento de cada ticker en el Resumen son los mismos que en su fila de Inversiones sin filtro, y el total de cada moneda es el de la tabla de totales de Inversiones.
- **Depende de.** T2.

### T5. Un grupo sin inversiones

- **Archivos.** `src/pantallas/inversiones/Inversiones.tsx`, un componente nuevo `src/componentes/TodaviaSinInversiones.tsx`, `src/pantallas/Resumen.tsx`, `src/pantallas/resumen.test.tsx`.
- **Qué hace.** El vacío sin filtro de Inversiones pasa a `TodaviaSinInversiones`, que usan las dos pantallas. Sin activos, el bloque del Resumen muestra ese vacío, sin tarjetas ni el enlace "Ver de quién es cada uno".
- **Tests.**
  - C199: sin inversiones, el bloque dice "Todavía no hay inversiones." y tiene el enlace "Nueva operación" a `RUTAS.operacionNueva`. No hay tarjetas "Pesos" ni "Dólares" en el bloque ni ningún "$ 0,00".
  - El test de C133 de Inversiones sigue pasando sin cambios.
- **Depende de.** T1.

### T6. Estilos, celular y documentación

- **Archivos.** `src/estilos/componentes.css`, `DESIGN.md` (sección 10, "Resumen"), el comentario de arriba de `src/pantallas/Resumen.tsx`.
- **Qué hace.** Estilo del renglón de activo. El ticker en semibold con el nombre debajo en `--color-text-secondary`, a la izquierda, con `min-width: 0` para que un nombre largo corte renglón y no empuje las cifras. El valor y el rendimiento a la derecha, uno debajo del otro, tabulares y sin cortar. Separador fino entre renglones. Sin desplazamiento de costado en 360 px. En la notebook el bloque sigue al lado del bloque del mes. `DESIGN.md` describe el bloque. El PRD no cambia: su principio "se ve por persona y para todo el grupo" se cumple en Inversiones y en el bloque del mes.
- **Tests.** Solo navegador (C200): en 360 px cada activo ocupa un renglón y no hay desplazamiento de costado; en 1280 px los dos bloques van lado a lado. Queda para `verify-after-changes`, con la cartera real mirada en el celular.
- **Depende de.** T1 a T5.

## 8. Cobertura

| Criterio | Tarea | Test |
|---|---|---|
| C193 | T1, T4 | Tarjetas por moneda sin personas ni "Todo el grupo", pedido sin filtro, moneda sin activos sin tarjeta (T1). Mismos números que Inversiones sin filtro (T4) |
| C194 | T1 | Orden por valor, empates y sin precio al final por ticker |
| C195 | T2 | Total por moneda con valor y rendimiento; parcial sin rendimiento |
| C196 | T1 | "Sin precio", sin "$ 0,00" ni porcentaje |
| C197 | T3 | Sin fecha con valor de hoy; fecha y "desactualizado" con valor de hace 30 días |
| C198 | T4 | El enlace abre Inversiones sin filtros |
| C199 | T5 | Vacío con "Nueva operación", sin tarjetas ni "$ 0,00" |
| C200 | T6 | **Solo navegador**: 360 px sin desplazamiento de costado, 1280 px en dos columnas |
