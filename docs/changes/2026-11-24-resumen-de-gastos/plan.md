# Plan del cambio: resumen visual de los gastos del mes

> Cambio sobre la v1. Fecha 2026-11-24. Implementa la spec `docs/changes/2026-11-24-resumen-de-gastos/spec.md`.

## 1. Objetivo

Que la pantalla de Gastos muestre, arriba de la grilla, el reparto del mes por categoría en una moneda a la vez, y que tocar una categoría filtre la grilla.

## 2. Contexto del problema

Hoy la pantalla de Gastos es una grilla de tarjetas. Para saber cuánto se fue en cada categoría hay que sumar a ojo, y no se ve cuál pesa más.

## 3. Spec de referencia

`docs/changes/2026-11-24-resumen-de-gastos/spec.md`.

## 4. Código existente

**Se reusa.**

- `ListaDeGastos` en `src/pantallas/gastos/Gastos.tsx`, que ya lee los gastos del mes con `delMes('gasto', mes)` y las categorías con `tipo_gasto`. El gráfico usa esas mismas filas, así que no hace falta otra consulta.
- `useMesDeLaRuta` y `SelectorDeMes`, con el mes en la dirección (`?mes=2026-11`).
- `Monto` y `formatearMonto`, que no dejan mostrar un monto sin su moneda.
- `MONEDAS` y `NOMBRE_DE_MONEDA` de `src/dominio/moneda.ts`.
- El patrón de botones con `aria-pressed` del selector de persona del Resumen (`.carrusel`).
- `abrirApp` y `crearRepositorioFalso` de `tests/interfaz/`, y `vi.spyOn(repositorio, …).mockRejectedValue` para simular una lectura que falla.

**Se toca.**

- `src/dominio/`: un módulo nuevo, `reparto.ts`, y una función nueva en `formato.ts`.
- `src/componentes/`: un componente nuevo, `RepartoDeGastos.tsx`.
- `src/componentes/SelectorDeMes.tsx`: `useMesDeLaRuta` puede soltar otros datos de la dirección al cambiar de mes.
- `src/pantallas/gastos/Gastos.tsx`: la lista y el enlace de volver del detalle.
- `src/estilos/componentes.css` y la sección de ajustes de LemonHouse en `DESIGN.md`.
- Tests: `reparto.test.ts` y `formato.test.ts` nuevos o ampliados, `RepartoDeGastos.test.tsx` nuevo y `gastos.test.tsx`.

**No se toca.** La base (no hay migración), el Resumen, Ingresos, las categorías y el alta y la edición de gastos.

## 5. Stack y arquitectura

El stack no cambia. Los tests corren con Vitest: los de dominio solos y los de pantalla con Testing Library y el repositorio falso. No hay tests de base, porque no se toca la base.

| Decisión | Alternativa descartada y por qué |
|---|---|
| **El reparto se calcula en la pantalla, con las mismas filas que muestra la grilla**, en una función pura de `src/dominio/reparto.ts` | Una función nueva en la base (`gastos_por_categoria`), como el Resumen. Pide una migración que hay que subir al real antes de publicar, una copia en el repositorio falso y una segunda lectura que podría no coincidir con la grilla. C98 pide que las tarjetas filtradas sumen lo mismo que la barra, y con las mismas filas eso sale solo. Un mes se lee entero (`delMes`), así que no hay filas cortadas |
| **La suma va en centavos enteros (`BigInt`), leídos del texto del monto** | Sumar con `Number`. `0,10 + 0,20` da `0,30000000000000004`. La base guarda hasta 2 decimales (`gasto_monto_decimales`), así que en centavos la suma es exacta |
| **La moneda y la categoría elegidas van en la dirección** (`?mes=2026-11&moneda=USD&categoria=<id>`), como el mes y la persona del Resumen | Guardarlas solo en la pantalla. Se pierden al recargar y al volver con el botón de atrás del navegador |
| **Al cambiar de mes se sueltan `moneda` y `categoria`.** `useMesDeLaRuta` recibe qué datos soltar | Dejarlas. La categoría del mes anterior puede no existir en el nuevo, y la moneda tiene que volver a elegirse según C92 |
| **Una moneda o categoría de la dirección que no está en el reparto del mes se ignora.** La moneda vuelve a la inicial y la grilla queda sin filtro | Mostrar un aviso. Pasa solo con una dirección vieja o al borrar el último gasto de la categoría, y la spec pide quitar el filtro (sección 7) |
| **Las barras son botones de HTML con el ancho por estilo**, no un dibujo SVG | Un SVG como el de Pesaje. Un botón ya se toca, se enfoca con el teclado, anuncia `aria-pressed` y deja el nombre largo cortarse con puntos suspensivos. Las barras horizontales no necesitan ejes |
| **El largo de la barra es relativo a la categoría más grande**, que ocupa todo el ancho. El porcentaje escrito es sobre el total del mes | Largo relativo al total. Con una categoría al 38% la barra más larga no llegaría ni a la mitad, y las chicas casi no se verían |
| **El porcentaje va sin decimales y sin espacio** ("38%"), como el rendimiento ("+12,5%"), y entre 0 y 1% dice "menos de 1%" | Un decimal. Con montos al lado no suma información, y ocupa lugar en el celular |
| **Empate en el total: se ordena por nombre de categoría** | Dejarlo al orden de lectura. Cambiaría de una carga a otra y rompería los tests |
| **"Volver a Gastos" desde el detalle lleva al mes del gasto** (C101). El filtro no se mantiene | Mantener el filtro. La spec lo deja abierto, y llevarlo pide pasar la dirección completa al detalle. Con el botón de atrás del navegador el filtro igual se conserva, porque va en la dirección |

