# Cambio: Tablas Mant. en el menú y la pantalla Inversiones

> Cambio sobre la spec `docs/specs/2026-10-26-lemonhouse-v1.md`. Fecha 2026-12-09. Solo dice qué cambia.
>
> Actualizada el 2026-12-10: columnas de Inversiones, detalle de cada compra y venta, y tarjeta en el celular (C139 a C144), a partir de los ejemplos de Noelia.
>
> Actualizada el 2026-12-10, al verificar: C130 (una cuenta que no es de la persona elegida se suelta), C131 (los totales en el celular), C144 (el tipo es el título del grupo) y la tabla de errores (los filtros de algo borrado, también en Operaciones). En las tres diferencias con el código, manda el código.
>
> Mueve la posición de cada cuenta a una pantalla propia, Inversiones, que junta lo de todas las cuentas. Modifica C12, C34, C37, C39 y C114, que hoy hablan de "la posición de la cuenta".

## 1. Overview

El menú se ordena en dos partes: lo que se usa seguido (Resumen, Gastos, Ingresos, Operaciones e Inversiones) y las tablas que se cargan una vez y se corrigen poco, agrupadas en un desplegable "Tablas Mant." (Cuentas, Instrumentos, Categorías y Personas). Inversiones es una pantalla nueva que muestra en qué está invertido todo, por instrumento y sin importar la cuenta.

## 2. Usuarios objetivo

- **Quien sigue las inversiones del grupo.** Quiere ver de un vistazo en qué instrumentos está la plata, cuánto costó y cuánto vale, sin entrar cuenta por cuenta.
- **Quien carga los datos.** Usa todos los días gastos, ingresos y operaciones, y las tablas de mantenimiento muy de vez en cuando.

## 3. Contexto del problema

Hoy la posición solo se ve dentro del detalle de cada cuenta. Para saber cuánto hay en un FCI que está en dos bancos, o qué parte de lo invertido es CEDEAR, hay que abrir cada cuenta y sumar a mano. El Resumen da los totales por persona, pero no dice en qué instrumentos están.

Además, el menú tiene ocho entradas al mismo nivel. Cuentas, Personas, Instrumentos y Categorías se tocan poco y ocupan el mismo lugar que lo que se usa a diario.

## 4. Señales de éxito

- Noelia o Sergio dicen cuánto hay en total en un instrumento, y en qué cuentas está, mirando solo Inversiones.
- Nadie abre una cuenta para ver su posición: llegan desde Inversiones con el filtro.

## 5. Alcance

### Entra

- En el menú, una entrada "Inversiones" y un grupo desplegable "Tablas Mant." con Cuentas, Instrumentos, Categorías y Personas.
- La pantalla Inversiones: una fila por instrumento con la cantidad, el precio promedio, lo invertido, el precio actual con su fecha, el valor actual y el rendimiento, sumados entre todas las cuentas y agrupados por tipo de instrumento. Cada tipo tiene su propio encabezado ("Valor cuotaparte" en los FCI, "Precio c/100 VN" en las ON).
- Al abrir una fila, cada cuenta con su subtotal y su evolución si es un FCI, y debajo cada compra con su fecha, su precio y su rendimiento, y cada venta con su fecha y su precio.
- En el celular, cada instrumento es una tarjeta y cada compra un renglón compacto.
- Filtros por persona y por cuenta.
- Totales de costo, valor y rendimiento arriba, separados en pesos y en dólares.
- La posición deja de verse dentro del detalle de la cuenta. La cuenta lleva a Inversiones ya filtrada.

### Queda fuera

