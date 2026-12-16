# Cambio: el resumen de la tarjeta de crédito, línea por línea

> Cambio sobre la spec `docs/specs/2026-10-26-lemonhouse-v1.md`. Fecha 2026-12-14. Solo dice qué cambia.
>
> Saca del PRD (sección 7) "Importar resúmenes bancarios", pero solo para el resumen de la tarjeta de crédito en PDF y solo para los formatos que la app reconoce. Los movimientos de las cajas de ahorro siguen fuera. El PRD se actualiza en este cambio.
>
> Decidido por Noelia el 2026-12-14: lo que importa es qué se gastó, dónde y cuánto dentro del total a pagar, con el vencimiento. Las cuotas que faltan pagar, el pago mínimo, los límites y las tasas no se muestran. Agrupar los consumos por categoría queda para otro cambio.
>
> Sobre la regla 6 de la constitución ("nada específico de un grupo en el código"): un formato de resumen es como una fuente de precios (PPI, Alpaca). Vive en el código y sirve a cualquier copia que tenga una tarjeta de ese banco. Qué tarjetas tiene cada persona, y a qué categoría va cada resumen, siguen siendo datos.

## 1. Overview

En Gastos se puede subir el PDF del resumen de una tarjeta de crédito. La app lee cada línea, comprueba que la suma da el total a pagar al centavo y lo guarda como un gasto por moneda, con fecha de vencimiento. Al tocar ese gasto se ve todo lo que compone el total: cada consumo con su fecha, comercio y monto, y los impuestos e intereses.

## 2. Usuarios objetivo

- **Quien paga la tarjeta (Noelia y Sergio).** Quiere saber qué hay dentro de los $ 300.000 que tiene que pagar, sin abrir el PDF del banco.
- **Quien mira los gastos del mes.** Quiere que lo de la tarjeta cuente en el mes en que se paga, con el monto exacto, sin cargar cada consumo a mano.

## 3. Contexto del problema

Hoy la tarjeta se carga, si se carga, como un gasto suelto con el total, y no se sabe qué hay adentro. Cargar cada consumo a mano lleva tiempo y es fácil equivocarse por centavos. El detalle está en el resumen en PDF que da cada banco, pero cada uno lo arma distinto y no se puede buscar ni sumar.

Los resúmenes reales que se probaron (Visa de Santander, Visa de ICBC y la tarjeta de Mercado Pago) tienen texto legible, no piden contraseña y sus líneas suman exactamente el total a pagar.

## 4. Señales de éxito

- A fin de mes, Noelia abre el gasto de la tarjeta y dice en qué se fue la plata sin abrir el PDF.
- El total que muestra LemonHouse es el mismo del resumen, al centavo, en los tres bancos.

## 5. Alcance

### Entra

- Subir el PDF de un resumen de tarjeta desde Gastos, elegir de qué tarjeta es y a qué categoría de gastos va, ver una vista previa y confirmar.
- Formatos reconocidos: Visa de Santander, Visa de ICBC y tarjeta de crédito de Mercado Pago.
- La tarjeta como algo que tiene dueño, igual que una cuenta.
- Un gasto por cada moneda con saldo a pagar (pesos y, si hay, dólares), con la fecha de vencimiento.
- El detalle del resumen al tocar ese gasto.
- Borrar un resumen entero, con sus gastos.
- Actualizar el PRD: en la sección 7, "Importar resúmenes bancarios" pasa a "Importar movimientos de cajas de ahorro o de bancos sin formato reconocido"; en el glosario se suma "Resumen de tarjeta: el detalle de lo que se paga en un vencimiento de una tarjeta de crédito, leído del PDF del banco".

### Queda fuera