## 6. Guardas de la constitución

| Regla | Guarda en este cambio |
|---|---|
| 1. Español | Los textos nuevos ("Moneda del gráfico", "menos de 1%", "Quitar filtro") van en la pantalla. Los tests de pantalla los buscan por su texto en español (T3 a T6) |
| 2. Nunca sumar pesos con dólares | `repartoDelMes` pide la moneda como `Moneda` y solo suma las filas de esa moneda. Tipo de dato y test de T1 con un mes mezclado: el total de pesos no cambia al sumar un gasto en dólares. El componente recibe una sola moneda y todo monto pasa por `Monto` (T3). Test de pantalla de T4: con el selector en Pesos no aparece ningún "US$" en el gráfico |
| 3. Datos reales solo en la base | No hay semillas ni datos nuevos. Siguen las guardas de `tests/repo/guardas.test.ts` |
| 4. Toda operación tiene cuenta | No aplica. El cambio no toca operaciones |
| 5. Sin precio no es cero | No aplica: los gastos no tienen precio. Lo análogo es no dibujar ceros: un mes sin gastos no tiene gráfico (C93) y un error de lectura no dibuja barras en cero. Tests de T4 |
| 6. Nada específico de un grupo | Las categorías salen de `tipo_gasto`. Los tests crean las suyas ("Comida", "Servicios"), y el detector de `guardas.test.ts` sigue corriendo sobre el código nuevo |
| 7. Secretos solo en `.env` | No hay secretos nuevos. Sigue la guarda de `guardas.test.ts` |

## 7. Lista de tareas

### T1. El reparto del mes

- **Archivo.** `src/dominio/reparto.ts` (nuevo) y `src/dominio/reparto.test.ts`.
- **Qué hace.**
  - `repartoDelMes(gastos, moneda, nombres)` devuelve una fila por categoría con gastos en esa moneda: `{ categoriaId, nombre, total, fraccion }`. `total` es texto decimal exacto (`"1234.56"`), `fraccion` es el número entre 0 y 1 sobre el total del mes en esa moneda. De mayor a menor, y por nombre si empatan.
  - `monedasDelMes(gastos)` devuelve las monedas con gastos, en el orden de `MONEDAS`.
  - `monedaInicial(monedas, pedida)` devuelve la pedida si está en la lista, si no Pesos si está, si no Dólares. Sin monedas, `null`.
- **Test.**
  - C90: tres categorías con dos gastos cada una suman bien y salen de mayor a menor. Las fracciones suman 1. Empate, ordenado por nombre.
  - C91: en un mes mezclado, el reparto en pesos no incluye el gasto en dólares y su total no cambia al sumarlo.
  - C92: `monedaInicial` con las dos monedas da ARS, solo con dólares da USD, con una pedida que existe da esa, con una que no existe da la inicial, y sin gastos da `null`.
  - Exactitud: `0.10 + 0.20` da `"0.30"`, y un monto sin decimales (`"1500"`) suma bien.
  - C96: el nombre sale de `nombres`, así que uno renombrado sale renombrado.
  - Sección 7: con una sola categoría, la fracción es 1.
- **Depende de.** Nada.

### T2. El porcentaje de una parte

- **Archivo.** `src/dominio/formato.ts` y `formato.test.ts`.
- **Qué hace.** `formatearParte(fraccion)`: sin signo y sin decimales ("38%"). Si es mayor que 0 y menor que 0,01, devuelve "menos de 1%". Uno entero da "100%".
- **Test.** C90 (0,38 da "38%" y 1 da "100%") y C97 (0,004 da "menos de 1%", 0,005 no da "1%" sino "menos de 1%", 0,01 da "1%"). Agregado al verificar: 0,995 y 0,999 dan "más de 99%", 0,994 da "99%" y 1 da "100%".
- **Depende de.** Nada.

