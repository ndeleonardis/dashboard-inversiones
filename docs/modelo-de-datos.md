# Modelo de datos de LemonHouse

> Estado. Propuesta del 2026-10-25, armada sobre el DER dibujado a mano por Noelia y su revisión. Las columnas exactas, los tipos y las restricciones se cerraron el 2026-10-26 en el plan de la v1, `docs/plans/2026-10-26-lemonhouse-v1.md`.

## Decisiones que dan forma al modelo

- **Una cuenta pertenece a una sola persona.** Es el caso real del grupo que la usa primero, donde cada cuenta bancaria o comitente está a nombre de una persona. La persona de una operación sale de su cuenta, así que la operación no apunta a la persona.
- **El login lo maneja Supabase, con Google.** La persona tiene un email opcional, que es su invitación. Solo entra a la app quien tiene su email cargado en una persona. Se usa el email y no el usuario de Supabase porque la invitación tiene que existir antes del primer ingreso, cuando ese usuario todavía no existe. Se descartaron tablas propias de login y de accesos, porque Supabase ya guarda las credenciales y registra los ingresos.
- **Instrumento general más detalle donde hace falta.** Todas las operaciones apuntan a una sola tabla de instrumentos, sin importar el tipo. Los tipos con campos propios (FCI, ON, CEDEAR) suman una tabla de detalle 1 a 1. Se descartaron una tabla por tipo sin la general, porque la operación necesitaría una clave foránea por tipo, y un campo jsonb para los atributos, porque no se puede validar ni relacionar.
- **La posición no se guarda, se calcula.** Lo que se tiene hoy de cada instrumento en cada cuenta sale de sumar compras y restar ventas. Guardarlo aparte permitiría que un día no coincida con las operaciones.
- **Las categorías son tablas.** Tipo de cuenta, de instrumento, de operación, de gasto y de ingreso, para que cada grupo arme las suyas. Los tipos de instrumento y de operación llevan además un código fijo, porque la app los usa en sus reglas. La ON pide vencimiento, la compra suma y la venta resta.

## Diagrama

```mermaid
erDiagram
  USUARIO_SUPABASE |o--o| PERSONA : "entra con el email de"
  PERSONA ||--o{ CUENTA : "es dueña de"
  TIPO_CUENTA ||--o{ CUENTA : tipifica
  CUENTA ||--o{ OPERACION : origina
  TIPO_OPERACION ||--o{ OPERACION : clasifica
  INSTRUMENTO ||--o{ OPERACION : "se opera en"
  TIPO_INSTRUMENTO ||--o{ INSTRUMENTO : tipifica
  TIPO_INSTRUMENTO ||--o{ TIPO_MERCADO : "admite"
  MERCADO ||--o{ TIPO_MERCADO : "admite"
  TIPO_MERCADO ||--o{ INSTRUMENTO : "cotiza en"
  INSTRUMENTO ||--o| INSTRUMENTO_FCI : detalle
  INSTRUMENTO ||--o| INSTRUMENTO_ON : detalle
  INSTRUMENTO ||--o| INSTRUMENTO_CEDEAR : detalle
  INSTRUMENTO ||--o{ PRECIO : "cotiza (v2)"
  PERSONA ||--o{ INGRESO : cobra
  CUENTA |o--o{ INGRESO : "cobrado en"
  TIPO_INGRESO ||--o{ INGRESO : clasifica
  PERSONA |o--o{ GASTO : "vacío es comunitario"
  TIPO_GASTO ||--o{ GASTO : clasifica
  PERSONA ||--o{ TARJETA : "es dueña de"
  TARJETA ||--o{ RESUMEN_TARJETA : "tiene"
  RESUMEN_TARJETA ||--o{ RESUMEN_TARJETA_LINEA : detalla
  RESUMEN_TARJETA ||--o{ RESUMEN_TARJETA_TOTAL : "a pagar"
  RESUMEN_TARJETA |o--o{ GASTO : "deja uno por moneda"
  OPERACION {
    date fecha
    numeric cantidad
    numeric precio_unitario
    text moneda "ARS o USD"
    numeric comision
  }
```

## Entidades

