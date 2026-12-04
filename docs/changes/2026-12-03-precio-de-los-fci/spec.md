# Cambio: precio de los FCI

> Cambio sobre la spec `docs/specs/2026-10-26-lemonhouse-v1.md`. Fecha 2026-12-03. Solo dice qué cambia.
>
> Saca de lo que queda fuera "Traer los valores automáticamente", solo para los FCI. Adelanta una parte de la v3 del PRD ("Historia del valor"): la evolución de cada FCI. La evolución del total invertido sigue fuera. Los cambios del valor actual (2026-11-03) y del instrumento en la operación (2026-11-13) llegan a la copia real junto con este, porque sin precios dejarían todo en "Sin precio".

## 1. Overview

Cada noche LemonHouse recibe del servicio de cuotapartes el último valor de cuotaparte de los FCI que se operan en el grupo, y la primera vez todos los valores desde el 19/10/2026. Con eso cada FCI muestra su valor actual sin carga a mano, un gráfico de cómo evolucionó la tenencia contra lo invertido y el rinde del fondo. Si algo falla, la dueña del proceso se entera por mail.

## 2. Usuarios objetivo

- **Quien mira sus inversiones (Noelia y Sergio).** Quiere saber cuánto vale hoy cada fondo y cómo le fue, sin entrar al home banking.
- **La dueña del proceso de precios (Noelia).** Necesita enterarse cuando un fondo se queda sin precio o una noche falla, sin revisar la app todos los días.

## 3. Contexto del problema

El cambio del 2026-11-03 dejó lista la cuenta del valor actual, pero nadie trae los valores: todos los FCI dicen "Sin precio" y el resumen se muestra como parcial. Los valores ya existen: el servicio de cuotapartes guarda la planilla de la CAFCI cada noche desde el 19/10/2026 y los entrega por código. Falta la pieza que los copia. Además, con un solo valor por día no se ve si un fondo viene subiendo o bajando, ni cuánto rindió en el último mes.

## 4. Señales de éxito

- El día hábil siguiente a la primera corrida, IOL Dólar Ahorro Plus muestra su valor con la fecha del día anterior y coincide con el del banco salvo el redondeo, sin que nadie haya cargado nada.
- Si una noche falla o un fondo se queda sin valor, Noelia lo sabe por mail a la mañana siguiente, antes de notarlo en la app.

## 5. Alcance

### Entra

- Una corrida cada noche, a las 23:30, que copia el último valor de cada FCI con código CAFCI.
- La carga del histórico desde el 19/10/2026, la primera vez y para cada FCI que todavía no tiene valores.
- Un mail a la dueña del proceso cuando una corrida falla o algún fondo no recibe valor, con el motivo.
- En la posición de cada FCI, un gráfico día por día del valor de la tenencia y de lo invertido.
- El rinde del fondo (cuánto cambió el valor de la cuotaparte) en los últimos 30 días y desde que hay datos.

### Queda fuera

| Qué | Motivo |
|---|---|
| Valores de acciones, CEDEAR, ON, ETF y cripto | Va en otros cambios, de a una fuente por vez |
| Cotización del dólar | El servicio de cuotapartes no la trae, y la valuación no la necesita: cada posición se valúa en su moneda |
| Las correcciones que la CAFCI publica al día siguiente | El servicio guarda el valor de la noche y no baja las correcciones |
| Gráfico del total invertido, por persona o del grupo | Los demás instrumentos todavía no tienen histórico, así que saldría parcial todos los días. Va cuando estén sus fuentes (C120) |
| Ganancia en plata de la tenencia en un período, descontando compras y ventas | Muy complejo y fácil de leer mal. El gráfico ya muestra la plata, y el rinde del fondo dice cómo le fue al fondo |
| Rinde del último día y del mes en curso | Poco impacto. En un fondo de liquidez el día se mueve centésimas, y a principio de mes el mes en curso casi no dice nada |
| Avisos dentro de la app | Poco impacto para dos usuarios. La app ya muestra la fecha de cada valor y "Sin precio", y el mail cubre el resto |

## 6. Comportamiento esperado

### Valores de cada noche