### T3. El componente del gráfico

- **Archivo.** `src/componentes/RepartoDeGastos.tsx` (nuevo) y `RepartoDeGastos.test.tsx`.
- **Qué hace.** Recibe el reparto, la moneda, las monedas del mes, la categoría elegida y dos avisos (`alElegirMoneda`, `alElegirCategoria`). Dibuja:
  - Si hay dos monedas, un grupo de botones "Pesos" y "Dólares" con `aria-pressed`, etiquetado "Moneda del gráfico". Si hay una, un texto con la moneda ("En dólares").
  - Una lista de botones, una por categoría, con el nombre, el `Monto` y `formatearParte`. Debajo de cada texto, la barra, con el ancho relativo a la mayor y un mínimo visible. La elegida lleva `aria-pressed="true"`.
  - Tocar la barra elegida avisa `alElegirCategoria('')`, para quitar el filtro.
- **Test.**
  - C90: con tres categorías, los botones salen en orden y cada uno tiene nombre, "$ …" y "…%".
  - C91: con dos monedas aparece el grupo de Pesos y Dólares, y tocar Dólares avisa `USD`. En pesos, ningún texto del gráfico dice "US$".
  - C92: con una sola moneda no hay botones de moneda y se lee "En dólares".
  - C97: una categoría de 0,4% dice "menos de 1%" y su barra tiene ancho mayor que cero.
  - C98 y C99: tocar una barra avisa su id, y tocar la elegida avisa `''`.
- **Depende de.** T1 y T2.

### T4. El gráfico en la pantalla de Gastos

- **Archivo.** `src/pantallas/gastos/Gastos.tsx` y `gastos.test.tsx`.
- **Qué hace.** En `ListaDeGastos`, entre el selector de mes y la grilla, el gráfico con las filas del mes. La moneda sale de `?moneda=` pasada por `monedaInicial`, y elegir otra la escribe en la dirección sin sumar al historial. Sin gastos, no se dibuja (queda el "No hay gastos en …" de hoy).
- **Test.**
  - C90: con gastos de Comida y Servicios en pesos, el gráfico muestra las dos barras con sus totales.
  - C91 y regla 2: con gastos en las dos monedas, arranca en Pesos sin "US$" en el gráfico. Al tocar Dólares muestra el total en dólares y la dirección dice `moneda=USD`.
  - C92: un mes solo con dólares arranca en Dólares sin botones de moneda.
  - C93: un mes sin gastos no tiene gráfico ni botones de moneda, y dice "No hay gastos en …".
  - C94: al pasar al mes anterior, el gráfico muestra los totales de ese mes.
  - C95: después de editar el monto de un gasto y de borrar otro, al volver a la lista los totales cambiaron.
  - C96: con una categoría renombrada en el repositorio, la barra lleva el nombre nuevo.
  - Errores: si `listarDelMes` falla, se ve el error de siempre y no hay gráfico.
- **Depende de.** T3.

### T5. Filtrar la grilla desde el gráfico

- **Archivo.** `src/componentes/SelectorDeMes.tsx`, `src/pantallas/gastos/Gastos.tsx` y `gastos.test.tsx`.
- **Qué hace.**
  - `useMesDeLaRuta({ soltar: ['moneda', 'categoria'] })`: al cambiar de mes borra esos datos de la dirección. Sin la opción, se comporta como hoy (el Resumen no cambia).
  - Tocar una barra escribe `?categoria=<id>`. La grilla muestra solo los gastos de esa categoría en la moneda del gráfico. Arriba de la grilla, el texto "Súper, en pesos" y el botón "Quitar filtro".
  - Elegir otra moneda borra `categoria`.
  - Una `categoria` que no está en el reparto del mes se ignora.
- **Test.**
  - C98: con dos gastos de Comida en pesos, uno de Comida en dólares y uno de Servicios, tocar Comida deja dos tarjetas y la barra queda con `aria-pressed="true"`.
  - C99: se lee "Comida, en pesos". "Quitar filtro" y tocar de nuevo la barra devuelven las cuatro tarjetas.
  - C100: con el filtro puesto, pasar de mes o tocar Dólares quita el filtro y la dirección ya no tiene `categoria`.
  - Errores: abrir `/gastos?mes=…&categoria=<id de una categoría sin gastos en el mes>` muestra la grilla entera.
  - Sin cambios: el test del Resumen que cambia de mes con una persona elegida sigue pasando (la persona se queda).
- **Depende de.** T4.

### T6. Volver del detalle al mes del gasto