| Qué | Motivo |
|---|---|
| Subtotales por tipo de instrumento | Es el reparto de las inversiones, que va en otro cambio (C102) |
| Gráfico de reparto (torta o barras) en Inversiones | Va en otro cambio (C102) |
| Gráfico de evolución de un FCI sumando todas sus cuentas | Muy complejo: cada cuenta tiene sus fechas de compra y su costo. El gráfico sigue siendo por cuenta, desde el detalle de la fila |
| Asignar cada venta a una compra (las más viejas primero) para que las compras sumen exacto | Descartado el 2026-12-10. Es otro método de costo, distinto del precio promedio (C12), y los renglones no coincidirían con la fila sumada. Se muestran las compras como fueron y las ventas aparte |
| Una columna de comisión | Ya está dentro de lo invertido (C12). La comisión de cada operación se ve en Operaciones |
| Compras y ventas de antes de que la cuenta quedara en cero | Poco impacto. Son de una tenencia que ya se cerró y siguen en Operaciones |
| Filtrar por tipo de instrumento o por moneda | Poco impacto. Las filas ya están agrupadas por tipo y los totales separados por moneda |
| Instrumentos vendidos por completo en Inversiones | Poco impacto. Inversiones muestra lo que se tiene hoy; lo vendido sigue en Operaciones |
| Cambiar el Resumen para que lleve a Inversiones | No se pidió. Se puede sumar después si hace falta |
| Recordar el filtro elegido al volver a entrar | Poco impacto. Se arranca siempre con todo |
| Renombrar o reordenar entradas del menú desde la app | Muy complejo. Los nombres del menú son fijos |

## 6. Comportamiento esperado

### Menú

- **C123 (P0). AGREGA.** DADO el menú, CUANDO se lo abre, ENTONCES muestra en este orden: Resumen, Gastos, Ingresos, Operaciones, Inversiones, Tablas Mant., y después Pesaje (si la copia lo activó, C44) y Salir. Cuentas, Instrumentos, Categorías y Personas ya no están sueltas.
- **C124 (P0). AGREGA.** DADO el menú, CUANDO se toca "Tablas Mant.", ENTONCES se despliegan Cuentas, Instrumentos, Categorías y Personas, en ese orden, y al tocarlo de nuevo se pliegan. Tocar una de ellas lleva a su pantalla, igual que antes.
- **C125 (P1). AGREGA.** DADO una pantalla de Cuentas, Instrumentos, Categorías o Personas abierta (la lista, un detalle o un alta), CUANDO se abre el menú, ENTONCES "Tablas Mant." aparece desplegado y la entrada de esa pantalla marcada como la actual.
- **C126 (P1). AGREGA.** DADO el celular o la notebook (C33), CUANDO se usa el desplegable, ENTONCES funciona igual en los dos, se puede abrir y recorrer con el teclado, y avisa si está abierto o cerrado a quien usa lector de pantalla.

### Inversiones

