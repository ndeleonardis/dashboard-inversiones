# Cambio: el Resumen muestra lo que hay en cartera, sin importar de quién es

> Cambio sobre la spec `docs/specs/2026-10-26-lemonhouse-v1.md`. Fecha 2026-12-17. Solo dice qué cambia.
>
> Modifica C40, que hoy pide una tarjeta por persona además de la del grupo. Reemplaza el borrador `docs/changes/2026-12-10-resumen-inversiones-del-grupo/`, que nunca se aprobó.

## 1. Overview

El bloque Inversiones del Resumen deja de repartir lo invertido por persona y pasa a mostrar qué hay en cartera: cada activo una sola vez, con su valor y su rendimiento, en una tarjeta por moneda con su total. De quién es cada cosa se sigue viendo en Inversiones.

## 2. Usuarios objetivo

- **Quien sigue las inversiones del grupo.** Abre el Resumen para saber qué tienen y cuánto vale, todo junto. Cuando quiere saber de quién es algo, va a Inversiones.

## 3. Contexto del problema

Hoy el bloque muestra una tarjeta "Todo el grupo" y una por persona, cada una con el costo, el valor y el rendimiento por moneda. Contesta "cuánto tiene cada uno", que no es la pregunta del Resumen. La pregunta es "qué tenemos y cuánto vale", y para eso hoy hay que ir a Inversiones. Además, las tarjetas por persona repiten lo que Inversiones ya muestra con su filtro por persona (C134).

## 4. Señales de éxito

- Al abrir el Resumen se sabe qué activos hay en cartera y cuánto vale cada uno, sin entrar a Inversiones.
- El total de pesos y el de dólares del Resumen son los mismos que los de Inversiones sin filtro.

## 5. Alcance

### Entra

- El bloque Inversiones del Resumen muestra los activos en cartera, sumados entre todas las cuentas y personas, en una tarjeta de pesos y otra de dólares.
- Cada activo muestra su valor actual y su rendimiento. Cada tarjeta cierra con el total de su moneda.
- Un enlace lleva a Inversiones para ver de quién es cada cosa.

### Queda fuera

| Qué | Motivo |
|---|---|
| Ver lo de cada persona en el Resumen | Está en Inversiones con el filtro por persona (C134). El principio del PRD "se ve por persona y para todo el grupo" se sigue cumpliendo ahí |
| El bloque "El mes" y su selector de persona | No se pidió. Ahí la persona sí importa: son sus ingresos y sus gastos (C25) |
| Lo invertido (costo de compra) en el Resumen | Se eligió valor y rendimiento. El costo sigue en Inversiones |
| Agrupar los activos por tipo | Se eligió por moneda. Por tipo ya está en Inversiones (C128) |
| Cuánto pesa cada activo en la cartera (porcentaje) | No se pidió. Va en otro cambio si se decide |
| Un total único pasando dólares a pesos | Regla 2: pesos y dólares nunca se suman |
| Abrir el detalle de un activo desde el Resumen | Inversiones ya lo hace (C129). Un enlace al bloque alcanza |
| Variación de precios por día, semana o mes | Es otra pregunta (cómo vienen los precios). Va en otro cambio si se decide |

## 6. Comportamiento esperado

- **C193 (P0). MODIFICA C40.** DADO operaciones cargadas, CUANDO se abre el resumen, ENTONCES el bloque Inversiones muestra lo que hay en cartera de todo el grupo, sin decir de quién es: una tarjeta de pesos y después una de dólares, y en cada una los instrumentos de esa moneda con posición, cada uno una sola vez con lo de todas las cuentas sumado. Ya no hay tarjetas por persona ni tarjeta "Todo el grupo".
  - Cada instrumento muestra su ticker, su nombre, su valor actual y su rendimiento en monto y porcentaje (C42).
  - Los números son los mismos que muestra Inversiones sin filtro, fila por fila.
  - Una moneda sin instrumentos en cartera no muestra tarjeta.
- **C194 (P0). AGREGA.** DADO una tarjeta de moneda, CUANDO se muestra, ENTONCES los instrumentos van de mayor a menor valor actual. Los que no tienen precio van al final, por ticker. Con el mismo valor, también por ticker.
- **C195 (P0). AGREGA.** DADO una tarjeta de moneda, CUANDO se muestra, ENTONCES cierra con el total de esa moneda: el valor actual y el rendimiento, los mismos que los totales de Inversiones sin filtro. Si algún instrumento de esa moneda no tiene precio, el total se marca como parcial y dice cuántos (C41), y no muestra rendimiento (C42).
- **C196 (P0). AGREGA.** DADO un instrumento sin ningún valor conocido, CUANDO se muestra en el resumen, ENTONCES dice "Sin precio", nunca $ 0, y no muestra rendimiento (C37, regla 5).
- **C197 (P1). AGREGA.** DADO un instrumento cuyo valor tiene más de 7 días, CUANDO se muestra en el resumen, ENTONCES junto al valor dice la fecha y que está desactualizado (C38). Con un valor reciente no se muestra fecha, para que el renglón quede corto.
- **C198 (P1). AGREGA.** DADO el bloque Inversiones del resumen, CUANDO se toca "Ver de quién es cada uno", ENTONCES se abre Inversiones sin filtro de persona ni de cuenta.
- **C199 (P1). AGREGA.** DADO un grupo sin inversiones, CUANDO se abre el resumen, ENTONCES el bloque dice que todavía no hay inversiones y ofrece cargar una operación, sin tarjetas en $ 0.
  - Tampoco muestra "Ver de quién es cada uno": no hay nada de quién ver. Decidido el 2026-12-18, al verificar.
- **C200 (P1). AGREGA.** DADO un celular, CUANDO se mira el bloque, ENTONCES cada instrumento ocupa un renglón, con el ticker y el nombre a la izquierda y el valor y el rendimiento a la derecha, sin desplazamiento de costado. En la notebook el bloque sigue al lado del bloque del mes (C33).

## 7. Posibles errores y mitigaciones

| Error | Mitigación |
|---|---|
| El Resumen y Inversiones muestran números distintos para lo mismo | Salen de la misma cuenta. Un test compara, con la semilla, cada instrumento y los totales de los dos lados |
| Alguien buscaba lo de una persona en el Resumen y no lo encuentra | El enlace "Ver de quién es cada uno" lleva a Inversiones, donde se filtra por persona (C134) |
| Con muchos activos, el bloque se alarga en el celular y empuja los últimos movimientos | Un renglón por activo, sin costo ni cantidad. Se mira con la cartera real en el celular al verificar. Si queda largo, mostrar solo los más grandes va en otro cambio |
| Un activo vendido del todo sigue apareciendo | Solo entran instrumentos con posición, igual que en Inversiones |
| Un instrumento sin precio tira abajo el total como si valiera cero | El total dice "parcial" y cuántos faltan (C41). Nunca se muestra como completo |
| Pesos y dólares se mezclan en un total | Cada tarjeta es de una sola moneda y su total también (regla 2) |

## 8. Preguntas abiertas

Ninguna.
