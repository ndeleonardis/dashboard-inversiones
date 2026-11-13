# Cambio: el instrumento se carga en la operación

> Cambio sobre la spec `docs/specs/2026-10-26-lemonhouse-v1.md`. Fecha 2026-11-13. Solo dice qué cambia.
>
> Va antes que `docs/changes/2026-11-04-fci-en-dos-pasos/`, que sigue en borrador. Los ids arrancan en C76 porque ese borrador usa C63 a C75.

## 1. Overview

Una compra de un activo que todavía no está cargado se hace entera en "Nueva operación". Se elige el tipo de activo (Acción, CEDEAR, Cripto, ETF, FCI, ON), se elige uno ya cargado de ese tipo o "Nuevo", y con "Nuevo" se dibujan ahí mismo los campos del activo. Al guardar quedan el activo y la operación.

## 2. Usuarios objetivo

- **Noelia y Sergio**, que cargan las compras y conocen los tickers de lo que compran.
- **Cualquier grupo con su copia**, sobre todo en la carga inicial, donde casi todas las tenencias son activos nuevos.

## 3. Contexto del problema

Hoy, para cargar la compra de un activo nuevo hay que salir de la operación, ir a Instrumentos, darlo de alta, volver y empezar la operación de nuevo. Son dos pantallas para una sola cosa, y en la carga inicial se repite por cada tenencia. Además, el combo Instrumento junta todos los activos en una sola lista, sin separar por tipo.

## 4. Señales de éxito

- La primera compra de un activo se carga sin salir de "Nueva operación".
- Nadie entra a Instrumentos para dar de alta, solo para corregir.

## 5. Alcance

### Entra

- En "Nueva operación", el campo Instrumento se reemplaza por dos: el tipo de activo, y el activo de ese tipo (uno ya cargado o "Nuevo").
- Con "Nuevo", los campos del activo en la misma pantalla: ticker, nombre, moneda y los propios del tipo.
- Guardar el activo nuevo y su operación juntos.
- La pantalla Instrumentos queda para ver, corregir y borrar. Se le saca "Nuevo instrumento".

### Queda fuera

| Qué | Motivo |
|---|---|
| Escribir el ticker y que la app reconozca si ya existe | Descartado el 2026-11-13. Se eligió la lista por tipo |
| Crear un activo nuevo al editar una operación | Poco impacto. Al editar se corrige a otro activo ya cargado. Si el activo no existe, se carga una operación nueva |
| Crear un activo nuevo en una venta | No tiene sentido. No se puede vender lo que la cuenta no tiene (C14) |
| Crear la cuenta desde la operación | No se pidió. Las cuentas se cargan una sola vez |
| Corregir los datos de un activo desde la operación | Poco impacto. Se corrige en Instrumentos, que sigue |
| Sugerir tickers o nombres desde una fuente del mercado | Muy complejo. Quien carga conoce los tickers |
| Monto y cuotapartes para los FCI | Va en el cambio FCI en dos pasos, que se apoya en esta pantalla |
| Cambiar los filtros de la lista de operaciones | No se pidió. El filtro por instrumento sigue igual |

## 6. Comportamiento esperado

### Elegir el activo

- **C76 (P0) MODIFICA C11.** DADO "Nueva operación", CUANDO se mira el formulario, ENTONCES en lugar de Instrumento hay un campo "Tipo de activo" con Acción, CEDEAR, Cripto, ETF, FCI y ON. Lo demás que exige C11 no cambia.
- **C77 (P0) AGREGA.** DADO un tipo de activo elegido, CUANDO hay activos cargados de ese tipo, ENTONCES aparece una lista con solo esos (ticker, nombre y moneda) y, en una compra, la opción "Nuevo" al final. Al elegir uno ya cargado se ve en qué moneda se opera, como hoy, y no se pide ningún dato del activo.
- **C78 (P1) AGREGA.** DADO un tipo de activo sin ningún activo cargado, CUANDO se lo elige en una compra, ENTONCES se dibujan directamente los campos del activo nuevo, sin pasar por una lista de una sola opción.
- **C79 (P1) AGREGA.** DADO un activo elegido o a medio escribir, CUANDO se cambia el tipo de activo, ENTONCES la elección se suelta y los campos se redibujan para el tipo nuevo. Lo escrito en fecha, cantidad, precio y comisión no se pierde.
  - Lo escrito para el activo nuevo (ticker, nombre, moneda y datos propios) sí se borra, para que no quede arrastrado a otro activo. Lo mismo al elegir el que ya está con "Elegir el que ya está" (C84). Decidido el 2026-11-13, al verificar.
  - El segundo campo se llama "Activo". Decidido el 2026-11-13, al verificar.

### Activo nuevo