| Entidad | Qué guarda | Campos principales |
|---|---|---|
| `persona` | Cada integrante del grupo | nombre, email (opcional, es la invitación) |
| `tipo_cuenta` | Catálogo de tipos de cuenta | nombre (banco, comitente nacional, comitente del exterior, billetera) |
| `cuenta` | Cuenta bancaria o comitente de una persona | persona, tipo de cuenta, entidad (Santander, IOL, Schwab), nombre |
| `tipo_instrumento` | Catálogo de instrumentos | código, nombre (Acción, CEDEAR, ON, ETF, FCI, Cripto) y cada cuánto cotiza |
| `mercado` | Catálogo de mercados | código, nombre (Argentina, USA, Cripto) y si va solo en dólares |
| `tipo_mercado` | Qué mercados admite cada tipo de instrumento | tipo, mercado y cuál es el por defecto. La acción y el ETF admiten Argentina y USA; CEDEAR, ON y FCI, Argentina; la cripto, Cripto |
| `instrumento` | La especie exacta que se opera | tipo, ticker con sufijo (AAPL, AAPLD, AAPLC), nombre, moneda, mercado (de ahí sale a qué fuente se le pide el precio), vencimiento (solo la ON) |
| `instrumento_fci` | Detalle de un FCI | código CAFCI, la clave para pedir el precio a la FastAPI |
| `instrumento_on` | Detalle de una ON | emisor, valor nominal residual |
| `instrumento_cedear` | Detalle de un CEDEAR | ratio, subyacente |
| `tipo_operacion` | Catálogo de operaciones | nombre (COMPRA, VENTA, y después renta, dividendo, amortización) |
| `operacion` | Cada compra o venta | cuenta, instrumento, tipo, fecha, cantidad, precio unitario, moneda (la del instrumento), comisión |
| `posicion` (vista) | Lo que se tiene hoy | se calcula de `operacion` por cuenta e instrumento, con el valor del último `precio` (vacío si no hay) |
| `tipo_gasto` y `gasto` | Salidas de plata | persona (opcional, vacía es comunitario), tipo, fecha, monto, moneda, descripción |
| `tipo_ingreso` e `ingreso` | Entradas de plata | persona, cuenta (opcional), tipo, fecha, monto, moneda, descripción |
| `precio` (v2) | Valor de mercado de un instrumento en una fecha | instrumento, fecha, valor, cada cuántas unidades (`cada`), moneda (la del instrumento), fuente, hora de captura. Una fila por instrumento y fecha: si la fuente corrige el valor, se reemplaza. La escribe solo el proceso externo, con el rol `carga_precios` |

### Pedido de precios de mercado

> Cambio `docs/changes/2026-12-10-precio-de-acciones-cedears-y-ons/`. Los precios de las acciones, los CEDEARs y las ONs se piden al abrir la app, como mucho una vez cada 20 minutos.

- `pedido_de_precios` es una tabla de una sola fila: cuándo fue el último pedido (`pedido_en`) y qué día se mandó el último aviso de cada tipo (`avisado_el` y `falla_avisada_el`). Los miembros la leen y nadie la escribe directo.
- `reservar_pedido_de_precios()` la llama el proceso con la sesión de quien abrió la app. Falla si no es del grupo, y devuelve `true` solo si el último pedido fue hace más de 20 minutos, anotando el nuevo en el mismo paso: dos aperturas a la vez dan un solo `true`.
- Desde el cambio `docs/changes/2026-12-11-precio-de-acciones-y-etf-de-usa/`, el mismo pedido trae de Alpaca las acciones y los ETF de USA y la cripto. `instrumentos_a_cotizar()` devuelve el mercado de cada instrumento, y con él el proceso decide la fuente: Argentina a PPI, USA y Cripto a Alpaca.
- `reservar_aviso_del_dia()` y `reservar_aviso_de_falla_del_dia()` las usa solo `carga_precios`, y devuelven `true` una vez por día argentino: la primera para el mail de instrumentos sin precio (`avisado_el`) y la segunda para el de falla (`falla_avisada_el`). Cada aviso tiene su tope, así uno no tapa al otro.

### Evolución de un FCI

> Cambio `docs/changes/2026-12-03-precio-de-los-fci/`. Las dos funciones leen con los permisos de quien pregunta (`security invoker`), así que el RLS sigue valiendo.

- `evolucion_de_la_posicion(cuenta, instrumento)` devuelve un punto por cada día con valor publicado desde la primera compra de esa cuenta: la fecha, el valor de la tenencia (las cuotapartes de ese día por el valor de ese día) y lo invertido a costo promedio con las operaciones hasta ese día. Un día sin valor no tiene fila: no se rellena ni vale cero.
- `rinde_del_fondo(instrumento)` devuelve cuánto cambió el valor de la cuotaparte, como fracción, en los últimos 30 días y desde el primer valor, con la fecha desde la que se midió. No depende de las operaciones. Lo que no se puede medir viene vacío, nunca en cero.
- `instrumentos_a_cotizar()` suma `ultima_fecha`, la fecha del último valor guardado de cada instrumento, que el flujo usa para saber a cuáles les falta el histórico.
- **Evolución del total invertido (por persona o del grupo).** Todavía no existe, porque los demás instrumentos no tienen histórico. Cuando lo tengan, se arma con las mismas piezas: valor y costo a una fecha, por cuenta. Nada de lo de arriba lo impide.