| Qué | Motivo |
|---|---|
| Cuotas que faltan pagar, pago mínimo, límites y tasas | No se pidió. Lo que importa es qué compone el total de este vencimiento (Noelia, 2026-12-14) |
| Categoría por cada consumo y su lugar en el gráfico del mes | Va en otro cambio. Los nombres de los comercios vienen crípticos y conviene ver primero qué agrupaciones sirven |
| Avisar si un consumo ya se cargó a mano | Muy complejo para lo que aporta. La regla de uso es no cargar a mano lo pagado con tarjeta |
| Corregir o editar una línea del resumen | Es la copia de lo que dice el banco. Si algo está mal, se borra el resumen y se sube otra vez |
| Resúmenes con contraseña o escaneados | Ninguno de los tres probados los tiene. Si aparece uno, se avisa que no se puede leer |
| Otros bancos | Va en otros cambios, uno por formato, con un resumen real para probarlo |
| Traer el resumen solo, por mail o desde el banco | Santander manda por mail solo un aviso con totales, sin el PDF, y nadie quiere dar sus claves del banco |
| Convertir los dólares a pesos | Regla 2. Cada moneda tiene su gasto y su total |

## 6. Comportamiento esperado

### Subir un resumen

- **C175 (P0) AGREGA.** DADO un PDF de un formato reconocido, CUANDO se sube desde Gastos, ENTONCES antes de guardar se ve una vista previa con la tarjeta, la fecha de cierre, la fecha de vencimiento, cada línea (fecha, descripción, cuota "n de m" si la tiene, monto y moneda) y el total a pagar de cada moneda.
- **C176 (P0) AGREGA.** DADO la vista previa, CUANDO se confirma, ENTONCES se guarda el resumen y aparece en Gastos un gasto por cada moneda con saldo a pagar mayor que cero, con el monto exacto del total a pagar, la fecha de vencimiento y la categoría elegida. Ejemplo: un resumen con $ 589.996,23 y US$ 1,99 deja dos gastos.
- **C177 (P0) AGREGA.** DADO un resumen cuyas líneas, en una moneda, no suman el total a pagar al centavo, CUANDO se sube, ENTONCES no se puede guardar, y se ve la diferencia ("Las líneas suman $ 867.809,15 y el resumen dice $ 589.996,23"). Nunca se guarda un resumen que no cuadra.
- **C178 (P0) AGREGA.** DADO un PDF que no es de un formato reconocido, que no tiene texto o que pide contraseña, CUANDO se sube, ENTONCES no se guarda nada y se ve "No puedo leer este resumen" con los formatos que sí se leen.
- **C179 (P0) AGREGA.** DADO un resumen ya guardado de una tarjeta, CUANDO se sube otra vez el mismo (misma tarjeta y misma fecha de cierre), ENTONCES no se guarda de nuevo y se avisa que ya está cargado, con un enlace a él.
- **C180 (P0) AGREGA.** DADO un resumen subido, CUANDO se guarda, ENTONCES LemonHouse guarda solo las fechas, las líneas y los totales. El archivo no se guarda ni se manda a ningún servicio de afuera, y no se guardan el nombre, el documento, el domicilio ni los números de cuenta del titular que trae el PDF.
- **C181 (P0) AGREGA.** DADO la carga de un resumen, CUANDO se elige la tarjeta, ENTONCES la tarjeta tiene dueño, como una cuenta (C6). El gasto queda comunitario, como cualquier gasto (C16), y asignarlo a una persona sigue siendo opcional.
- **C182 (P1) AGREGA.** DADO un resumen ya cargado, CUANDO se sube otro, ENTONCES la categoría viene elegida: la del resumen anterior de esa tarjeta, y si la tarjeta todavía no tiene, la del último resumen de cualquier tarjeta. Cuenta el último que dejó algún gasto, porque la categoría va en el gasto. Una categoría elegida a mano no se pisa al pasar a una tarjeta sin resúmenes. Ampliado por Noelia el 2026-12-15: la categoría es un dato del grupo (regla 6) y el código no sabe cuál es la de la tarjeta, pero después del primer resumen no hace falta elegirla más.

### Ver el detalle