- **C80 (P0) MODIFICA C8.** DADO una compra con "Nuevo" elegido, CUANDO se mira el formulario, ENTONCES se piden ticker con su sufijo, nombre y moneda (pesos o dólares) del activo, debajo del tipo. El tipo es el que ya se eligió y no se vuelve a pedir. La moneda de la operación es la del activo y el total aparece con esa moneda.
- **C81 (P0) MODIFICA C9.** DADO una ON nueva, CUANDO se intenta guardar la operación sin fecha de vencimiento, ENTONCES no se guarda nada y se pide la fecha.
- **C82 (P1) MODIFICA C10.** DADO un FCI, un CEDEAR o una ON nuevos, CUANDO se dibujan sus campos, ENTONCES se pueden indicar sus datos propios (código CAFCI, ratio y subyacente, emisor y valor residual), opcionales y con las mismas reglas de C10.
- **C83 (P0) AGREGA.** DADO una compra con un activo nuevo, CUANDO se guarda, ENTONCES quedan el activo y la operación. Si alguno de los dos no se puede guardar, no queda ninguno: nunca un activo sin su operación ni una operación sin activo. Lo escrito no se pierde y el error marca el campo que falló.
- **C84 (P0) AGREGA.** DADO un activo nuevo con un ticker y una moneda que ya existen, CUANDO se intenta guardar, ENTONCES no se guarda nada, se avisa que ese activo ya está cargado y se lo ofrece para elegirlo.
- **C85 (P0) AGREGA.** DADO un activo creado desde una operación, CUANDO se lo mira en Instrumentos, ENTONCES está igual que si se hubiera cargado ahí, con quién lo cargó y cuándo (C27).

### Venta y edición

- **C86 (P1) AGREGA.** DADO una venta, CUANDO se elige el tipo de activo, ENTONCES la lista no ofrece "Nuevo". Si no hay activos de ese tipo, dice que no hay nada de ese tipo para vender. Si se pasa de compra a venta con "Nuevo" elegido, la elección se suelta.
- **C87 (P1) AGREGA.** DADO una operación ya cargada, CUANDO se la edita, ENTONCES el tipo de activo y el activo llegan elegidos, y se puede cambiar a otro ya cargado. No se ofrece "Nuevo".
  - En una venta o al editar, elegir un tipo sin activos no deja guardar: se pide un tipo que tenga activos cargados. Decidido el 2026-11-13, al verificar.

### Pantalla Instrumentos

- **C88 (P1) MODIFICA C8.** DADO la pantalla Instrumentos, CUANDO se la abre, ENTONCES no ofrece "Nuevo instrumento", y la dirección de esa pantalla ya no existe. Editar y borrar un activo siguen igual. Si no hay activos, dice que se cargan al cargar una operación, con el enlace a "Nueva operación".
- **C89 (P1) AGREGA.** DADO una copia con cuentas y sin ningún activo, CUANDO se abre "Nueva operación", ENTONCES se ve el formulario y ya no el aviso "primero cargá el instrumento". El aviso de que falta la cuenta sigue.

## 7. Posibles errores y mitigaciones

| Caso | Mitigación |
|---|---|
| Se elige el tipo equivocado y se crea el activo (un ETF cargado como Acción) | Se corrige en Instrumentos. Si ya tiene operaciones, vale la regla de la spec principal: el tipo no se cambia, se borran las operaciones o se crea otro activo |
| Ticker mal escrito en un activo nuevo | Queda creado con ese ticker. Se corrige en Instrumentos, y sus precios se vuelven a traer (spec principal) |
| Ticker repetido con la misma moneda | No se guarda nada y se ofrece el que ya existe (C84) |
| El mismo ticker en la otra moneda (AAPL y AAPLD, o un fondo en pesos y en dólares) | Son dos activos distintos (C8). Se crea, y la moneda se ve antes de guardar |
| Falla la operación después de escribir el activo nuevo (cantidad en cero, fecha, sin conexión) | No se guarda nada (C83), no se pierde lo escrito y al reintentar no aparece un activo duplicado |
| Se cambia de "Nuevo" a un activo ya cargado con campos del activo escritos | Lo escrito del activo nuevo no se guarda. Solo cuenta el activo elegido |
| Se abre "Nueva operación" sin ninguna cuenta | Sigue el aviso de cargar primero la cuenta |
| Venta de un tipo sin activos | Se avisa que no hay nada de ese tipo para vender (C86) |
| Otra persona borra el activo elegido mientras se carga la operación | No se guarda. El error se ve en el campo del activo, y el formulario no pasa a pedir un activo nuevo. Decidido el 2026-11-13, en la revisión de código |
| Con un activo ya cargado, la base rechaza la operación por la moneda (alguien la cambió en Instrumentos) | El error se ve arriba del botón, porque la moneda no tiene campo en ese caso. Decidido el 2026-11-13, en la revisión de código |
| Se abre la dirección vieja `/instrumentos/nuevo` | Dice "No se encontró" (C88). Se dejó así a propósito el 2026-11-13: nadie tiene esa dirección guardada |
| Fecha futura, cantidad o precio inválidos | Igual que hoy |

## 8. Preguntas abiertas

- **Resuelta el 2026-11-13.** El segundo campo se llama siempre "Activo" (C79).
- **No bloqueante.** El cambio `2026-11-13-moneda-por-defecto` usó los ids C60 a C64, que ya existen en la spec principal (Pesaje) y en el borrador de FCI. Hay que renumerarlos al fusionarlo.