- **C127 (P0). AGREGA.** DADO operaciones cargadas, CUANDO se abre Inversiones, ENTONCES hay una fila por cada instrumento que hoy tiene cantidad en alguna cuenta, con la cantidad, el costo (C12), el valor actual (C34) y el rendimiento (C42) sumados entre todas las cuentas, en la moneda del instrumento. Ejemplo: el mismo FCI con 1.000 cuotapartes en una cuenta y 500 en otra se ve una sola vez, con 1.500.
- **C128 (P0). AGREGA.** DADO la lista de Inversiones, CUANDO se mira, ENTONCES las filas están agrupadas por tipo de instrumento (acción, CEDEAR, cripto, ETF, FCI, ON), cada grupo con su título, y dentro de cada grupo ordenadas por ticker. Un tipo sin nada invertido no aparece.
- **C139 (P0). AGREGA.** DADO la fila de un instrumento, CUANDO se mira, ENTONCES tiene ticker y nombre en dos renglones, la cantidad, el precio promedio (lo invertido dividido la cantidad), lo invertido (C12, con las comisiones), el precio actual con su fecha ("al 08/12", C34 y C38), el valor actual y el rendimiento en monto y en porcentaje (C42). Ejemplo: 10 CRM a $ 100 y 5 a $ 80, con precio actual $ 90, dan 15, $ 93,33, $ 1.400,00, $ 90,00, $ 1.350,00 y −$ 50,00 (−3,6%).
- **C140 (P1). AGREGA.** DADO un grupo de tipo, CUANDO se mira su encabezado, ENTONCES nombra las columnas según el tipo: en los FCI "Cuotapartes", "VCP promedio" y "VCP actual", con el valor de una cuotaparte (C35, el publicado dividido 1.000); en las ON "Precio c/100 VN" (C36); en los demás "Cantidad", "P. promedio" y "Precio actual". Las columnas son las mismas en todos los grupos.
- **C129 (P0). AGREGA.** DADO un instrumento, CUANDO se abre su fila, ENTONCES se ve cada cuenta que lo tiene en un renglón de título (nombre de la cuenta y de su dueño, cantidad, invertido, valor y rendimiento de esa cuenta), con un enlace a sus operaciones de ese instrumento (C15). Al tocar la fila de nuevo se cierra.
- **C141 (P0). AGREGA.** DADO una cuenta en el detalle de un instrumento, CUANDO se mira, ENTONCES debajo de su título está cada compra, de la más vieja a la más nueva, con su fecha, la cantidad, el precio de compra, lo invertido (cantidad por precio más la comisión), el valor actual (cantidad por el precio actual) y el rendimiento en monto y en porcentaje. No repite el ticker. Ejemplo, con precio actual $ 90: "10/05/26, 10 a $ 100,00, $ 1.000,00, $ 900,00, −$ 100,00 (−10,0%)" y "12/06/26, 5 a $ 80,00, $ 400,00, $ 450,00, +$ 50,00 (+12,5%)". Sin precio actual, cada compra dice "Sin precio" y no muestra rendimiento (C37).
- **C142 (P0). AGREGA.** DADO una cuenta con ventas de ese instrumento, CUANDO se mira su detalle, ENTONCES las ventas aparecen entre las compras, en orden de fecha, marcadas como venta, con su fecha, la cantidad y el precio de venta, sin valor actual ni rendimiento. Debajo se lee "Las compras no suman la tenencia porque hubo ventas. La fila de arriba usa el precio promedio." Las compras siguen mostrándose completas, como fueron. Sin ventas, la suma de las compras da lo que dice el título de la cuenta.
- **C143 (P1). AGREGA.** DADO una cuenta que vendió todo un instrumento y lo volvió a comprar, CUANDO se mira su detalle, ENTONCES solo aparecen las operaciones desde la última vez que la cuenta quedó en cero. Las anteriores siguen en Operaciones.
- **C144 (P1). AGREGA.** DADO el celular, CUANDO se abre Inversiones, ENTONCES cada instrumento es una tarjeta con ticker y nombre, lo invertido, el valor actual y el rendimiento a la vista, y al abrirla se ven la cantidad, el precio promedio, el precio actual con su fecha y el detalle por cuenta. Cada compra va en dos renglones ("10/05/26 · 10 a $ 100,00" y "Invertido $ 1.000,00 → $ 900,00   −$ 100,00 (−10,0%)"). En la notebook (C33) es la tabla completa. El tipo no se repite en cada tarjeta: es el título de su grupo (C128). _Decidido el 2026-12-10, al verificar: manda el código._
- **C130 (P0). AGREGA.** DADO Inversiones, CUANDO se elige una persona, ENTONCES se ven solo los instrumentos de las cuentas de esa persona, con las cantidades y montos de esas cuentas solamente. Lo mismo al elegir una cuenta. Con los dos filtros, vale la cuenta, y la lista de cuentas ofrece solo las de esa persona. Si la dirección trae una cuenta que no es de la persona elegida, la cuenta se suelta, como al cambiar de persona, y Operaciones filtra igual. _Decidido el 2026-12-10, en la revisión de código._
- **C131 (P0). AGREGA.** DADO Inversiones, CUANDO se mira arriba de la lista, ENTONCES están el costo, el valor actual y el rendimiento totales, un renglón en pesos y otro en dólares, de lo que muestran los filtros. Nunca un total que sume pesos con dólares (C24). Una moneda sin nada invertido no muestra renglón. En el celular cada moneda es un bloque, con la moneda arriba y debajo sus tres montos con su etiqueta, así no hay desplazamiento de costado. _Decidido el 2026-12-10, al verificar: manda el código._
- **C132 (P0). AGREGA.** DADO un total o una fila sumada donde algún instrumento o alguna cuenta no tiene precio, CUANDO se muestra, ENTONCES el valor se marca como parcial y dice cuántos instrumentos no tienen precio, como C41, y no muestra rendimiento (C42). El costo se ve igual.
- **C133 (P0). AGREGA.** DADO un filtro que no deja nada (una persona o una cuenta sin inversiones), CUANDO se aplica, ENTONCES se lee "Sin inversiones" con el nombre de la persona o la cuenta, y se puede quitar el filtro. Sin ninguna operación cargada, se lee "Todavía no hay inversiones" con el enlace a "Nueva operación".
- **C134 (P1). AGREGA.** DADO un filtro elegido, CUANDO se comparte o se recarga la dirección, ENTONCES Inversiones se abre con el mismo filtro.

