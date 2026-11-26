# Cambio: resumen visual de los gastos del mes

> Cambio sobre la spec `docs/specs/2026-10-26-lemonhouse-v1.md`. Fecha 2026-11-24. Solo dice qué cambia.
>
> Adelanta una parte de la v3 del PRD ("Gráficos"). La spec principal deja fuera "Historia del valor y gráficos". Este cambio suma solo el reparto de los gastos del mes. La historia del valor sigue fuera, y el gráfico de evolución de las inversiones va en el cambio del precio de los FCI.

## 1. Overview

La pantalla de Gastos muestra, arriba de la grilla, un gráfico de en qué categorías se fue la plata del mes elegido. Se ve una moneda a la vez. Al tocar una categoría, la grilla muestra solo esos gastos.

## 2. Usuarios objetivo

- **Quien mira los gastos a fin de mes.** Quiere saber en qué se fue la plata sin sumar la grilla a mano, y llegar rápido a los gastos de la categoría que más pesó.

## 3. Contexto del problema

Hoy la pantalla de Gastos es una grilla de tarjetas, una por gasto. Para saber cuánto se fue en súper o en nafta hay que sumar a ojo, y con muchos gastos en el mes no se ve qué categoría pesa más. El Resumen da el total del mes, pero no el reparto.

## 4. Señales de éxito

- A fin de mes, Noelia o Sergio dicen cuál fue la categoría más grande del mes y cuánto fue mirando solo el gráfico.
- Desde el gráfico llegan a los gastos de una categoría sin recorrer toda la grilla.

## 5. Alcance

### Entra

- En Gastos, entre el selector de mes y la grilla, un gráfico de barras horizontales con el total de cada categoría en el mes, de mayor a menor, con su monto y su porcentaje.
- Un selector Pesos / Dólares para elegir la moneda del gráfico.
- Tocar una barra filtra la grilla por esa categoría, con una forma visible de quitar el filtro.

### Queda fuera

| Qué | Motivo |
|---|---|
| Reparto de las inversiones (por tipo, cuenta o persona) | Va en otro cambio. Conviene hacerlo con o después del precio de los FCI, para no mostrar huecos de "sin precio" |
| Evolución de los gastos a lo largo de los meses | Poco impacto ahora. La pregunta de hoy es en qué se fue la plata del mes, no si sube o baja |
| Filtrar el gráfico o la grilla por persona | Poco impacto. El gráfico muestra todo el grupo, igual que la grilla de hoy |
| El gráfico en la pantalla de Resumen | No se pidió. El Resumen ya muestra el total del mes |
| Juntar las categorías chicas en "el resto" | Se confunde con la categoría "otros" que ya existe, y con barras horizontales entran todas |
| Ver pesos y dólares juntos en un mismo gráfico, o un total en las dos monedas | La regla de nunca sumar pesos con dólares. El selector muestra una moneda a la vez |
| Presupuesto por categoría o alertas de gasto | Va en otra versión. Hoy no hay presupuestos cargados |

## 6. Comportamiento esperado

### Gráfico del mes

- **C90 (P0) AGREGA.** DADO un mes con gastos, CUANDO se abre Gastos, ENTONCES arriba de la grilla se ve una barra por cada categoría con gastos en ese mes y en la moneda elegida, ordenadas de mayor a menor. Cada barra muestra el nombre de la categoría, el total con su moneda y sus centavos, como en el resto de la app (`$ 320.000,00` o `US$ 150,00`) y el porcentaje sobre el total del mes en esa moneda.
- **C91 (P0) AGREGA.** DADO un mes con gastos en pesos y en dólares, CUANDO se mira el gráfico, ENTONCES muestra una sola moneda, y un selector Pesos / Dólares permite cambiarla. Ninguna barra, monto ni porcentaje mezcla las dos monedas.
- **C92 (P1) AGREGA.** DADO un mes, CUANDO se abre Gastos, ENTONCES el gráfico arranca en Pesos si hay gastos en pesos, y si no en Dólares. Si el mes tiene gastos en una sola moneda, el selector no aparece y se ve cuál es la moneda del gráfico.
- **C93 (P0) AGREGA.** DADO un mes sin gastos, CUANDO se abre Gastos, ENTONCES no hay gráfico ni selector, y se ve el mensaje de siempre ("No hay gastos en noviembre de 2026.").
- **C94 (P0) AGREGA.** DADO el gráfico de un mes, CUANDO se elige otro mes con el selector de mes, ENTONCES el gráfico muestra los gastos de ese mes.
- **C95 (P0) AGREGA.** DADO un gasto del mes, CUANDO se carga, se edita (monto, moneda, categoría o fecha) o se borra, ENTONCES al volver a Gastos el gráfico lo refleja sin ningún paso extra.
- **C96 (P1) AGREGA.** DADO una categoría renombrada, CUANDO se mira el gráfico, ENTONCES la barra lleva el nombre nuevo (como en C20).
- **C97 (P1) AGREGA.** DADO una categoría que pesa menos del 1% del mes, CUANDO se mira su barra, ENTONCES el porcentaje dice "menos de 1%" en lugar de "0%", y la barra se ve aunque sea finita. Del otro lado, una categoría de más del 99% que no es la única del mes dice "más de 99%", nunca "100%".