### Inversiones

> Cambio `docs/changes/2026-12-09-menu-e-inversiones/`. Todo lee con los permisos de quien pregunta (`security invoker`), así que el RLS sigue valiendo.

- `inversiones(persona, cuenta)` devuelve una fila por instrumento con lo que hay en las cuentas filtradas: cantidad, costo (la suma de los costos de cada cuenta, cada uno con precio promedio), precio promedio, precio actual, fecha del valor, valor y rendimiento. Con cuenta vale la cuenta, si no la persona, y sin ninguna, todo. Los precios van en la unidad que se muestra: por cuotaparte en un FCI y cada 100 de valor nominal en una ON. Sin precio, el precio actual, el valor y el rendimiento vienen vacíos, nunca en cero.
- `totales_de_inversiones(persona, cuenta)` devuelve una fila por moneda con algo invertido, con los mismos filtros. Con algún instrumento sin precio, el valor es parcial, dice cuántos faltan y no hay rendimiento, igual que `invertido_grupo`.
- `operacion_vigente` (vista) tiene cada operación de la tenencia actual de cada cuenta e instrumento: las que vienen después de la última vez que la cuenta quedó en cero. Una compra trae lo invertido (con la comisión), su valor con el último precio y su rendimiento. Una venta los trae vacíos, porque el costo sigue el precio promedio y una venta no sale de una compra en particular.

### Resumen de tarjeta

> Cambio `docs/changes/2026-12-14-resumen-de-tarjeta/`. El PDF se lee en el navegador y no se guarda: a la base llegan solo las fechas, las líneas y los totales, sin el titular.

| Entidad | Qué guarda | Campos principales |
|---|---|---|
| `tarjeta` | Una tarjeta de crédito de una persona. No es una cuenta: ninguna operación ni ingreso la usa | persona (dueña), nombre ("Visa Santander"), único por persona sin importar mayúsculas |
| `resumen_tarjeta` | Un resumen subido | tarjeta, formato (qué lector lo leyó), fecha de cierre, fecha de vencimiento. Uno por tarjeta y cierre |
| `resumen_tarjeta_total` | El total a pagar de cada moneda, como lo dice el resumen | resumen, moneda, total (puede ser cero o a favor) |
| `resumen_tarjeta_linea` | Cada línea del resumen, en el orden del PDF | resumen, orden, sección (`saldo_anterior`, `pagos`, `consumos`, `impuestos`, `ajustes`), fecha (opcional), descripción, tarjeta ("terminada en 3013", opcional), cuota (número y de cuántas), monto con signo, moneda |

`gasto.resumen_tarjeta_id` enlaza el gasto que deja cada moneda con total mayor que cero, con la fecha de vencimiento y la categoría elegida al subirlo. Así el Resumen del mes y el gráfico de Gastos lo cuentan como cualquier gasto.

- `guardar_resumen_tarjeta(tarjeta, categoría, resumen)` es la única forma de cargar un resumen. Vuelve a cuadrarlo: si las líneas de una moneda no suman su total al centavo, falla con `LH008` y no guarda nada. El mismo cierre de la misma tarjeta da `LH009`, con el id del que ya está.
- Un trigger protege el gasto de un resumen (`LH010`): no se le cambia el monto, la moneda ni la fecha, no se engancha ni se desengancha de un resumen, y no se borra suelto. La categoría, la persona y la descripción sí se cambian.
- Borrar el resumen borra en cascada sus totales, sus líneas y sus gastos. Una tarjeta con resúmenes no se borra.
- Las líneas y los totales solo se leen. Nadie los edita: son la copia de lo que dice el banco.

### Pesaje, aparte de lo financiero

Pesaje es un módulo opcional (`docs/changes/2026-11-03-pesaje/`). Sus tablas no se relacionan con ninguna financiera: quienes se pesan no son personas del grupo, así una mascota nunca aparece en cuentas, gastos ni ingresos.

| Entidad | Qué guarda | Campos principales |
|---|---|---|
| `pesaje_integrante` | Quién se pesa, persona o mascota | nombre (único), objetivo (`bajar`, `subir` o `ninguno`), activo |
| `pesaje` | El peso de alguien en una fecha | integrante, fecha, peso en kg (mayor que 0, hasta 300, con 2 decimales), observaciones. Uno por integrante y fecha |
| `pesaje_con_variacion` (vista) | Cada pesaje listo para la tabla | el nombre y el objetivo actuales, y la variación contra el pesaje anterior del mismo integrante (vacía en el primero) |

La carga de todos juntos pasa por `guardar_pesajes(fecha, pesos)`, que guarda todo o nada. Un integrante con pesajes no se borra: se desactiva.

Todas las tablas llevan fecha de alta y quién cargó la fila.