- **C105 (P0) AGREGA.** DADO un FCI con código CAFCI, CUANDO pasa la corrida de la noche, ENTONCES queda guardado su último valor publicado con la fecha del valor (no la de la corrida), y su posición muestra el valor actual (C34, C35) sin que nadie cargue nada.
- **C106 (P0) AGREGA.** DADO un día sin publicación nueva (fin de semana, feriado o una planilla que no llegó), CUANDO pasa la corrida, ENTONCES el fondo sigue mostrando el último valor con su fecha. Nunca se guarda ese valor con la fecha de hoy, así C38 lo marca como desactualizado cuando corresponde.
- **C107 (P0) AGREGA.** DADO un FCI cargado en una moneda, CUANDO su valor llega en otra o con la moneda desconocida, ENTONCES ese valor no se guarda, el fondo queda con su último valor o "Sin precio", y el mail de esa noche lo nombra. Nunca se guarda un valor en una moneda que no es la del instrumento.
- **C108 (P0) AGREGA.** DADO una corrida repetida, o un valor que ya estaba guardado, CUANDO se vuelve a copiar, ENTONCES queda una sola fila por fondo y fecha, y los números de la app no cambian.

### Histórico

- **C109 (P0) AGREGA.** DADO la primera corrida, CUANDO termina, ENTONCES cada FCI con código CAFCI tiene guardados todos sus valores desde el 19/10/2026, o desde su primer valor si empezó a publicar después. Los días sin publicación no aparecen ni se rellenan.
- **C110 (P1) AGREGA.** DADO un FCI sin ningún valor guardado (se cargó después, o se le corrigió el código CAFCI y sus precios se borraron), CUANDO pasa la corrida siguiente, ENTONCES trae también su histórico desde el 19/10/2026, sin ningún paso a mano.

- **C121 (P1) AGREGA.** DADO un FCI con valores guardados pero con días sin copiar entre su último valor y hoy (el flujo no corrió, o el servicio estuvo caído), CUANDO pasa la corrida, ENTONCES trae también los valores desde el día siguiente al último guardado, sin ningún paso a mano. Un día sin publicación (fin de semana, feriado) no cuenta como hueco ni se rellena. _Agregado el 2026-12-03, al verificar el cambio._

### Avisos

- **C111 (P0) AGREGA.** DADO una corrida que no pudo terminar (el servicio de cuotapartes no respondió o la base rechazó los valores), CUANDO falla, ENTONCES esa misma noche llega un mail a la dueña del proceso que dice qué falló. La app sigue mostrando los últimos valores con su fecha.
- **C112 (P0) AGREGA.** DADO una corrida en la que algún fondo no recibió valor (código que no existe, fondo sin valor publicado o moneda que no coincide), CUANDO termina, ENTONCES llega un mail con cada fondo y su motivo en palabras ("El código 1234 no existe en la CAFCI"). Los demás fondos se guardan igual. Una corrida sin problemas no manda mail.
- **C113 (P1) AGREGA.** DADO que la última planilla del servicio de cuotapartes tiene más de 4 días, CUANDO pasa la corrida, ENTONCES el mail lo avisa aunque todos los fondos hayan recibido valor, porque puede ser que la carga de la CAFCI dejó de correr.

### Evolución de la tenencia

- **C114 (P1) AGREGA.** DADO un FCI en una cuenta, con al menos dos días con valor desde su primera compra, CUANDO se mira su posición, ENTONCES se puede ver un gráfico día por día con dos líneas, en la moneda del fondo: el valor de la tenencia (las cuotapartes que había ese día por el valor de cuotaparte de ese día) y lo invertido a costo ese día (C12). La distancia entre las dos es el rendimiento. Arranca el día de la primera compra o el 19/10/2026, lo que sea más tarde. El gráfico se abre desde un botón "Ver evolución" en la fila del FCI, que también lo cierra. Solo lo tiene un FCI con código CAFCI: sin código, la fila ya dice "Falta el código CAFCI" (C39). _Aclarado el 2026-12-03, al verificar el cambio: manda el código._
- **C115 (P1) AGREGA.** DADO una compra o una venta dentro del gráfico, CUANDO se mira, ENTONCES las dos líneas cambian ese día, así una compra no se lee como ganancia.
- **C116 (P1) AGREGA.** DADO días sin valor publicado, CUANDO se dibuja el gráfico, ENTONCES no se dibujan como cero: la línea va del último día con valor al siguiente.
- **C122 (P1) AGREGA.** DADO un FCI en una cuenta que se vendió por completo, CUANDO se mira su gráfico, ENTONCES la serie no incluye los días en que no había cuotapartes: el gráfico no dibuja una tenencia en cero. _Agregado el 2026-12-03, al verificar el cambio._
- **C117 (P1) AGREGA.** DADO un FCI con menos de dos días con valor desde su primera compra, CUANDO se mira su posición, ENTONCES no hay gráfico y se lee "El gráfico aparece cuando haya dos días con valor".