- **C183 (P0) AGREGA.** DADO un gasto que viene de un resumen, CUANDO se toca, ENTONCES se ve la tarjeta, el vencimiento, el total a pagar en esa moneda y todas las líneas que lo componen en esa moneda: consumos, impuestos e intereses, devoluciones y ajustes (en negativo). La suma de lo que se ve es el total.
- **C184 (P0) AGREGA.** DADO un resumen donde lo del resumen anterior quedó en cero (se pagó todo), CUANDO se mira el detalle, ENTONCES no se muestran el saldo anterior ni el pago. Si quedó algo sin pagar, se muestra como una línea más, porque forma parte del total.
- **C185 (P1) AGREGA.** DADO un resumen con más de una tarjeta (una adicional), CUANDO se mira el detalle, ENTONCES los consumos se ven agrupados por tarjeta, con el subtotal de cada una.
- **C186 (P1) AGREGA.** DADO el detalle, CUANDO se mira, ENTONCES los consumos están ordenados por fecha, del más viejo al más nuevo, y una compra en cuotas dice qué cuota es ("cuota 2 de 12").
- **C187 (P0) AGREGA.** DADO el gasto de un resumen, CUANDO se mira el Resumen del mes o el gráfico de Gastos, ENTONCES cuenta en el mes del vencimiento, en su categoría y en su moneda, como cualquier otro gasto (C21, C90).
- **C192 (P1) AGREGA.** DADO el gasto de un resumen que también dejó un gasto en la otra moneda, CUANDO se toca, ENTONCES se lee "Este resumen también tiene US$ 1,99 en otro gasto", con un enlace a ese gasto. Ese monto se muestra aparte y no se suma al total (regla 2). Si la otra moneda quedó en cero o a favor, no hay otro gasto y no se dice nada. Decidido por Noelia el 2026-12-15, al cargar el primer resumen real.

### Borrar

- **C188 (P0) AGREGA.** DADO un resumen guardado, CUANDO se borra desde su detalle, con confirmación, ENTONCES se borran sus líneas y sus gastos en todas las monedas, y el mes deja de contarlos.
- **C189 (P0) AGREGA.** DADO el gasto de un resumen, CUANDO se intenta editar su monto, moneda o fecha, ENTONCES la app no lo permite y dice que viene del resumen. La categoría y la persona sí se pueden cambiar.

### Futuro

- **C190 (P2) AGREGA.** DADO las líneas de un resumen, CUANDO se agrupen por categoría (por ejemplo, con reglas como "todo lo de SHELLBOX va a Nafta"), ENTONCES el gráfico del mes podrá repartir la tarjeta entre categorías. Este cambio no debe impedirlo.
- **C191 (P2) AGREGA.** DADO otro banco, CUANDO se sume su formato, ENTONCES alcanza con agregar cómo se lee ese formato, sin cambiar cómo se guarda ni cómo se ve el resumen.

## 7. Posibles errores y mitigaciones

| Caso | Qué pasa |
|---|---|
| El PDF dibuja algunas líneas dos veces (pasa en ICBC) | La lectura no puede contarlas dos veces. Si igual pasara, la suma no cuadra y no se guarda (C177) |
| El PDF ubica los montos en un lugar distinto del que se ve (pasa en Santander) | La lectura no puede asignarle a un consumo el monto de otro. Si igual pasara, el total puede cuadrar con los montos cruzados, así que la vista previa muestra cada línea para revisarla antes de confirmar (C175) |
| Fechas sin año (pasa en Mercado Pago: "21/jun") | El año sale de la fecha de cierre: un mes posterior al del cierre es del año anterior |
| El banco cambia el formato del PDF | No cuadra o no se reconoce, y no se guarda (C177, C178). Nunca se guarda algo a medias |
| Total a pagar en cero o a favor en una moneda | No se crea gasto en esa moneda. El detalle igual se guarda y se ve desde el gasto de la otra moneda, o desde la lista de resúmenes si no hay ninguno |
| Se sube el resumen de una tarjeta equivocada | Se borra entero y se sube de nuevo (C188) |
| Un consumo con tarjeta ya cargado a mano | Se cuenta dos veces. Este cambio no lo detecta; la regla de uso es no cargar a mano lo pagado con tarjeta |
| Consumo en dólares con impuestos en pesos (percepciones) | Cada línea va en su moneda. El consumo suma al total en dólares y las percepciones al total en pesos |
| Datos personales en el PDF (nombre, documento, domicilio, cuentas) | No se guardan (C180). El repo es público, así que los ejemplos para probar cada formato son inventados |

## 8. Preguntas abiertas

- **No bloqueante.** Dónde se ve un resumen que no generó ningún gasto (saldo en cero en las dos monedas): en una lista de resúmenes de cada tarjeta, o solo como aviso al subirlo. Se decide al implementar.