- **Archivo.** `src/pantallas/gastos/Gastos.tsx` y `gastos.test.tsx`.
- **Qué hace.** En `EditarGasto`, cuando el gasto ya se leyó, "Volver a Gastos" lleva a `rutaDelMes(RUTAS.gastos, gasto.fecha)`. Mientras carga o si no existe, a `/gastos` como hoy.
- **Test.** C101: desde un gasto de marzo de 2026, "Volver a Gastos" lleva a `?mes=2026-03` y muestra la lista de ese mes.
- **Depende de.** Nada. Va después de T5 para no pisar el mismo archivo.

### T7. Estilos y guía visual

- **Archivo.** `src/estilos/componentes.css` y `DESIGN.md` (sección de ajustes de LemonHouse).
- **Qué hace.**
  - Las barras en la tinta de la marca (`--color-surface-active`), sobre un riel en el color de superficie, con un mínimo de 4 px. La elegida resalta y las demás bajan de intensidad.
  - El nombre se corta con puntos suspensivos sin tapar el monto.
  - El selector de moneda es una píldora con dos opciones, y la elegida va en negro como en el carrusel de personas. La app no tenía un estilo de dos opciones para reusar.
  - En 360 px de ancho no hay desplazamiento de costado. Solo usa tokens. La app no tiene tema oscuro, así que no hay uno que respetar.
  - En `DESIGN.md`, un párrafo que describe el gráfico de reparto.
- **Test.** **Solo navegador** (`verify-after-changes`): ver el gráfico en el celular (360 px) y en la notebook, con un nombre de categoría largo, una categoría de menos del 1% y la barra elegida. La suite completa sigue en verde.
- **Depende de.** T3.

### T8. Volver desde Nuevo gasto al mes que se miraba

> Agregada al verificar (2026-11-26). El /code-review lo marcó como previo al cambio, y Noelia pidió sumarlo.

- **Archivo.** `src/pantallas/gastos/Gastos.tsx`.
- **Qué hace.** El enlace "Nuevo gasto" de la lista lleva el mes (`/gastos/nuevo?mes=2026-03`). `NuevoGasto` lee ese mes con `useMesDeLaRuta` y "Volver a Gastos" va a `rutaDelMes(RUTAS.gastos, mes)`. Desde la barra flotante no hay mes y va al actual.
- **Test.** C104: desde Gastos de marzo de 2026, "Nuevo gasto" y después "Volver a Gastos" llevan a `?mes=2026-03` con el gráfico de ese mes.
- **Depende de.** Nada.

## 8. Cobertura

| Criterio | Tarea | Test |
|---|---|---|
| C90 (P0) | T1, T2, T3, T4 | Reparto ordenado y exacto. "38%". Barras con nombre, monto y porcentaje. Las dos barras en la pantalla |
| C91 (P0) | T1, T3, T4 | Un mes mezclado no suma dólares en pesos. El selector cambia de moneda. Ningún "US$" con Pesos elegido |
| C92 (P1) | T1, T3, T4 | `monedaInicial`. Una sola moneda, sin botones y con "En dólares". Mes solo en dólares arranca en Dólares |
| C93 (P0) | T4 | Mes sin gastos, sin gráfico y con el mensaje de siempre |
| C94 (P0) | T4 | Cambiar de mes cambia los totales |
| C95 (P0) | T4 | Editar y borrar cambian los totales |
| C96 (P1) | T1, T4 | La barra lleva el nombre nuevo |
| C97 (P1) | T2, T3 | "menos de 1%" y la barra con ancho. Que se vea finita: **solo navegador** (T7) |
| C98 (P1) | T3, T5 | Tocar una barra filtra por categoría y moneda, y la barra queda elegida |
| C99 (P1) | T3, T5 | El texto del filtro, "Quitar filtro" y volver a tocar la barra |
| C100 (P1) | T5 | Cambiar de mes o de moneda quita el filtro |
| C101 (P1) | T6 | "Volver a Gastos" lleva al mes del gasto |
| C104 (P1) | T8 | "Volver a Gastos" desde Nuevo gasto lleva al mes que se miraba |
| C102 (P2) | No se construye | `repartoDelMes` agrupa filas con monto y moneda por una clave. Sirve igual para lo invertido por tipo |
| C103 (P2) | No se construye | `repartoDelMes` recibe las filas ya elegidas, así que un filtro por persona se arma antes sin tocarla |
| Sección 7: una sola categoría | T1, T2 | Fracción 1, que se lee "100%" |
| Sección 7: porcentajes que no suman 100 | No aplica | Se acepta. Cada porcentaje es el de su categoría |
| Sección 7: error de lectura | T4 | Lectura que falla, sin gráfico |
| Sección 7: categoría del filtro sin gastos | T5 | Dirección con una categoría sin gastos, grilla entera |
| Sección 7: nombres largos y celular | T7 | **Solo navegador** |
| Sección 7: sin depender del color | T3 | Cada barra lleva su monto y su porcentaje escritos |