### La posición sale de la cuenta

- **C135 (P0). MODIFICA C12.** DADO operaciones cargadas, CUANDO se mira Inversiones, ENTONCES cada instrumento muestra la cantidad (compras menos ventas) y el costo de compra en la moneda de las operaciones, por cuenta en el detalle (C129) y sumado en la fila (C127). El costo de cada cuenta se calcula con precio promedio como dice C12, que no cambia; la fila suma los costos de cada cuenta.
- **C136 (P0). MODIFICA C34, C37 y C39.** Donde dicen "la posición de la cuenta", pasan a decir "Inversiones": el valor con su fecha, "Sin precio" y "Falta el código CAFCI" se ven en la fila de cada cuenta del detalle. En la fila sumada, la fecha del valor es la del instrumento, que es la misma para todas las cuentas.
- **C137 (P0). MODIFICA C114.** El botón "Ver evolución" de un FCI está en el renglón de título de cada cuenta del detalle (C129), no en la fila sumada ni en cada compra. El gráfico es el de esa cuenta, igual que hoy (C114 a C119, C122).
- **C138 (P0). AGREGA.** DADO el detalle de una cuenta, CUANDO se lo abre, ENTONCES ya no muestra la posición. En su lugar hay un enlace "Ver sus inversiones", que abre Inversiones filtrada por esa cuenta, y el botón "Nueva operación" con la cuenta ya elegida, como hoy.

## 7. Posibles errores y mitigaciones

| Caso | Qué pasa |
|---|---|
| El mismo instrumento con precio en una cuenta y sin precio en otra | No puede pasar: el precio es del instrumento, no de la cuenta. Si el instrumento no tiene precio, todas sus cuentas dicen "Sin precio" |
| Un instrumento en pesos y otro en dólares con el mismo nombre (AAPL y AAPLD) | Son dos instrumentos distintos (C80), dos filas, cada una en su moneda |
| Una dirección con un filtro de una persona o cuenta borrada | Se ignora el filtro, se ve todo y se avisa que esa persona o cuenta ya no existe. Al elegir otro filtro, lo borrado sale de la dirección y el aviso se va. Pasa lo mismo en Operaciones, que comparte los filtros. _Decidido el 2026-12-10, al verificar: manda el código._ |
| Una venta deja la cuenta en cero | Esa cuenta desaparece del detalle. Si era la única, el instrumento desaparece de la lista |
| Montos con muchos dígitos en el celular | En el celular va la tarjeta (C144), no la tabla |
| Alguien suma a mano las compras de una cuenta con ventas y no le da | La nota de C142 explica por qué. El número que vale es el de la fila |
| Una compra con comisión | Lo invertido de esa compra la incluye, así las compras sin ventas suman lo mismo que la cuenta (C12) |
| Dos compras el mismo día | Aparecen las dos, en el orden en que se cargaron |
| Una compra cuyo precio es más alto que el actual y otra más bajo | Cada una muestra su propio rendimiento, en rojo o en verde, aunque la fila sumada diga otra cosa |
| Alguien guardó la dirección de una cuenta para ver su posición | La cuenta se abre igual y el enlace "Ver sus inversiones" lleva a lo mismo |

## 8. Preguntas abiertas

- **Resuelta el 2026-12-10, al verificar.** El nombre "Tablas Mant." se lee bien en el celular a 375 px y queda tal cual.