### Filtrar la grilla desde el gráfico

- **C98 (P1) AGREGA.** DADO el gráfico de un mes, CUANDO se toca la barra de una categoría, ENTONCES la grilla muestra solo los gastos de esa categoría en la moneda del gráfico, y la barra queda marcada como elegida. La suma de esas tarjetas es el total de la barra.
- **C99 (P1) AGREGA.** DADO la grilla filtrada, CUANDO se mira arriba de la grilla, ENTONCES se lee qué filtro está puesto ("Súper, en pesos") y hay una forma de quitarlo. Tocar otra vez la misma barra también lo quita. Sin filtro, la grilla muestra todos los gastos del mes, como hoy.
- **C100 (P1) AGREGA.** DADO la grilla filtrada, CUANDO se cambia de mes o de moneda, ENTONCES el filtro se quita y la grilla vuelve a mostrar todos los gastos del mes.
- **C101 (P1) AGREGA.** DADO la grilla filtrada, CUANDO se entra a un gasto y se vuelve a la lista, ENTONCES se vuelve al mismo mes, sin el filtro. Con el botón de atrás del navegador o del celular, el filtro se conserva.
- **C104 (P1) AGREGA.** DADO Gastos de un mes, CUANDO se toca "Nuevo gasto" y se vuelve con "Volver a Gastos" sin guardar, ENTONCES se vuelve al mismo mes. Desde la barra flotante no hay mes elegido, y se vuelve al mes actual. Se sumó al verificar (2026-11-26), a pedido de Noelia.

### Futuro

- **C102 (P2) AGREGA.** DADO lo invertido, CUANDO se mira su reparto, ENTONCES se ve cuánto hay por tipo de instrumento, por moneda. Se define en otro cambio; este no debe impedirlo.
- **C103 (P2) AGREGA.** DADO el gráfico de Gastos, CUANDO se elige una persona, ENTONCES muestra sus gastos propios y los comunitarios, con la misma cuenta que C25. Este cambio no debe impedirlo.

## 7. Posibles errores y mitigaciones

| Caso | Qué pasa |
|---|---|
| Mes con gastos solo en dólares | El gráfico arranca en Dólares y no aparece el selector (C92). No se muestra un gráfico vacío de pesos |
| Una sola categoría en el mes | Una barra al 100% |
| Porcentajes redondeados que no suman 100 | Se acepta. Cada porcentaje es el de su categoría, y el monto exacto está al lado |
| Categoría de menos del 1% | Dice "menos de 1%" y la barra se ve (C97). No desaparece ni dice 0% |
| Nombres de categoría largos | El nombre se lee entero o se corta con puntos suspensivos sin tapar el monto. En el celular entra sin desplazar la pantalla de costado |
| Error al leer los gastos del mes | Se ve el mismo error que hoy muestra la grilla. No se dibuja un gráfico vacío ni con ceros |
| Filtro puesto y se borra el último gasto de esa categoría | Al volver, la categoría ya no tiene barra, así que el filtro se quita y la grilla muestra todo el mes |
| Quien no ve colores (lector de pantalla o daltonismo) | El monto y el porcentaje de cada barra están escritos, así que el gráfico se entiende sin depender del color ni del largo de la barra |

## 8. Preguntas abiertas

Ninguna.

### Decisiones al verificar (2026-11-24)

- **Montos con centavos.** Los ejemplos de C90 decían `$ 320.000` y `US$ 150`. El gráfico muestra los centavos como el resto de la app, y Noelia decidió que manda el código.
- **"más de 99%" (C97).** El /code-review mostró que una categoría de 99,5% o más decía "100%" al lado de otra con "menos de 1%". Noelia eligió "más de 99%", simétrico a "menos de 1%".
- **El filtro al volver de un gasto (C101).** La pregunta abierta se cerró: "Volver a Gastos" lleva al mes del gasto sin el filtro, y el botón de atrás lo conserva porque va en la dirección.