### Rinde del fondo

- **C118 (P1) AGREGA.** DADO un FCI con valores guardados, CUANDO se mira su gráfico, ENTONCES junto a él se ve el rinde del fondo en los últimos 30 días y desde que hay datos: cuánto cambió el valor de la cuotaparte, en porcentaje y con la fecha desde la que se mide ("+2,1% desde el 03/11"). No depende de las compras ni de las ventas. Lleva signo y color como C42, pero se llama "rinde del fondo" para no confundirlo con el rendimiento de la posición.
- **C119 (P1) AGREGA.** DADO el rinde de 30 días, que se mide hacia atrás desde la fecha del último valor y no desde hoy (así no cambia si la planilla se atrasa), CUANDO no hay valor de exactamente 30 días atrás, ENTONCES se mide desde el último valor anterior a esa fecha. Si no hay ninguno anterior, no se muestra el de 30 días y queda solo el de desde que hay datos. _Aclarado el 2026-12-03, al verificar el cambio: manda el código._

### Futuro

- **C120 (P2) AGREGA.** DADO lo invertido por persona o del grupo, CUANDO estén los históricos de las demás fuentes, ENTONCES se ve su evolución en el Resumen. Este cambio no debe impedirlo.

## 7. Posibles errores y mitigaciones

| Caso | Qué pasa |
|---|---|
| El servicio de cuotapartes no responde | La corrida no guarda nada y avisa (C111). La noche siguiente vuelve a intentar sola, y la app muestra los últimos valores con su fecha |
| La base rechaza la corrida (valor cero o negativo, fecha posterior a hoy) | No se guarda ningún valor de esa corrida y el mail dice el motivo (C111). Es la regla del cambio del 2026-11-03 |
| La carga del histórico falla a mitad de camino | Avisa (C111). Se vuelve a correr y no duplica (C108) |
| El flujo no corre unos días | Al volver, la corrida trae los días que faltan (C121). Hasta entonces la app muestra el último valor con su fecha |
| Un código CAFCI que no existe | Cada noche vuelve a pedir su histórico y a avisar por mail, hasta que se corrige el código. Es costo de un pedido por noche |
| Un FCI sin código CAFCI | No se pide ni se avisa por mail: la app ya muestra "Falta el código CAFCI" (C39) |
| Código CAFCI de otra clase del mismo fondo, en la misma moneda | No se puede detectar, porque el valor existe y la moneda coincide. Se mitiga revisando antes de la primera corrida que IOL Dólar Ahorro Plus tenga el código de su Clase D, y con la primera señal de éxito |
| Una clase en dólares que la planilla informa en otra moneda (hay clases con dos monedas distintas en la planilla) | C107: no se guarda y avisa. Nunca se adivina la moneda |
| Más fondos de los que el servicio acepta en un pedido | Se piden por partes. Ningún fondo queda sin pedir en silencio |
| La corrida falla y el mail no sale | El último valor queda con su fecha, y a los 7 días se marca como desactualizado (C38) |

## 8. Preguntas abiertas

- **No bloqueante.** ¿4 días es un buen umbral para avisar que la planilla está vieja (C113)? Con un fin de semana largo puede avisar de más. Se ajusta después de usarlo.
- **No bloqueante.** ¿El mail va solo a Noelia o también a Sergio? Por defecto solo a Noelia, que es quien puede corregir un código.
- **No bloqueante.** ¿El servicio informa en dólares la Clase D de IOL Dólar Ahorro Plus? Se confirma en la primera corrida. Si no, C107 la frena y avisa.