## Reglas que hace cumplir la base

Las reglas del PRD no se confían a la interfaz. La base las impide.

- **Moneda solo ARS o USD**, en operaciones, gastos, ingresos y precios.
- **Una operación no existe sin cuenta ni instrumento.**
- **La moneda de una operación es la de su instrumento.** Una clave foránea doble (instrumento y moneda) lo impone, y además impide cambiarle la moneda a un instrumento con operaciones.
- **Ninguna venta deja la posición en negativo**, ni al cargarla ni al editar o borrar una compra anterior.
- **Una ON no existe sin vencimiento.** Al vencer deja de cotizar, y sin la fecha su último precio quedaría congelado como si siguiera vigente.
- **Un gasto sin persona es comunitario.** Es el valor por defecto y no hace falta elegir nada al cargarlo.
- **Sin precio no es cero.** Una posición sin precio tiene el valor vacío, y un total con alguna sin precio cuenta cuántas faltan y no tiene rendimiento.
- **Un precio deja de valer si cambia la clave con que se pidió.** Al cambiar el código CAFCI, el ticker, la moneda o el mercado de un instrumento, sus precios se borran, y el proceso externo trae los nuevos.
- **Cada instrumento tiene un mercado que su tipo admite.** Una clave foránea doble (tipo y mercado) a `tipo_mercado` lo impone: no hay un CEDEAR en USA ni una cripto en Argentina. Sin mercado, toma el por defecto de su tipo.
- **Lo de USA y la cripto va en dólares.** Un control de `instrumento` rechaza el mercado USA o Cripto en pesos, porque sus fuentes cotizan en dólares y la app nunca convierte.

## Trampas de dominio

- **Una migración que rellena una columna con `update` pisa la autoría.** El trigger `<tabla>_autoria` marca cada fila como modificada en ese momento y sin autor. Pasó el 2026-12-11 con el mercado de los instrumentos. Hay que apagarlo alrededor del relleno: `alter table … disable trigger <tabla>_autoria` y después `enable`.

- **El ticker define la moneda.** AAPL cotiza en pesos, AAPLD en dólar MEP y AAPLC en dólar cable. Las ONs siguen el mismo patrón (O en pesos, D en MEP, C en cable).
- **Las ONs cotizan cada 100 de valor nominal.** El valor de una posición sería cantidad × precio / 100. Es la convención que se ve en los datos y la que adopta la v1. Si hiciera falta corregirla, es un dato de `tipo_instrumento`, no código.
- **El valor de un FCI que da la CAFCI es por mil cuotapartes.** El valor de una posición es cantidad × valor / 1000. Las operaciones se cargan por cuotaparte, así que `tipo_instrumento.precio_cada` del FCI vale 1. Por eso el "cada mil" de la CAFCI va en cada precio (`precio.cada`), tal como lo publica la fuente, y no en el tipo de instrumento.

- **El PDF de un resumen no se lee como se ve.** pdf.js devuelve el texto en el orden en que el banco lo escribió, no por posición. Santander dibuja algunos montos en otra fila que la de su consumo, así que se leen en el orden del archivo y nunca se ordenan por altura. ICBC dibuja algunas líneas dos veces, una encima de otra, para que se vean en negrita: un texto igual a uno anterior en el mismo lugar se descarta. Si algo de esto se escapara, el resumen no cuadra y no se guarda.
- **Mercado Pago no trae el año.** Sus fechas dicen día y mes. El cierre toma el año del día en que se sube el resumen, sin pasar de hoy, y las demás fechas lo toman del cierre.

## Cómo se escala a cuentas compartidas

Hoy no hay cuentas compartidas. Si aparecen, son dos cambios acotados.
1. `cuenta.persona_id` se reemplaza por una tabla `cuenta_persona` que relaciona muchas personas con muchas cuentas.
2. `operacion` pasa a guardar qué persona invirtió, con una clave foránea compuesta contra `cuenta_persona` para que solo pueda ser alguien de esa cuenta.

Las operaciones ya cargadas se migran asignándolas al dueño actual de su cuenta.

## Cerrado en el plan de la v1

- **Columnas, tipos y restricciones.** En la sección 5 del plan.
- **Moneda de la operación.** Se guarda en la operación, y la base exige que sea la del instrumento.
- **Precio promedio.** Se calcula en la vista `posicion` con un agregado SQL. Cada compra suma su monto más su comisión, y cada venta descuenta al promedio vigente (C12 de la spec de la v1).
- **Vencimiento de la ON.** Va en `instrumento` y no en `instrumento_on`, para que "una ON sin vencimiento no existe" sea una restricción de una sola tabla.
- **Persona e invitación.** La persona lleva el email en lugar de apuntar al usuario de Supabase.
