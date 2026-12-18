# Spec de LemonHouse v1

> Producto nuevo. Fecha 2026-10-26. Contexto permanente en `PRD.md`, modelo de datos propuesto en `docs/modelo-de-datos.md`. Esta spec dice qué hace la v1, no cómo se construye.
>
> Actualizada el 2026-10-26, al aprobar el plan. Suma C32 (instalable en el celular) y C33 (notebook), y resuelve la moneda de la operación.
>
> Actualizada el 2026-10-29, durante la implementación. Detalla los datos propios del CEDEAR y de la ON (C10), los filtros de operaciones (C15) y la cuenta del mes de una persona (C25). Suma el límite de la lista de operaciones y deja el iPhone fuera de la v1, porque el primer grupo usa celulares Samsung y una Mac.
>
> Actualizada el 2026-10-29, al verificar la v1. La página de privacidad se ve sin entrar (C1), y la app instalada abre en su propia ventana, sin la barra del navegador (C32).
>
> Cerrada el 2026-10-30 con el tag `v1.0`. La copia real se levantó siguiendo `docs/levantar-una-copia.md`, que se corrigió en cada paso que no coincidía con los paneles (C28). En el sitio publicado, Noelia y Sergio entraron y llegaron al resumen (C2), y una cuenta no invitada vio el rechazo sin que se creara su usuario (C3). La app se instaló en un Samsung con Chrome, y desde ella se entró con Google sin pasar a una pestaña de Chrome (C32). Samsung Internet no la instala, probablemente porque la app no tiene service worker, que el plan descartó a propósito.
>
> Actualizada el 2026-11-03 al cerrar el cambio `docs/changes/2026-11-03-valor-actual/`, el primero de la v2: valor actual de las posiciones y de lo invertido (C34 a C42). C40 reemplaza a C23 y C29 sale de "Futuro". Se suman las aclaraciones de la verificación (C39, C40, C41, C42 y la tabla de errores).
>
> Actualizada el 2026-11-03 al cerrar el cambio `docs/changes/2026-11-03-pesaje/`: Pesaje, un módulo opcional fuera de lo financiero (C43 a C62). Se suman las decisiones de la verificación (C50, C54 y C56).
>
> Actualizada el 2026-11-13 al cerrar el cambio `docs/changes/2026-11-13-instrumento-en-la-operacion/`: el instrumento se elige por su tipo y uno nuevo se carga en la misma operación (C76 a C89). C76 reemplaza a C11, C80 y C88 a C8, C81 a C9 y C82 a C10.
>
> Actualizada el 2026-11-26 al cerrar el cambio `docs/changes/2026-11-24-resumen-de-gastos/`: en Gastos, el reparto del mes por categoría arriba de la grilla, de a una moneda, y tocar una barra filtra la grilla (C90 a C101). Se suman C104, pedido al verificar, y las decisiones de la verificación (C90, C97 y C101). C102 y C103 van a "Futuro". Adelanta una parte de la v3 ("Gráficos").
>
> Actualizada el 2026-12-03 al cerrar el cambio `docs/changes/2026-12-03-precio-de-los-fci/`: los valores de los FCI llegan solos cada noche, con aviso por mail, y cada FCI muestra su evolución y el rinde del fondo (C105 a C119, C121 y C122). C120 va a "Futuro". Se suman las decisiones de la verificación: C114 (el botón "Ver evolución"), C119 (el rinde de 30 días se mide desde la fecha del último valor), C121 (recuperar los días perdidos) y C122 (sin días sin cuotapartes). Adelanta una parte de la v3 ("Historia del valor").

> Actualizada el 2026-12-10 al cerrar el cambio `docs/changes/2026-12-09-menu-e-inversiones/`: el menú agrupa las tablas en "Tablas Mant." (C123 a C126) y la posición sale de la cuenta a una pantalla propia, Inversiones, que junta lo de todas las cuentas por instrumento (C127 a C144). C135 modifica C12, C136 modifica C34, C37 y C39, y C137 modifica C114: se reescriben en su lugar con el cambio aplicado. Se suman las decisiones de la verificación (C130, C131, C144 y la tabla de errores).

> Actualizada el 2026-12-11 al cerrar el cambio `docs/changes/2026-12-10-precio-de-acciones-cedears-y-ons/`: el precio de las acciones, los CEDEARs y las ONs llega de la API de PPI al abrir la app, como mucho una vez cada 20 minutos, con aviso por mail (C148 a C159). C160 va a "Futuro". La fuente era Open BYMA Data, que solo responde a pedidos que se hacen pasar por un navegador. Se suman las decisiones de la verificación y de la revisión de código, entre ellas C156 (un mail de cada tipo por día) y la tabla de errores.

> Actualizada el 2026-12-11 al cerrar el cambio `docs/changes/2026-12-11-precio-de-acciones-y-etf-de-usa/`: cada instrumento tiene mercado (Argentina, USA o Cripto, C161 a C166), y al abrir la app el mismo pedido trae de Alpaca el precio de las acciones y los ETF de USA, con 15 minutos de demora, y el de la cripto contra el dólar (C167 a C170, C172 a C174). Alpaca reemplaza a CoinGecko para la cripto, que se carga siempre en dólares. C148, C149, C155 y C156 se reescriben en su lugar. C171 va a "Futuro". Se suman las decisiones de la verificación y de la revisión de código (C161, C164, C156 y la tabla de errores).

> Actualizada el 2026-12-18 al cerrar el cambio `docs/changes/2026-12-17-cartera-en-el-resumen/`: el bloque de inversiones del resumen deja las tarjetas por persona y del grupo, y muestra lo que hay en cartera, de todos, en una tarjeta por moneda con el valor y el rendimiento de cada instrumento y el total, y un enlace a Inversiones para ver de quién es cada cosa (C193 a C200). C193 reemplaza a C40. Sale de "Queda fuera" que el Resumen lleve a Inversiones. Se suma la decisión de la verificación (C199) y la tabla de errores.

## 1. Overview

La v1 de LemonHouse permite entrar con usuario y registrar en un solo lugar las personas del grupo, sus cuentas, los instrumentos, las compras y ventas, los gastos y los ingresos, en pesos y en dólares. Una pantalla de resumen muestra cuánto quedó del mes para invertir y cuánto hay invertido a costo de compra, por persona y del grupo. Desde el 2026-11-03 muestra también cuánto vale hoy cada posición y lo invertido, con el último precio conocido y su fecha. Desde el 2026-12-18 el resumen muestra lo que hay en cartera, de todos, con el valor y el rendimiento de cada instrumento, y de quién es cada cosa se ve en Inversiones. Los precios los trae un proceso externo: los FCI cada noche y, desde el 2026-12-11, las acciones, los CEDEARs y las ONs al abrir la app.

## 2. Usuarios objetivo

- **Sergio y Noelia**, el primer grupo. Cada uno tiene cuentas a su nombre y comparten gastos. Necesitan dejar el Excel de inversiones y saber a fin de mes cuánto les quedó para invertir.
- **Cualquier persona sola o grupo chico** que levante su propia copia. Necesita poder cargar sus propias personas, cuentas y categorías sin tocar el código.

## 3. Contexto del problema

Hoy los gastos están en una planilla o en la cabeza, las inversiones repartidas entre bancos y brokers y anotadas en un Excel, y lo que queda para invertir se calcula a ojo. Entre dos personas se suma no saber qué es de quién. El Excel mezcla monedas con facilidad y no dice desde qué cuenta se hizo cada compra.

## 4. Señales de éxito

- Sergio y Noelia cargan sus compras y ventas en LemonHouse y dejan de actualizar el Excel de inversiones.
- A fin de mes miran el resumen y saben cuánto les quedó para invertir, en pesos y en dólares, sin hacer cuentas a mano.

## 5. Alcance

### Entra

- Entrar con la cuenta de Google, solo para los emails invitados. Salir.
- Invitar un email lo hace quien administra la copia, fuera de la app.
- Alta, edición y baja de personas, cuentas, operaciones (compra y venta), gastos e ingresos.
- Instrumentos: el alta se hace en la compra de uno nuevo, en la misma pantalla de la operación. En Instrumentos se ven, se corrigen y se borran (cambio del 2026-11-13).
- Categorías de gastos e ingresos precargadas.
- Inversiones: en qué está invertido todo, una fila por instrumento sumada entre las cuentas y agrupada por tipo, con el detalle de cada cuenta y de cada compra y venta, calculado de las operaciones. Filtros por persona y por cuenta, y totales separados en pesos y en dólares (cambio del 2026-12-09).
- Un menú con lo de todos los días (Resumen, Gastos, Ingresos, Operaciones e Inversiones) y las tablas que se tocan poco (Cuentas, Instrumentos, Categorías y Personas) en el desplegable "Tablas Mant." (cambio del 2026-12-09).
- Resumen con dos bloques: el mes (ingresos, gastos, lo que queda) y lo que hay en cartera, de todos, en una tarjeta por moneda con el valor y el rendimiento de cada instrumento y el total, con un enlace a Inversiones (cambio del 2026-12-17).
- Registro de quién cargó cada cosa y cuándo.
- Carga inicial de las tenencias actuales a mano, como una compra por tenencia.
- Instalar la app en el celular desde el navegador, y usarla también desde la notebook.
- Una página de privacidad pública, que Google pide para publicar el login.
- Pesaje, un módulo opcional y apagado por defecto: la lista de quiénes se pesan con su objetivo, la carga semanal de todos juntos, la tabla con la variación y el gráfico de cada uno (cambio del 2026-11-03).
- En Gastos, el reparto del mes por categoría: barras horizontales de mayor a menor, con monto y porcentaje, de a una moneda con un selector Pesos / Dólares. Tocar una barra filtra la grilla por esa categoría (cambio del 2026-11-24).
- Valor actual de cada posición, en la moneda del instrumento y con la fecha del valor, con la conversión de los FCI (cada mil cuotapartes) y de las ON (cada 100 de valor nominal). "Sin precio" cuando no hay valor conocido. Valor actual de lo invertido, por persona y del grupo, y el rendimiento (cambio del 2026-11-03).
- Cada noche, a las 23:30, el último valor de cada FCI con código CAFCI, y la primera vez todos los valores desde el 19/10/2026, sin cargar nada a mano. Un mail avisa si la corrida falla, si algún fondo no recibe valor o si la planilla del servicio de cuotapartes está vieja (cambio del 2026-12-03).
- Al abrir la app, el último precio de cada acción, CEDEAR y ON cargados, traído de la API de PPI por la especie exacta, como mucho una vez cada 20 minutos y sin hacer esperar la pantalla. Un mail avisa, como mucho uno de cada tipo por día, si algún instrumento no recibe precio o si el pedido falla (cambio del 2026-12-11).
- El mercado de cada instrumento (Argentina, USA o Cripto), y al abrir la app, en el mismo pedido que PPI, el precio de las acciones y los ETF de USA (todo el mercado, con 15 minutos de demora) y el de la cripto contra el dólar, traídos de Alpaca con una cuenta de práctica. Lo de USA y la cripto va siempre en dólares (cambio del 2026-12-11).
- En cada cuenta que tiene un FCI, dentro de Inversiones, un gráfico día por día de la tenencia contra lo invertido, y el rinde del fondo en los últimos 30 días y desde que hay datos (cambio del 2026-12-03).

### Queda fuera

| Qué | Motivo |
|---|---|
| Traer el valor de un ETF que cotiza en Argentina | Los ETF que se compran en Argentina se cargan como CEDEAR y tienen precio de PPI. Un ETF con mercado Argentina queda en "Sin precio" hasta que haga falta (cambio del 2026-12-11) |
| Cripto en pesos | Alpaca cotiza la cripto solo contra el dólar y la app nunca convierte. Decidido por Noelia el 2026-12-11: toda cripto se carga en dólares |
| Cripto que Alpaca no lista, y CoinGecko | Alpaca tiene unas 20 monedas: una que no tiene queda en "Sin precio" y el mail la nombra. CoinGecko sumaba otra cuenta y otras claves (cambio del 2026-12-11) |
| Precio de USA en tiempo real (IEX) | Gratis da los precios de una sola bolsa, que en papeles con poco volumen pueden no coincidir con el broker. Se prefiere todo el mercado con 15 minutos de demora (cambio del 2026-12-11) |
| Traer precios cuando nadie abre la app (cada 20 minutos o al cierre) | Decidido el 2026-12-10: importa el precio al abrir. Los días sin abrir la app no queda precio guardado (cambio del 2026-12-11) |
| Gráfico de evolución y rinde para acciones, CEDEARs y ONs | Con precios solo de los días en que se abre la app, el histórico tiene huecos y el gráfico se leería mal (cambio del 2026-12-11) |
| Gráfico de evolución y rinde para lo de USA y la cripto | Decisión de Noelia el 2026-12-11. Alpaca da cierres históricos y lo haría posible (C171) |
| La hora del precio | Se muestra la fecha, como en los FCI (C34). La hora no cambia ninguna decisión (cambio del 2026-12-11) |
| Comprar, vender, transferir o mirar saldos desde la app | No es para eso. LemonHouse solo lee precios, y nunca opera (cambio del 2026-12-11) |
| Mostrar los precios fuera del grupo | Los términos de PPI permiten el uso propio y prohíben retransmitir el dato a terceros. La app ya es solo para los miembros del grupo, con login (cambio del 2026-12-11) |
| API de IOL | Elegida primero el 2026-12-10 y cambiada por PPI el 2026-12-11: pide el usuario y la contraseña de la cuenta, que sirven también para entrar a la web, y la cuenta tiene plata. PPI usa claves de API propias, en una cuenta que casi no se usa (cambio del 2026-12-11) |
| Open BYMA Data | Solo responde a pedidos que se hacen pasar por un navegador. Probado el 2026-12-10 y el 2026-12-11, desde la notebook y desde la VM: con el identificador propio del pedido da 403 ("blocked by a Web Application Firewall"), y solo da 200 con un `User-Agent` de navegador. Disfrazar el pedido es esquivar un bloqueo puesto a propósito, y la app quedaría en "Sin precio" sin aviso si BYMA lo ajusta. No se vuelve a probar (cambio del 2026-12-11) |
| API oficial de BYMA | Pide contrato y USD 60 por mes (cambio del 2026-12-11) |
| data912 | Descartada por Noelia el 2026-12-10. Es un proyecto de hobby que avisa que puede apagarse (cambio del 2026-12-11) |
| Cargar o corregir un valor a mano desde la app | Poco impacto y riesgoso. Un valor escrito a mano puede quedar viejo o inventado sin que se note. Los valores vienen solo de las fuentes |
| Comprar un FCI por monto y que la app calcule las cuotapartes | Descartado el 2026-11-03. La compra se carga con los datos del comprobante del banco, que es el dato real |
| Historia del valor y los demás gráficos | Va en otra versión (v3). Se adelantaron el reparto de los gastos del mes (cambio del 2026-11-24) y la evolución de cada FCI (cambio del 2026-12-03) |
| Cotización del dólar | El servicio de cuotapartes no la trae, y la valuación no la necesita: cada posición se valúa en su moneda |
| Las correcciones que la CAFCI publica al día siguiente | El servicio guarda el valor de la noche y no baja las correcciones |
| Gráfico del total invertido, por persona o del grupo | Los demás instrumentos todavía no tienen histórico, así que saldría parcial todos los días. Va cuando estén sus fuentes (C120) |
| Ganancia en plata de la tenencia en un período, descontando compras y ventas | Muy complejo y fácil de leer mal. El gráfico ya muestra la plata, y el rinde del fondo dice cómo le fue al fondo |
| Rinde del último día y del mes en curso | Poco impacto. En un fondo de liquidez el día se mueve centésimas, y a principio de mes el mes en curso casi no dice nada |
| Avisos dentro de la app | Poco impacto para dos usuarios. La app ya muestra la fecha de cada valor y "Sin precio", y el mail cubre el resto |
| Reparto de las inversiones (por tipo, cuenta o persona) | Va en otro cambio, con o después del precio de los FCI, para no mostrar huecos de "sin precio" (C102) |
| Evolución de los gastos a lo largo de los meses | Poco impacto ahora. La pregunta es en qué se fue la plata del mes |
| Filtrar el gráfico de gastos o la grilla por persona | Poco impacto. El gráfico muestra todo el grupo, igual que la grilla (C103) |
| El gráfico de gastos en el Resumen | No se pidió. El Resumen ya muestra el total del mes |
| Juntar las categorías chicas del gráfico en "el resto" | Se confunde con la categoría "otros", y con barras horizontales entran todas |
| Presupuesto por categoría o alertas de gasto | Va en otra versión. No hay presupuestos cargados |
| Rentas, dividendos y amortizaciones en el rendimiento | Va en otra versión. Siguen sin poder cargarse (C30) |
| Importar el Excel o resúmenes bancarios | Poco impacto. La carga inicial es de una vez y a mano alcanza |
| Anular con contra-asientos | Muy complejo para la v1. Editar y borrar cubre la corrección |
| Rentas, dividendos y amortizaciones | Va en otra versión. El modelo los admite como tipo de operación |
| Entrar con email y contraseña | Poco impacto. Con Google no hay contraseñas que guardar ni resetear |
| Invitar personas desde la app | Prematuro. En un grupo chico se invita una vez, a mano |
| Permisos por persona | Prematuro. En una copia por grupo todos ven y editan todo |
| Cuentas compartidas, dividir gastos, efectivo sin invertir, impuestos, operar desde la app, varios grupos por copia | Fuera del producto según el PRD |
| Equivalencias entre pesos y dólares, y un total que sume las dos monedas | Prematuro. Exige elegir un dólar y una fecha. La regla de nunca mezclar monedas sigue igual |
| App en las tiendas (App Store y Play Store) | Muy complejo. Pide cuentas de desarrollador pagas y una revisión en cada actualización, y la app instalable desde el navegador resuelve lo mismo |
| Usar la app sin conexión | Poco impacto. Los datos viven en la base, así que sin conexión no hay nada actualizado que mostrar |
| Pesaje: pasar el historial del papel | No hace falta. Se empieza a cargar desde ahora |
| Pesaje: prenderlo o apagarlo desde una pantalla de la app | Muy complejo. La app no tiene pantalla de configuración y habría que crearla solo para esto (ver `docs/changes/2026-11-03-pesaje/decision-interruptor.md`) |
| Pesaje: un peso meta ("llegar a 55 kg") y cuánto falta | Va en otra versión. Con la dirección del objetivo alcanza para saber si se va bien |
| Pesaje: objetivo "mantener" | Prematuro. Exige definir un margen de tolerancia, y "bajar" ya cubre no querer subir |
| Pesaje: alertas o avisos | Poco impacto. Lo que se usa hoy es solo el registro |
| Pesaje: IMC, altura u otras medidas del cuerpo | Poco impacto, y suma datos de salud que hoy no se anotan |
| Pesaje: recordatorio semanal para pesarse | Poco impacto. El pesaje ya es una rutina |
| Pesaje: libras u otras unidades | Poco impacto. Todo se anota en kilogramos |
| Pesaje: relacionarlo con lo financiero (personas, cuentas, gastos) | Fuera del producto. Son cosas separadas a propósito |
| Escribir el ticker y que la app reconozca si ya existe | Descartado el 2026-11-13. El instrumento se elige de una lista por tipo |
| Crear un instrumento nuevo al editar una operación o en una venta | Poco impacto al editar, y no tiene sentido en una venta: no se vende lo que la cuenta no tiene (C14) |
| Crear la cuenta desde la operación | No se pidió. Las cuentas se cargan una sola vez |
| Sugerir tickers o nombres desde una fuente del mercado | Muy complejo. Quien carga conoce los tickers |
| Inversiones: gráfico de evolución de un FCI sumando todas sus cuentas | Muy complejo: cada cuenta tiene sus fechas de compra y su costo. El gráfico sigue siendo por cuenta, desde el detalle de la fila |
| Inversiones: asignar cada venta a una compra (las más viejas primero) para que las compras sumen exacto | Descartado el 2026-12-10. Es otro método de costo, distinto del precio promedio (C12), y los renglones no coincidirían con la fila sumada. Se muestran las compras como fueron y las ventas aparte |
| Inversiones: una columna de comisión | Ya está dentro de lo invertido (C12). La comisión de cada operación se ve en Operaciones |
| Inversiones: compras y ventas de antes de que la cuenta quedara en cero | Poco impacto. Son de una tenencia que ya se cerró y siguen en Operaciones |
| Inversiones: filtrar por tipo de instrumento o por moneda | Poco impacto. Las filas ya están agrupadas por tipo y los totales separados por moneda |
| Inversiones: instrumentos vendidos por completo en Inversiones | Poco impacto. Inversiones muestra lo que se tiene hoy; lo vendido sigue en Operaciones |
| Inversiones: recordar el filtro elegido al volver a entrar | Poco impacto. Se arranca siempre con todo |
| Resumen: ver lo de cada persona en el bloque de inversiones | Está en Inversiones con el filtro por persona (C134). El principio del PRD "se ve por persona y para todo el grupo" se cumple ahí y en el bloque del mes (cambio del 2026-12-17) |
| Resumen: lo invertido (costo de compra) en la cartera | Decidido por Noelia el 2026-12-17: valor y rendimiento. El costo sigue en Inversiones |
| Resumen: agrupar la cartera por tipo de instrumento | Decidido por Noelia el 2026-12-17: por moneda. Por tipo ya está en Inversiones (C128) |
| Resumen: cuánto pesa cada instrumento en la cartera (porcentaje) | No se pidió. Va en otro cambio si se decide |
| Resumen: abrir el detalle de un instrumento desde la cartera | Inversiones ya lo hace (C129). Un enlace al bloque alcanza |
| Menú: renombrar o reordenar entradas del menú desde la app | Muy complejo. Los nombres del menú son fijos |
| Instalar la app en un iPhone y entrar con Google desde ahí | Poco impacto. El primer grupo usa celulares Samsung (Android) y una Mac, donde LemonHouse se usa desde Safari como página. Si otro grupo lo necesita, se suma como cambio |

## 6. Comportamiento esperado

### Acceso

- **C1 (P0).** DADO alguien sin sesión, CUANDO abre cualquier pantalla, ENTONCES ve el login y no ve ningún dato.
  - La página de privacidad se puede leer sin sesión, y el login la enlaza. No nombra a ningún grupo.
- **C2 (P0).** DADO una persona cuyo email fue invitado, CUANDO entra con su cuenta de Google, ENTONCES llega al resumen.
- **C3 (P0).** DADO una cuenta de Google cuyo email no fue invitado, CUANDO intenta entrar, ENTONCES no entra, ve "Este email no tiene acceso a LemonHouse. Pedile acceso a quien administra la app".
- **C4 (P0).** DADO un usuario con sesión, CUANDO sale, ENTONCES vuelve al login y no puede ver datos con el botón de atrás.

### Personas y cuentas

- **C5 (P0).** DADO un usuario, CUANDO da de alta una persona con su nombre, ENTONCES la persona queda disponible para asignarle cuentas e ingresos. Puede tener usuario para entrar o no.
- **C6 (P0).** DADO una persona, CUANDO se crea una cuenta, ENTONCES la cuenta exige dueño, tipo (banco, comitente nacional, comitente del exterior, billetera) y entidad, y no se puede guardar sin dueño.
- **C7 (P0).** DADO una cuenta con operaciones o una persona con cuentas, CUANDO se intenta borrarla, ENTONCES la app no lo permite y dice qué la tiene en uso.

### Instrumentos

Desde el 2026-11-13 un instrumento nace en la compra de uno nuevo (C80). En Instrumentos se ven, se corrigen y se borran (C88). El tipo es acción, CEDEAR, ON, ETF, FCI o cripto, y sale de los datos, no del código.

- **C80 (P0).** DADO una compra con "Nuevo" elegido, CUANDO se mira el formulario, ENTONCES se piden ticker con su sufijo, nombre y moneda (pesos o dólares) del activo, debajo del tipo. El tipo es el que ya se eligió y no se vuelve a pedir. La moneda de la operación es la del activo y el total aparece con esa moneda. AAPL y AAPLD son dos instrumentos distintos. Reemplaza a C8.
- **C81 (P0).** DADO una ON nueva, CUANDO se intenta guardar la operación sin fecha de vencimiento, ENTONCES no se guarda nada y se pide la fecha. Reemplaza a C9, que vale igual al corregirla en Instrumentos.
- **C82 (P1).** DADO un FCI, un CEDEAR o una ON nuevos, CUANDO se dibujan sus campos, ENTONCES se pueden indicar sus datos propios (código CAFCI del FCI, ratio y subyacente del CEDEAR, emisor y valor residual de la ON). Reemplaza a C10, que vale igual al corregirlos en Instrumentos.
  - Los datos propios son opcionales, y solo se guardan los del tipo del instrumento. Si se le cambia el tipo, los del tipo anterior se borran.
  - El ratio del CEDEAR es cuántos CEDEAR equivalen a una acción del subyacente. Por ejemplo, 20 si 20 CEDEAR son una acción. Tiene que ser mayor que cero, con hasta 8 decimales.
  - El valor nominal de la ON es el residual: el porcentaje del valor nominal original que queda después de las amortizaciones. Vale 100 si todavía no amortizó, y tiene que ser mayor que 0 y no pasar de 100.
- **C83 (P0).** DADO una compra con un activo nuevo, CUANDO se guarda, ENTONCES quedan el activo y la operación. Si alguno de los dos no se puede guardar, no queda ninguno: nunca un activo sin su operación ni una operación sin activo. Lo escrito no se pierde y el error marca el campo que falló.
- **C84 (P0).** DADO un activo nuevo con un ticker y una moneda que ya existen, CUANDO se intenta guardar, ENTONCES no se guarda nada, se avisa que ese activo ya está cargado y se lo ofrece para elegirlo.
- **C85 (P0).** DADO un activo creado desde una operación, CUANDO se lo mira en Instrumentos, ENTONCES está igual que si se hubiera cargado ahí, con quién lo cargó y cuándo (C27).
- **C161 (P0).** DADO una compra de una acción o un ETF con "Nuevo" elegido, CUANDO se mira el formulario, ENTONCES además de lo que pide C80 se pide el mercado, Argentina o USA, que arranca en Argentina para la acción y en USA para el ETF. Con USA, la moneda queda en dólares y no se puede cambiar. Sin mercado elegido no se guarda y se pide "Elegí el mercado" en su campo. _Aclarado el 2026-12-11 en la revisión de código._
- **C162 (P0).** DADO un instrumento de otro tipo, CUANDO se crea, ENTONCES su mercado se pone solo y no se pregunta: Argentina para CEDEAR, ON y FCI, y Cripto para cripto. Con cripto, la moneda queda en dólares y no se puede cambiar.
- **C163 (P0).** DADO un instrumento, CUANDO se intenta guardar con un mercado que no corresponde a su tipo (un CEDEAR en USA, una cripto en Argentina), o con mercado USA o Cripto en pesos, ENTONCES no se guarda nada y se marca el campo. Ninguna acción ni ETF de USA ni ninguna cripto puede tener precio en pesos (regla 2).
- **C164 (P0).** DADO una acción o un ETF en Instrumentos, CUANDO se edita, ENTONCES se puede corregir su mercado entre Argentina y USA, aunque tenga operaciones. Al cambiarlo se borran sus precios, como pasa hoy al cambiar el ticker o la moneda, y el próximo pedido trae el de la fuente nueva. Si se le cambia el tipo y su mercado no corresponde al tipo nuevo, pasa al mercado por defecto del tipo nuevo, y sus precios también se borran. _Aclarado el 2026-12-11 al verificar y en la revisión de código: manda el código._
- **C165 (P0).** DADO los instrumentos que ya existen, CUANDO se suma el mercado, ENTONCES cada uno queda con el que le corresponde por su tipo: Argentina para acción, CEDEAR, ON y FCI, Cripto para cripto, y USA para ETF. Un ETF cargado en pesos queda en Argentina, porque USA en pesos no se permite (C163). _Ajustado al planear: la primera versión mandaba todos los ETF a USA._ Ninguno queda sin mercado. Una acción de USA que hoy está cargada (como `CRM`) queda en Argentina y se corrige a mano con C164. Si hay una cripto cargada en pesos, el cambio no se sube y dice cuál es, para corregirla antes.
- **C166 (P1).** DADO la lista de Instrumentos, CUANDO se mira, ENTONCES cada instrumento muestra su mercado.
- **C88 (P1).** DADO la pantalla Instrumentos, CUANDO se la abre, ENTONCES no ofrece "Nuevo instrumento", y la dirección de esa pantalla ya no existe. Editar y borrar un activo siguen igual. Si no hay activos, dice que se cargan al cargar una operación, con el enlace a "Nueva operación".

### Operaciones y posición

- **C76 (P0).** DADO "Nueva operación", CUANDO se mira el formulario, ENTONCES se exige cuenta, tipo de activo (acción, CEDEAR, cripto, ETF, FCI, ON), el activo, fecha, cantidad mayor que cero y precio unitario. La comisión es opcional. Sin cuenta no se guarda. La moneda sale del activo. Reemplaza a C11.
- **C77 (P0).** DADO un tipo de activo elegido, CUANDO hay activos cargados de ese tipo, ENTONCES aparece una lista con solo esos (ticker, nombre y moneda) y, en una compra, la opción "Nuevo" al final. Al elegir uno ya cargado se ve en qué moneda se opera y no se pide ningún dato del activo.
- **C78 (P1).** DADO un tipo de activo sin ningún activo cargado, CUANDO se lo elige en una compra, ENTONCES se dibujan directamente los campos del activo nuevo, sin pasar por una lista de una sola opción.
- **C79 (P1).** DADO un activo elegido o a medio escribir, CUANDO se cambia el tipo de activo, ENTONCES la elección se suelta y los campos se redibujan para el tipo nuevo. Lo escrito en fecha, cantidad, precio y comisión no se pierde.
  - Lo escrito para el activo nuevo (ticker, nombre, moneda y datos propios) sí se borra, para que no quede arrastrado a otro activo. Lo mismo al elegir el que ya está (C84). Decidido el 2026-11-13, al verificar.
  - El segundo campo se llama "Activo". Decidido el 2026-11-13, al verificar.
- **C86 (P1).** DADO una venta, CUANDO se elige el tipo de activo, ENTONCES la lista no ofrece "Nuevo". Si no hay activos de ese tipo, dice que no hay nada de ese tipo para vender. Si se pasa de compra a venta con "Nuevo" elegido, la elección se suelta.
- **C87 (P1).** DADO una operación ya cargada, CUANDO se la edita, ENTONCES el tipo de activo y el activo llegan elegidos, y se puede cambiar a otro ya cargado. No se ofrece "Nuevo".
  - En una venta o al editar, elegir un tipo sin activos no deja guardar: se pide un tipo que tenga activos cargados. Decidido el 2026-11-13, al verificar.
- **C89 (P1).** DADO una copia con cuentas y sin ningún activo, CUANDO se abre "Nueva operación", ENTONCES se ve el formulario, sin pedir que se cargue antes un instrumento. Si no hay cuentas, se pide cargar una.
- **C12 (P0).** DADO operaciones cargadas, CUANDO se mira Inversiones, ENTONCES cada instrumento muestra la cantidad (compras menos ventas) y el costo de compra en la moneda de las operaciones, por cuenta en el detalle (C129) y sumado entre las cuentas en la fila (C127). El costo de cada cuenta se calcula con precio promedio, y la fila suma los costos de cada cuenta: cada compra suma su monto más su comisión, y cada venta descuenta la cantidad vendida al promedio vigente, sin cambiarlo. Ejemplo: 10 a $ 100 y 10 a $ 200 dan un promedio de $ 150, y si después se venden 5 quedan 15 con un costo de $ 2.250. El método es provisorio y se revisa después de usarlo. _Modificado el 2026-12-09 por C135: la posición pasa de la cuenta a Inversiones._
- **C13 (P0).** DADO una operación cargada, CUANDO se edita o se borra, ENTONCES la posición y el resumen reflejan el cambio sin ningún paso extra.
- **C14 (P0).** DADO una posición de 10 unidades, CUANDO se carga una venta de 15, ENTONCES la app no la guarda y avisa que la cuenta solo tiene 10.
- **C15 (P1).** DADO una lista de operaciones, CUANDO se filtra por persona, cuenta o instrumento, ENTONCES se ven solo esas.
  - Los tres filtros se combinan. Con una persona elegida, solo se ofrecen sus cuentas.
  - Desde el detalle de un instrumento en Inversiones, cada cuenta lleva a sus operaciones de ese instrumento (C129). Cambio del 2026-12-09.
  - Los filtros de persona y cuenta son los mismos que en Inversiones (C130): una persona o cuenta borrada se ignora y se avisa, y una cuenta que no es de la persona elegida se suelta. Decidido el 2026-12-10, al verificar.

### Valor actual (cambio del 2026-11-03)

- **C34 (P0).** DADO una posición con un valor conocido de su instrumento, CUANDO se mira Inversiones, ENTONCES cada instrumento, y cada cuenta en su detalle, muestra, además de la cantidad y el costo, el valor actual (cantidad por el último valor conocido), en la moneda del instrumento, con la fecha de ese valor ("Valor al 02/11"). Si el valor es de otro año, la fecha lleva el año ("Valor al 02/11/2025"), así un fondo que dejó de publicar no parece de ayer. Decidido el 2026-11-03, en la revisión de código. _Modificado el 2026-12-09 por C136: se ve en Inversiones, no en la cuenta._
- **C35 (P0).** DADO un FCI, CUANDO se calcula su valor, ENTONCES se usa el valor de una cuotaparte, que es el publicado dividido 1.000. Ejemplo: 1.500 cuotapartes con un valor publicado de $ 2.345.678,90 valen $ 3.518.518,35.
- **C36 (P0).** DADO una ON, CUANDO se calcula su valor, ENTONCES el precio se toma cada 100 de valor nominal. Ejemplo: 1.000 de valor nominal a US$ 102,50 valen US$ 1.025.
- **C37 (P0).** DADO un instrumento sin ningún valor conocido, CUANDO se mira en Inversiones, ENTONCES el valor dice "Sin precio", nunca $ 0, en su fila, en cada cuenta del detalle y en cada compra, y el costo se sigue viendo. _Modificado el 2026-12-09 por C136._
- **C38 (P1).** DADO un valor con más de 7 días de antigüedad, CUANDO se muestra, ENTONCES se marca como desactualizado, junto a su fecha.
- **C39 (P1).** DADO un FCI sin código CAFCI, CUANDO se mira en Inversiones, ENTONCES su fila y cada cuenta del detalle dicen "Sin precio" y debajo "Falta el código CAFCI", que lleva al instrumento para cargarlo. Van en dos renglones para que el enlace se toque fácil en el celular. Decidido el 2026-11-03, al verificar. _Modificado el 2026-12-09 por C136._
- **C42 (P1).** DADO una posición o un total con valor actual, CUANDO se muestra, ENTONCES también se ve el rendimiento (valor actual menos costo, en monto y en porcentaje), en verde si gana y en rojo si pierde. Si el valor es parcial o no hay precio, no se muestra rendimiento.
  - Siempre lleva su signo, así no depende solo del color. Lo que redondea a $ 0,00 se muestra sin signo y sin color. Decidido el 2026-11-03, al verificar.

### Precio de los FCI (cambio del 2026-12-03)

Valores de cada noche:

- **C105 (P0).** DADO un FCI con código CAFCI, CUANDO pasa la corrida de la noche, ENTONCES queda guardado su último valor publicado con la fecha del valor (no la de la corrida), y su posición muestra el valor actual (C34, C35) sin que nadie cargue nada.
- **C106 (P0).** DADO un día sin publicación nueva (fin de semana, feriado o una planilla que no llegó), CUANDO pasa la corrida, ENTONCES el fondo sigue mostrando el último valor con su fecha. Nunca se guarda ese valor con la fecha de hoy, así C38 lo marca como desactualizado cuando corresponde.
- **C107 (P0).** DADO un FCI cargado en una moneda, CUANDO su valor llega en otra o con la moneda desconocida, ENTONCES ese valor no se guarda, el fondo queda con su último valor o "Sin precio", y el mail de esa noche lo nombra. Nunca se guarda un valor en una moneda que no es la del instrumento.
- **C108 (P0).** DADO una corrida repetida, o un valor que ya estaba guardado, CUANDO se vuelve a copiar, ENTONCES queda una sola fila por fondo y fecha, y los números de la app no cambian.

Histórico:

- **C109 (P0).** DADO la primera corrida, CUANDO termina, ENTONCES cada FCI con código CAFCI tiene guardados todos sus valores desde el 19/10/2026, o desde su primer valor si empezó a publicar después. Los días sin publicación no aparecen ni se rellenan.
- **C110 (P1).** DADO un FCI sin ningún valor guardado (se cargó después, o se le corrigió el código CAFCI y sus precios se borraron), CUANDO pasa la corrida siguiente, ENTONCES trae también su histórico desde el 19/10/2026, sin ningún paso a mano.
- **C121 (P1).** DADO un FCI con valores guardados pero con días sin copiar entre su último valor y hoy (el flujo no corrió, o el servicio estuvo caído), CUANDO pasa la corrida, ENTONCES trae también los valores desde el día siguiente al último guardado, sin ningún paso a mano. Un día sin publicación (fin de semana, feriado) no cuenta como hueco ni se rellena. _Agregado el 2026-12-03, al verificar el cambio._

Avisos:

- **C111 (P0).** DADO una corrida que no pudo terminar (el servicio de cuotapartes no respondió o la base rechazó los valores), CUANDO falla, ENTONCES esa misma noche llega un mail a la dueña del proceso que dice qué falló. La app sigue mostrando los últimos valores con su fecha.
- **C112 (P0).** DADO una corrida en la que algún fondo no recibió valor (código que no existe, fondo sin valor publicado o moneda que no coincide), CUANDO termina, ENTONCES llega un mail con cada fondo y su motivo en palabras ("El código 1234 no existe en la CAFCI"). Los demás fondos se guardan igual. Una corrida sin problemas no manda mail.
- **C113 (P1).** DADO que la última planilla del servicio de cuotapartes tiene más de 4 días, CUANDO pasa la corrida, ENTONCES el mail lo avisa aunque todos los fondos hayan recibido valor, porque puede ser que la carga de la CAFCI dejó de correr.

Evolución de la tenencia:

- **C114 (P1).** DADO un FCI en una cuenta, con al menos dos días con valor desde su primera compra, CUANDO se mira esa cuenta en el detalle del instrumento en Inversiones, ENTONCES se puede ver un gráfico día por día con dos líneas, en la moneda del fondo: el valor de la tenencia (las cuotapartes que había ese día por el valor de cuotaparte de ese día) y lo invertido a costo ese día (C12). La distancia entre las dos es el rendimiento. Arranca el día de la primera compra o el 19/10/2026, lo que sea más tarde. El gráfico se abre desde un botón "Ver evolución" en el renglón de título de cada cuenta del detalle (C129), no en la fila sumada ni en cada compra, y el mismo botón lo cierra. El gráfico es el de esa cuenta. Solo lo tiene un FCI con código CAFCI: sin código, la cuenta ya dice "Falta el código CAFCI" (C39). _Aclarado el 2026-12-03, al verificar el cambio: manda el código. Modificado el 2026-12-09 por C137._
- **C115 (P1).** DADO una compra o una venta dentro del gráfico, CUANDO se mira, ENTONCES las dos líneas cambian ese día, así una compra no se lee como ganancia.
- **C116 (P1).** DADO días sin valor publicado, CUANDO se dibuja el gráfico, ENTONCES no se dibujan como cero: la línea va del último día con valor al siguiente.
- **C117 (P1).** DADO un FCI con menos de dos días con valor desde su primera compra, CUANDO se mira su posición, ENTONCES no hay gráfico y se lee "El gráfico aparece cuando haya dos días con valor".
- **C122 (P1).** DADO un FCI en una cuenta que se vendió por completo, CUANDO se mira su gráfico, ENTONCES la serie no incluye los días en que no había cuotapartes: el gráfico no dibuja una tenencia en cero. _Agregado el 2026-12-03, al verificar el cambio._

Rinde del fondo:

- **C118 (P1).** DADO un FCI con valores guardados, CUANDO se mira su gráfico, ENTONCES junto a él se ve el rinde del fondo en los últimos 30 días y desde que hay datos: cuánto cambió el valor de la cuotaparte, en porcentaje y con la fecha desde la que se mide ("+2,1% desde el 03/11"). No depende de las compras ni de las ventas. Lleva signo y color como C42, pero se llama "rinde del fondo" para no confundirlo con el rendimiento de la posición.
- **C119 (P1).** DADO el rinde de 30 días, que se mide hacia atrás desde la fecha del último valor y no desde hoy (así no cambia si la planilla se atrasa), CUANDO no hay valor de exactamente 30 días atrás, ENTONCES se mide desde el último valor anterior a esa fecha. Si no hay ninguno anterior, no se muestra el de 30 días y queda solo el de desde que hay datos. _Aclarado el 2026-12-03, al verificar el cambio: manda el código._

### Precio de acciones, CEDEARs y ONs (cambio del 2026-12-11)

Traer el precio al abrir:

- **C148 (P0).** DADO una acción, un CEDEAR o una ON cargados como instrumento, CUANDO alguien del grupo abre la app y el último pedido de precios fue hace más de 20 minutos, ENTONCES se le pide a PPI el último precio de cada uno, se guarda, y Inversiones y el Resumen muestran el valor actual (C34) y el rendimiento (C42) sin que nadie cargue nada. Solo se le piden a PPI las del mercado argentino: una acción de USA o una cripto no se le piden ni aparecen en su mail. _Modificado el 2026-12-11 por el cambio de USA y cripto._
- **C149 (P0).** DADO que el último pedido de precios fue hace 20 minutos o menos, CUANDO alguien abre la app, ENTONCES no se le pide nada ni a PPI ni a Alpaca y se muestran los precios guardados con su fecha. El tope vale para las dos fuentes juntas: si dos personas abren la app a la vez, cada fuente recibe un solo pedido. _Modificado el 2026-12-11 por el cambio de USA y cripto._
- **C150 (P1).** DADO que se abre la app y hace falta pedir precios, CUANDO se muestra la pantalla, ENTONCES no espera a PPI: se ve enseguida con los precios guardados y se actualiza sola cuando llegan los nuevos.
- **C151 (P0).** DADO un instrumento, CUANDO se pide su precio, ENTONCES se pide por su ticker exacto, y el precio se guarda solo si la especie que encontró PPI está en la moneda del instrumento. Si está en otra, si PPI no dice en qué moneda está, o si la especie no se encuentra, no se guarda nada y el instrumento sigue con su último precio o "Sin precio" (C37). Nunca se guarda un precio en una moneda que no es la del instrumento (regla 2).
- **C152 (P0).** DADO una ON, CUANDO llega su precio, ENTONCES se guarda cada 100 de valor nominal, así su valor sale como dice C36.
- **C153 (P0).** DADO un día sin operaciones (fin de semana, feriado, antes de que abra el mercado o una especie que no operó), CUANDO se pide el precio, ENTONCES se guarda con la fecha del último precio operado, no con la de hoy, así C38 lo marca como desactualizado cuando corresponde.
- **C154 (P0).** DADO que se pide el precio varias veces en el mismo día, CUANDO se guarda, ENTONCES queda una sola fila por instrumento y fecha, con el último precio. Los demás días no se tocan.

Cuando algo falla:

- **C155 (P0).** DADO que PPI o Alpaca no responden, rechazan las claves o devuelven un error, CUANDO alguien abre la app, ENTONCES la app funciona igual y cada instrumento muestra su último precio con su fecha, o "Sin precio". Nunca muestra $ 0 ni un error que impida usarla. Cada fuente es independiente: si una falla, los precios de la otra se guardan igual. _Modificado el 2026-12-11 por el cambio de USA y cripto._
- **C156 (P1).** DADO un día en que el pedido falló, alguna fuente (PPI o Alpaca) no respondió o algún instrumento no recibió precio (especie que no existe, moneda que no coincide, ticker o par que Alpaca no tiene), CUANDO pasa, ENTONCES llega un mail a la dueña del proceso que dice qué falló y nombra la fuente y cada instrumento con su motivo en palabras ("PPI no encontró la especie YCA6O", "Alpaca no encontró el ticker CRMX"). Llega como mucho un mail de instrumentos sin precio, uno de fuente que no respondió y uno de falla por día, aunque la app se abra muchas veces. _Modificado el 2026-12-11 en la revisión de código: eran un solo mail por día entre los dos, y un aviso de la mañana tapaba una falla de la tarde. Modificado otra vez el 2026-12-11 por el cambio de USA y cripto: se suma el de fuente, con su propio tope._

Seguridad de la cuenta de PPI:

- **C157 (P0).** DADO las claves de API de PPI, CUANDO la app pide precios, ENTONCES nunca llegan al navegador, a la app publicada ni al repo. Viven solo del lado del servidor, en la copia del grupo (regla 7). La contraseña de la cuenta de PPI no se usa ni se guarda en ningún lado.
- **C158 (P0).** DADO alguien que no entró con un usuario del grupo, CUANDO intenta disparar un pedido de precios, ENTONCES se rechaza y no se le pide nada a PPI.
- **C159 (P0).** DADO el pedido de precios, CUANDO habla con PPI, ENTONCES solo consulta precios y busca instrumentos. Nunca crea ni cancela órdenes, transfiere, toca cuentas bancarias ni consulta saldos.

### Precio de USA y cripto (cambio del 2026-12-11)

Traer el precio de USA al abrir:

- **C167 (P0).** DADO una acción o un ETF de USA, CUANDO alguien del grupo abre la app y el último pedido de precios fue hace más de 20 minutos, ENTONCES se le pide a Alpaca el precio de todo el mercado de USA de cada uno, con 15 minutos de demora, se guarda en dólares, y Inversiones y el Resumen muestran el valor actual (C34) y el rendimiento (C42) sin que nadie cargue nada. Rigen igual C150 (la pantalla no espera) y C154 (una fila por instrumento y fecha).
- **C168 (P0).** DADO el mercado de USA cerrado (fuera de horario, fin de semana o feriado de USA), CUANDO se pide el precio, ENTONCES se guarda el cierre de la última rueda, con la fecha de ese día en USA y nunca con la de hoy, así C38 lo marca como desactualizado cuando corresponde. Lo que se opera antes de la apertura o después del cierre no cuenta como precio.
- **C169 (P0).** DADO un ticker que Alpaca no encuentra o para el que no hay precio, CUANDO se pide, ENTONCES no se guarda nada y el instrumento sigue con su último precio o "Sin precio" (C37).

Traer el precio de la cripto al abrir:

- **C172 (P0).** DADO una cripto cargada como instrumento, CUANDO alguien del grupo abre la app y el último pedido de precios fue hace más de 20 minutos, ENTONCES se le pide a Alpaca, en el mismo pedido, el último precio de esa moneda contra el dólar (`BTC` se pide como BTC/USD), se guarda en dólares, y Inversiones y el Resumen muestran el valor actual (C34) y el rendimiento (C42). Rigen igual C150 y C154.
- **C173 (P0).** DADO que la cripto opera todos los días a toda hora, CUANDO llega su precio, ENTONCES se guarda el de la última operación, con la fecha del día argentino en que se operó.
- **C174 (P0).** DADO una cripto que Alpaca no tiene contra el dólar, CUANDO se pide, ENTONCES no se guarda nada, el instrumento sigue con su último precio o "Sin precio" (C37), y el mail la nombra ("Alpaca no tiene el par XYZ/USD").

Seguridad de la cuenta de Alpaca:

- **C170 (P0).** DADO las claves de Alpaca, CUANDO la app pide precios, ENTONCES son las de una cuenta de práctica, sin plata real, y viven solo del lado del servidor, en la copia del grupo (regla 7). Nunca llegan al navegador, a la app publicada ni al repo. El pedido solo consulta precios, y la ruta del pedido rechaza a quien no entró con un usuario del grupo, como dice C158.

### Menú (cambio del 2026-12-09)

- **C123 (P0).** DADO el menú, CUANDO se lo abre, ENTONCES muestra en este orden: Resumen, Gastos, Ingresos, Operaciones, Inversiones, Tablas Mant., y después Pesaje (si la copia lo activó, C44) y Salir. Cuentas, Instrumentos, Categorías y Personas ya no están sueltas.
- **C124 (P0).** DADO el menú, CUANDO se toca "Tablas Mant.", ENTONCES se despliegan Cuentas, Instrumentos, Categorías y Personas, en ese orden, y al tocarlo de nuevo se pliegan. Tocar una de ellas lleva a su pantalla, igual que antes.
- **C125 (P1).** DADO una pantalla de Cuentas, Instrumentos, Categorías o Personas abierta (la lista, un detalle o un alta), CUANDO se abre el menú, ENTONCES "Tablas Mant." aparece desplegado y la entrada de esa pantalla marcada como la actual.
- **C126 (P1).** DADO el celular o la notebook (C33), CUANDO se usa el desplegable, ENTONCES funciona igual en los dos, se puede abrir y recorrer con el teclado, y avisa si está abierto o cerrado a quien usa lector de pantalla.

### Inversiones (cambio del 2026-12-09)

- **C127 (P0).** DADO operaciones cargadas, CUANDO se abre Inversiones, ENTONCES hay una fila por cada instrumento que hoy tiene cantidad en alguna cuenta, con la cantidad, el costo (C12), el valor actual (C34) y el rendimiento (C42) sumados entre todas las cuentas, en la moneda del instrumento. Ejemplo: el mismo FCI con 1.000 cuotapartes en una cuenta y 500 en otra se ve una sola vez, con 1.500.
- **C128 (P0).** DADO la lista de Inversiones, CUANDO se mira, ENTONCES las filas están agrupadas por tipo de instrumento (acción, CEDEAR, cripto, ETF, FCI, ON), cada grupo con su título, y dentro de cada grupo ordenadas por ticker. Un tipo sin nada invertido no aparece.
- **C139 (P0).** DADO la fila de un instrumento, CUANDO se mira, ENTONCES tiene ticker y nombre en dos renglones, la cantidad, el precio promedio (lo invertido dividido la cantidad), lo invertido (C12, con las comisiones), el precio actual con su fecha ("al 08/12", C34 y C38), el valor actual y el rendimiento en monto y en porcentaje (C42). Ejemplo: 10 CRM a $ 100 y 5 a $ 80, con precio actual $ 90, dan 15, $ 93,33, $ 1.400,00, $ 90,00, $ 1.350,00 y −$ 50,00 (−3,6%).
- **C140 (P1).** DADO un grupo de tipo, CUANDO se mira su encabezado, ENTONCES nombra las columnas según el tipo: en los FCI "Cuotapartes", "VCP promedio" y "VCP actual", con el valor de una cuotaparte (C35, el publicado dividido 1.000); en las ON "Precio c/100 VN" (C36); en los demás "Cantidad", "P. promedio" y "Precio actual". Las columnas son las mismas en todos los grupos.
- **C129 (P0).** DADO un instrumento, CUANDO se abre su fila, ENTONCES se ve cada cuenta que lo tiene en un renglón de título (nombre de la cuenta y de su dueño, cantidad, invertido, valor y rendimiento de esa cuenta), con un enlace a sus operaciones de ese instrumento (C15). Al tocar la fila de nuevo se cierra.
- **C141 (P0).** DADO una cuenta en el detalle de un instrumento, CUANDO se mira, ENTONCES debajo de su título está cada compra, de la más vieja a la más nueva, con su fecha, la cantidad, el precio de compra, lo invertido (cantidad por precio más la comisión), el valor actual (cantidad por el precio actual) y el rendimiento en monto y en porcentaje. No repite el ticker. Ejemplo, con precio actual $ 90: "10/05/26, 10 a $ 100,00, $ 1.000,00, $ 900,00, −$ 100,00 (−10,0%)" y "12/06/26, 5 a $ 80,00, $ 400,00, $ 450,00, +$ 50,00 (+12,5%)". Sin precio actual, cada compra dice "Sin precio" y no muestra rendimiento (C37).
- **C142 (P0).** DADO una cuenta con ventas de ese instrumento, CUANDO se mira su detalle, ENTONCES las ventas aparecen entre las compras, en orden de fecha, marcadas como venta, con su fecha, la cantidad y el precio de venta, sin valor actual ni rendimiento. Debajo se lee "Las compras no suman la tenencia porque hubo ventas. La fila de arriba usa el precio promedio." Las compras siguen mostrándose completas, como fueron. Sin ventas, la suma de las compras da lo que dice el título de la cuenta.
- **C143 (P1).** DADO una cuenta que vendió todo un instrumento y lo volvió a comprar, CUANDO se mira su detalle, ENTONCES solo aparecen las operaciones desde la última vez que la cuenta quedó en cero. Las anteriores siguen en Operaciones.
- **C144 (P1).** DADO el celular, CUANDO se abre Inversiones, ENTONCES cada instrumento es una tarjeta con ticker y nombre, lo invertido, el valor actual y el rendimiento a la vista, y al abrirla se ven la cantidad, el precio promedio, el precio actual con su fecha y el detalle por cuenta. Cada compra va en dos renglones ("10/05/26 · 10 a $ 100,00" y "Invertido $ 1.000,00 → $ 900,00   −$ 100,00 (−10,0%)"). En la notebook (C33) es la tabla completa. El tipo no se repite en cada tarjeta: es el título de su grupo (C128). _Decidido el 2026-12-10, al verificar: manda el código._
- **C130 (P0).** DADO Inversiones, CUANDO se elige una persona, ENTONCES se ven solo los instrumentos de las cuentas de esa persona, con las cantidades y montos de esas cuentas solamente. Lo mismo al elegir una cuenta. Con los dos filtros, vale la cuenta, y la lista de cuentas ofrece solo las de esa persona. Si la dirección trae una cuenta que no es de la persona elegida, la cuenta se suelta, como al cambiar de persona, y Operaciones filtra igual. _Decidido el 2026-12-10, en la revisión de código._
- **C131 (P0).** DADO Inversiones, CUANDO se mira arriba de la lista, ENTONCES están el costo, el valor actual y el rendimiento totales, un renglón en pesos y otro en dólares, de lo que muestran los filtros. Nunca un total que sume pesos con dólares (C24). Una moneda sin nada invertido no muestra renglón. En el celular cada moneda es un bloque, con la moneda arriba y debajo sus tres montos con su etiqueta, así no hay desplazamiento de costado. _Decidido el 2026-12-10, al verificar: manda el código._
- **C132 (P0).** DADO un total o una fila sumada donde algún instrumento o alguna cuenta no tiene precio, CUANDO se muestra, ENTONCES el valor se marca como parcial y dice cuántos instrumentos no tienen precio, como C41, y no muestra rendimiento (C42). El costo se ve igual.
- **C133 (P0).** DADO un filtro que no deja nada (una persona o una cuenta sin inversiones), CUANDO se aplica, ENTONCES se lee "Sin inversiones" con el nombre de la persona o la cuenta, y se puede quitar el filtro. Sin ninguna operación cargada, se lee "Todavía no hay inversiones" con el enlace a "Nueva operación".
- **C134 (P1).** DADO un filtro elegido, CUANDO se comparte o se recarga la dirección, ENTONCES Inversiones se abre con el mismo filtro.

#### La posición sale de la cuenta

- **C135 (P0).** Modifica C12, que ya está reescrito con el cambio. DADO operaciones cargadas, CUANDO se mira Inversiones, ENTONCES cada instrumento muestra la cantidad (compras menos ventas) y el costo de compra en la moneda de las operaciones, por cuenta en el detalle (C129) y sumado en la fila (C127). El costo de cada cuenta se calcula con precio promedio como dice C12, que no cambia; la fila suma los costos de cada cuenta.
- **C136 (P0).** Modifica C34, C37 y C39, que ya están reescritos con el cambio. Donde dicen "la posición de la cuenta", pasan a decir "Inversiones": el valor con su fecha, "Sin precio" y "Falta el código CAFCI" se ven en la fila de cada cuenta del detalle. En la fila sumada, la fecha del valor es la del instrumento, que es la misma para todas las cuentas.
- **C137 (P0).** Modifica C114, que ya está reescrito con el cambio. El botón "Ver evolución" de un FCI está en el renglón de título de cada cuenta del detalle (C129), no en la fila sumada ni en cada compra. El gráfico es el de esa cuenta, igual que hoy (C114 a C119, C122).
- **C138 (P0).** DADO el detalle de una cuenta, CUANDO se lo abre, ENTONCES ya no muestra la posición. En su lugar hay un enlace "Ver sus inversiones", que abre Inversiones filtrada por esa cuenta, y el botón "Nueva operación" con la cuenta ya elegida, como hoy.

### Gastos e ingresos

- **C16 (P0).** DADO un usuario, CUANDO carga un gasto con fecha, monto, moneda y categoría, ENTONCES se guarda como comunitario sin pedir persona. Asignarle una persona es opcional.
- **C17 (P0).** DADO un usuario, CUANDO carga un ingreso, ENTONCES exige persona, fecha, monto, moneda y categoría. La cuenta donde se cobró es opcional.
- **C18 (P0).** DADO una copia nueva, CUANDO se carga el primer gasto o ingreso, ENTONCES ya existen las categorías de gastos (agua, luz, gas, expensas del barrio, colegio, súper, nafta, otros) y de ingresos (sueldo, otros).
- **C19 (P0).** DADO un gasto o ingreso cargado, CUANDO se edita o se borra, ENTONCES el resumen del mes refleja el cambio.
- **C20 (P1).** DADO un usuario, CUANDO agrega o renombra una categoría de gastos o ingresos, ENTONCES queda disponible para las cargas siguientes y las cargas anteriores muestran el nombre nuevo.

### Gráfico de gastos (cambio del 2026-11-24)

- **C90 (P0).** DADO un mes con gastos, CUANDO se abre Gastos, ENTONCES arriba de la grilla se ve una barra por cada categoría con gastos en ese mes y en la moneda elegida, ordenadas de mayor a menor. Cada barra muestra el nombre de la categoría, el total con su moneda y sus centavos, como en el resto de la app (`$ 320.000,00` o `US$ 150,00`) y el porcentaje sobre el total del mes en esa moneda. Los montos llevan centavos como en el resto de la app. Decidido el 2026-11-24, al verificar.
- **C91 (P0).** DADO un mes con gastos en pesos y en dólares, CUANDO se mira el gráfico, ENTONCES muestra una sola moneda, y un selector Pesos / Dólares permite cambiarla. Ninguna barra, monto ni porcentaje mezcla las dos monedas.
- **C92 (P1).** DADO un mes, CUANDO se abre Gastos, ENTONCES el gráfico arranca en Pesos si hay gastos en pesos, y si no en Dólares. Si el mes tiene gastos en una sola moneda, el selector no aparece y se ve cuál es la moneda del gráfico.
- **C93 (P0).** DADO un mes sin gastos, CUANDO se abre Gastos, ENTONCES no hay gráfico ni selector, y se ve el mensaje de siempre ("No hay gastos en noviembre de 2026.").
- **C94 (P0).** DADO el gráfico de un mes, CUANDO se elige otro mes con el selector de mes, ENTONCES el gráfico muestra los gastos de ese mes.
- **C95 (P0).** DADO un gasto del mes, CUANDO se carga, se edita (monto, moneda, categoría o fecha) o se borra, ENTONCES al volver a Gastos el gráfico lo refleja sin ningún paso extra.
- **C96 (P1).** DADO una categoría renombrada, CUANDO se mira el gráfico, ENTONCES la barra lleva el nombre nuevo (como en C20).
- **C97 (P1).** DADO una categoría que pesa menos del 1% del mes, CUANDO se mira su barra, ENTONCES el porcentaje dice "menos de 1%" en lugar de "0%", y la barra se ve aunque sea finita. Del otro lado, una categoría de más del 99% que no es la única del mes dice "más de 99%", nunca "100%". Decidido el 2026-11-26, en la revisión de código.

Filtrar la grilla desde el gráfico:

- **C98 (P1).** DADO el gráfico de un mes, CUANDO se toca la barra de una categoría, ENTONCES la grilla muestra solo los gastos de esa categoría en la moneda del gráfico, y la barra queda marcada como elegida. La suma de esas tarjetas es el total de la barra.
- **C99 (P1).** DADO la grilla filtrada, CUANDO se mira arriba de la grilla, ENTONCES se lee qué filtro está puesto ("Súper, en pesos") y hay una forma de quitarlo. Tocar otra vez la misma barra también lo quita. Sin filtro, la grilla muestra todos los gastos del mes, como hoy.
- **C100 (P1).** DADO la grilla filtrada, CUANDO se cambia de mes o de moneda, ENTONCES el filtro se quita y la grilla vuelve a mostrar todos los gastos del mes.
- **C101 (P1).** DADO la grilla filtrada, CUANDO se entra a un gasto y se vuelve a la lista, ENTONCES se vuelve al mismo mes, sin el filtro. Con el botón de atrás del navegador o del celular, el filtro se conserva. Decidido el 2026-11-24, al verificar.
- **C104 (P1).** DADO Gastos de un mes, CUANDO se toca "Nuevo gasto" y se vuelve con "Volver a Gastos" sin guardar, ENTONCES se vuelve al mismo mes. Desde la barra flotante no hay mes elegido, y se vuelve al mes actual. Se sumó al verificar (2026-11-26), a pedido de Noelia.

### Resumen

- **C21 (P0).** DADO ingresos y gastos de un mes, CUANDO se abre el resumen, ENTONCES el bloque del mes muestra para el grupo ingresos, gastos y lo que queda para invertir (ingresos menos gastos), por separado en pesos y en dólares.
- **C22 (P0).** DADO el resumen, CUANDO se elige otro mes, ENTONCES el bloque del mes muestra los números de ese mes. Por defecto se muestra el mes en curso.
- **C193 (P0).** DADO operaciones cargadas, CUANDO se abre el resumen, ENTONCES el bloque Inversiones muestra lo que hay en cartera de todo el grupo, sin decir de quién es: una tarjeta de pesos y después una de dólares, y en cada una los instrumentos de esa moneda con posición, cada uno una sola vez con lo de todas las cuentas sumado. Ya no hay tarjetas por persona ni tarjeta "Todo el grupo". Reemplaza a C40 desde el 2026-12-18.
  - Cada instrumento muestra su ticker, su nombre, su valor actual y su rendimiento en monto y porcentaje (C42).
  - Los números son los mismos que muestra Inversiones sin filtro, fila por fila.
  - Una moneda sin instrumentos en cartera no muestra tarjeta.
- **C194 (P0).** DADO una tarjeta de moneda, CUANDO se muestra, ENTONCES los instrumentos van de mayor a menor valor actual. Los que no tienen precio van al final, por ticker. Con el mismo valor, también por ticker.
- **C195 (P0).** DADO una tarjeta de moneda, CUANDO se muestra, ENTONCES cierra con el total de esa moneda: el valor actual y el rendimiento, los mismos que los totales de Inversiones sin filtro. Si algún instrumento de esa moneda no tiene precio, el total se marca como parcial y dice cuántos (C41), y no muestra rendimiento (C42).
- **C196 (P0).** DADO un instrumento sin ningún valor conocido, CUANDO se muestra en el resumen, ENTONCES dice "Sin precio", nunca $ 0, y no muestra rendimiento (C37, regla 5).
- **C197 (P1).** DADO un instrumento cuyo valor tiene más de 7 días, CUANDO se muestra en el resumen, ENTONCES junto al valor dice la fecha y que está desactualizado (C38). Con un valor reciente no se muestra fecha, para que el renglón quede corto.
- **C198 (P1).** DADO el bloque Inversiones del resumen, CUANDO se toca "Ver de quién es cada uno", ENTONCES se abre Inversiones sin filtro de persona ni de cuenta.
- **C199 (P1).** DADO un grupo sin inversiones, CUANDO se abre el resumen, ENTONCES el bloque dice que todavía no hay inversiones y ofrece cargar una operación, sin tarjetas en $ 0.
  - Tampoco muestra "Ver de quién es cada uno": no hay nada de quién ver. Decidido el 2026-12-18, al verificar.
- **C200 (P1).** DADO un celular, CUANDO se mira el bloque, ENTONCES cada instrumento ocupa un renglón, con el ticker y el nombre a la izquierda y el valor y el rendimiento a la derecha, sin desplazamiento de costado. En la notebook el bloque sigue al lado del bloque del mes (C33).
- **C41 (P0).** DADO un total con algún instrumento sin precio, CUANDO se muestra, ENTONCES el valor actual se marca como parcial y dice cuántos instrumentos no tienen precio. Nunca se muestra como si fuera completo.
  - Un instrumento que está en dos cuentas cuenta una vez. Si ninguno tiene precio, el total dice "Sin precio" y debajo cuántos faltan. Decidido el 2026-11-03, al verificar.
- **C24 (P0).** DADO cualquier pantalla con montos, CUANDO se muestran, ENTONCES llevan su moneda visible (`$ 25.291,50` o `US$ 25.291,50`) y ningún total suma pesos con dólares.
- **C25 (P1).** DADO el bloque del mes, CUANDO se elige una persona, ENTONCES se ven sus ingresos y los gastos asignados a ella, además de los comunitarios del grupo.
  - Los gastos de la persona y los comunitarios se muestran por separado, como "Gastos propios" y "Gastos comunitarios", en cada moneda.
  - Lo que queda para invertir son sus ingresos, menos sus gastos propios, menos todos los gastos comunitarios del grupo. La app no divide los gastos comunitarios entre personas (dividir gastos queda fuera del producto), así que cada persona los ve enteros.
  - Ejemplo: Ana cobra $ 1.000 y gasta $ 100, y el grupo tiene $ 300 de gastos comunitarios. A Ana le quedan $ 600.
- **C26 (P1).** DADO el resumen, CUANDO se miran los últimos movimientos, ENTONCES se ven los últimos gastos e ingresos cargados.
  - Van en el orden en que se cargaron, del último al primero, aunque sean de otro mes. Así se puede revisar lo que cargó la otra persona. Decidido el 2026-10-29, en la revisión de código.

### Trazabilidad y datos

- **C27 (P0).** DADO cualquier alta, CUANDO se guarda, ENTONCES queda registrado quién la cargó y cuándo, y se puede ver en el detalle.
- **C28 (P0).** DADO el repositorio público, CUANDO se levanta una copia nueva, ENTONCES solo trae datos ficticios de ejemplo y ningún nombre de persona, banco o broker real.

### Celular y notebook

- **C32 (P1).** DADO un celular, CUANDO se abre LemonHouse en el navegador, ENTONCES se puede instalar en la pantalla de inicio, se abre en su propia ventana con su ícono, sin la barra del navegador, y se entra con Google sin salir de la app.
  - La barra del sistema, con la hora y la batería, sigue visible, como en cualquier app.
  - En la v1 vale para celulares Android, que es lo que usa el primer grupo (Samsung). El iPhone queda fuera (sección 5). En la Mac, LemonHouse se usa desde Safari como página, con la vista de notebook (C33).
- **C33 (P1).** DADO una notebook, CUANDO se abre LemonHouse, ENTONCES las pantallas aprovechan el ancho (el resumen muestra sus dos bloques lado a lado y las listas se acomodan en grilla) y está todo lo que hay en el celular.

### Pesaje (cambio del 2026-11-03, módulo opcional)

Pesaje no es parte del propósito financiero. Es un registro semanal del peso de personas y mascotas que cada copia prende si lo quiere, y no toca nada de lo financiero. Cómo se prende está en `docs/changes/2026-11-03-pesaje/decision-interruptor.md`.

#### Activación

- **C43 (P0).** DADO una copia que no activó Pesaje, CUANDO se usa la app, ENTONCES Pesaje no aparece en el menú, su pantalla no se puede abrir ni escribiendo la dirección, y el resto de la app funciona igual que antes.
- **C44 (P0).** DADO una copia que activó Pesaje, CUANDO se abre el menú, ENTONCES Pesaje aparece al final, separado de las entradas financieras.

#### Quiénes se pesan

- **C45 (P0).** DADO Pesaje activo, CUANDO se agrega a alguien a la lista con su nombre, ENTONCES aparece en la carga de pesajes. No es una persona del grupo, así que no aparece en cuentas, gastos, ingresos ni resumen, y no puede entrar a la app.
- **C46 (P0).** DADO alguien en la lista, CUANDO se intenta agregar otro con el mismo nombre, ENTONCES no se guarda y se avisa que ya existe.
- **C47 (P1).** DADO alguien con pesajes, CUANDO se le cambia el nombre, ENTONCES sus pesajes anteriores muestran el nombre nuevo.
- **C48 (P1).** DADO alguien en la lista, CUANDO se lo desactiva, ENTONCES deja de aparecer en la carga, pero sus pesajes se siguen viendo en la tabla, el filtro y el gráfico. Se puede volver a activar.
- **C49 (P0).** DADO alguien con pesajes, CUANDO se intenta borrarlo de la lista, ENTONCES no se borra, se avisa que tiene pesajes cargados y se sugiere desactivarlo.
- **C61 (P1).** DADO alguien en la lista, CUANDO se le elige un objetivo, ENTONCES puede ser "Bajar", "Subir" o "Sin objetivo". Quien se agrega a la lista arranca con "Sin objetivo", y el objetivo se puede cambiar en cualquier momento desde la lista.

#### Carga

- **C50 (P0).** DADO la lista con sus integrantes activos, CUANDO se carga un pesaje, ENTONCES se elige la fecha (por defecto hoy) y aparece un renglón por cada integrante activo, con su peso y sus observaciones. Los renglones sin peso no se guardan. Se guarda si hay al menos un peso. Un renglón con observaciones y sin peso no se guarda y pide el peso, para que la observación no se pierda sin aviso. Si la lista no tiene a nadie activo, se avisa y se ofrece agregar a alguien.
- **C51 (P0).** DADO un peso, CUANDO se carga, ENTONCES se expresa en kilogramos con hasta dos decimales (57,30 kg o 4,35 kg). Si es cero, negativo o mayor que 300 kg, no se guarda y se dice en qué renglón está el error.
- **C52 (P0).** DADO alguien que ya tiene un peso en una fecha, CUANDO se carga otro peso suyo en la misma fecha, ENTONCES no se guarda, se avisa que ya tiene un pesaje ese día y se ofrece editar el existente.
- **C53 (P0).** DADO una carga, CUANDO se elige una fecha futura, ENTONCES no se guarda y se avisa.
- **C54 (P0).** DADO un peso cargado, CUANDO se edita la fecha, el peso o las observaciones, o se lo borra, ENTONCES la tabla, la variación y el gráfico reflejan el cambio sin ningún paso extra. Quién se pesó no se edita: si el peso quedó en el renglón equivocado, se borra y se carga de nuevo.

#### Tabla, variación y gráfico

- **C55 (P0).** DADO pesajes cargados, CUANDO se abre Pesaje, ENTONCES se ve una tabla con fecha, quién, peso (57,30 kg) y observaciones, con lo más reciente primero.
- **C56 (P1).** DADO un peso con un pesaje anterior de la misma persona o mascota, CUANDO se muestra, ENTONCES se ve la variación contra ese pesaje anterior, con signo (+0,30 kg, -0,15 kg, con el guion común, igual que en el rendimiento financiero). Si es el primero, dice "Primer pesaje".
- **C62 (P1).** DADO una variación, CUANDO se muestra, ENTONCES su color sale del objetivo actual de quien se pesó. Con "Bajar", bajar es verde y subir es rojo. Con "Subir", al revés. Con "Sin objetivo", o si el peso no cambió, va en neutro. El color va siempre junto al signo y a una flecha, para que se entienda sin distinguir colores. Si cambia el objetivo, todas sus variaciones, también las viejas, se muestran según el objetivo nuevo.
- **C57 (P1).** DADO la tabla, CUANDO se filtra por quién se pesó, ENTONCES se ven solo sus pesajes, y la variación sigue siendo contra su pesaje anterior.
- **C58 (P1).** DADO alguien con pesajes, CUANDO se mira su gráfico de evolución, ENTONCES se ve su peso a lo largo del tiempo, con la escala ajustada a su peso, para que la variación de una mascota de 4 kg se note tanto como la de una persona de 60 kg. Las semanas sin pesaje no se dibujan como cero. El gráfico muestra el objetivo como una etiqueta ("Objetivo: bajar"), sin colorear la línea.

#### Trazabilidad y datos

- **C59 (P0).** DADO un peso cargado, CUANDO se guarda, ENTONCES queda registrado quién lo cargó y cuándo, igual que en C27.
- **C60 (P0).** DADO el repositorio público, CUANDO se levanta una copia nueva, ENTONCES los ejemplos de Pesaje usan nombres ficticios y ningún nombre real de una persona o mascota, igual que en C28.

### Futuro (P2, no se construye)

- **C30 (P2).** El diseño permite sumar rentas, dividendos y amortizaciones como tipos de operación.
- **C31 (P2).** El diseño permite pasar a cuentas compartidas como describe `docs/modelo-de-datos.md`.
- **C102 (P2).** DADO lo invertido, CUANDO se mira su reparto, ENTONCES se ve cuánto hay por tipo de instrumento, por moneda. Se define en otro cambio; este no debe impedirlo.
- **C103 (P2).** DADO el gráfico de Gastos, CUANDO se elige una persona, ENTONCES muestra sus gastos propios y los comunitarios, con la misma cuenta que C25. Este cambio no debe impedirlo.
- **C160 (P2).** DADO las acciones, los CEDEARs y las ONs, CUANDO se decida guardar su precio todos los días aunque nadie abra la app, ENTONCES se suma una corrida al cierre y con eso el gráfico y el rinde. Este cambio no debe impedirlo.
- **C171 (P2).** DADO las acciones y los ETF de USA y la cripto, CUANDO se decida sumar su gráfico y su rinde, ENTONCES se rellenan los cierres diarios desde la primera compra con los históricos de Alpaca. Este cambio no debe impedirlo.
- **C120 (P2).** DADO lo invertido por persona o del grupo, CUANDO estén los históricos de las demás fuentes, ENTONCES se ve su evolución en el Resumen. Este cambio no debe impedirlo.

## 7. Posibles errores y mitigaciones

| Caso | Mitigación |
|---|---|
| Moneda distinta de pesos o dólares | No se acepta. Solo hay dos opciones |
| Operación en una moneda distinta a la del instrumento | No puede pasar. La moneda de la operación sale del instrumento y se ve apenas se lo elige, así un error de especie (AAPL contra AAPLD) se nota antes de guardar |
| Cambiar el tipo de un instrumento con operaciones | No se guarda, igual que la moneda, porque cambiaría el costo de todas sus operaciones (una ON cotiza cada 100). Para corregirlo se borran las operaciones o se crea otro instrumento. Decidido el 2026-10-29, en la revisión de código |
| Monto, cantidad o precio en cero o negativo | No se guarda y se marca el campo |
| Se elige el tipo equivocado al crear un activo en la operación | Se corrige en Instrumentos. Si ya tiene operaciones, el tipo no se cambia: se borran las operaciones o se crea otro activo |
| Falla la operación después de escribir un activo nuevo | No se guarda nada (C83), no se pierde lo escrito y al reintentar no aparece un activo duplicado |
| Otra persona borra el activo elegido mientras se carga la operación | No se guarda. El error se ve en el campo del activo, y el formulario no pasa a pedir uno nuevo. Decidido el 2026-11-13, en la revisión de código |
| Con un activo ya cargado, la base rechaza la operación por la moneda | El error se ve arriba del botón, porque la moneda no tiene campo en ese caso. Decidido el 2026-11-13, en la revisión de código |
| Se abre la dirección vieja `/instrumentos/nuevo` | Dice "No se encontró" (C88). Se dejó así a propósito el 2026-11-13 |
| Fecha futura en una operación, gasto o ingreso | Se avisa y se pide confirmar |
| Venta mayor que la posición | No se guarda (C14) |
| Editar una compra vieja deja una venta posterior sin respaldo | No se guarda la edición y se dice qué venta quedaría sin respaldo |
| Borrar algo en uso | No se borra y se dice qué lo usa (C7) |
| Mes sin movimientos | El bloque muestra cero en cada moneda con el texto "Sin movimientos este mes", no queda vacío |
| Persona sin operaciones | Aparece en el bloque de inversiones con "Sin inversiones", no desaparece |
| Alguien entra con una cuenta de Google distinta a la invitada (por ejemplo la del trabajo) | No entra (C3), y el mensaje dice qué email intentó usar para que elija la otra cuenta |
| Google no responde o la persona cancela el login | Vuelve al login con "No se pudo entrar con Google. Probá de nuevo." |
| Error al guardar (sin conexión, sesión vencida) | Se muestra el error, no se pierde lo escrito y no se da por guardado |
| Dos personas editan lo mismo a la vez | Gana la última edición y queda registrado quién la hizo |
| En un iPhone, el login con Google deja la sesión en Safari y no en la app instalada | Queda fuera de la v1, porque el primer grupo no usa iPhone (sección 5). Si hiciera falta, el login se abriría en una ventana que iOS mantiene dentro de la app |
| La lista de operaciones pasa de 1.000 | La base devuelve hasta 1.000 filas por pedido, y la lista lee todas las operaciones para filtrarlas. Al ritmo de carga de un grupo chico faltan años para llegar. Cuando se acerque, se suma un cambio para leerlas por partes. Las posiciones y el resumen no tienen este límite, porque los calcula la base |
| Un instrumento nunca tuvo valor | "Sin precio" (C37). No suma al total, y el total se marca como parcial (C41) |
| El último valor es viejo (por ejemplo, un fondo que dejó de publicar) | Se muestra con su fecha y marcado como desactualizado (C38) |
| La fuente corrige el valor de un día ya publicado | Se muestra el valor corregido, sin ningún paso de la usuaria |
| Se corrige el código CAFCI, el ticker o la moneda de un instrumento | Sus precios se borran, porque se pidieron con la clave vieja y son de otro instrumento. El proceso trae los nuevos en su próxima corrida. La spec del cambio nombraba solo el código CAFCI; el ticker y la moneda se sumaron al implementar. Decidido el 2026-11-03, al verificar |
| El instrumento cambia mientras el proceso trae precios | El precio pedido con la clave o la moneda vieja se saltea y los demás se guardan. Decidido el 2026-11-03, en la revisión de código |
| Un precio llega con fecha posterior a hoy (por ejemplo, el año mal escrito) | Se rechaza la corrida entera, así el error se nota y no tapa los precios correctos. Decidido el 2026-11-03, en la revisión de código |
| Confundir el valor cada mil cuotapartes con el de una cuotaparte | Criterio C35 con su ejemplo. Un error así multiplica el valor por mil y se vería enseguida |
| Posición vendida por completo | No aparece, aunque su instrumento tenga precio |
| Gráfico de gastos: mes con gastos solo en dólares | Arranca en Dólares y no aparece el selector (C92). No se muestra un gráfico vacío de pesos |
| Gráfico de gastos: una sola categoría en el mes | Una barra al 100%. Es el único caso que dice "100%" (C97) |
| Gráfico de gastos: porcentajes redondeados que no suman 100 | Se acepta. Cada porcentaje es el de su categoría, y el monto exacto está al lado |
| Gráfico de gastos: categoría de menos del 1% o de más del 99% | Dice "menos de 1%" o "más de 99%", y la barra chica se ve con al menos 4 px (C97) |
| Gráfico de gastos: nombres de categoría largos | Se cortan con puntos suspensivos sin tapar el monto. Si no entra el nombre, las cifras bajan a su propio renglón. En el celular no hay desplazamiento de costado |
| Gráfico de gastos: error al leer los gastos del mes | El mismo error de la grilla. No se dibuja un gráfico vacío ni con ceros |
| Gráfico de gastos: filtro puesto y se borra el último gasto de esa categoría | La categoría ya no tiene barra, así que no filtra y la grilla muestra todo el mes |
| Gráfico de gastos: quien no ve colores | El monto y el porcentaje de cada barra están escritos |
| Pesaje: se escribe el peso con punto en vez de coma (57.3) | Se toma igual que con coma. Nunca se guarda un peso distinto del que se quiso escribir |
| Pesaje: se escribe en gramos por error (4350 para un gato) | Supera los 300 kg y no se guarda (C51) |
| Pesaje: alguien no se pesó esa semana | Su renglón queda vacío y no se guarda nada para él (C50). En el gráfico no aparece como cero (C58) |
| Pesaje: se carga dos veces el mismo día | No se guarda el segundo y se ofrece editar el primero (C52) |
| Pesaje: se carga el peso en el renglón equivocado | Se borra ese peso y se carga en el renglón correcto (C54) |
| Pesaje: una mascota ya no está | Se la desactiva y su historial se conserva (C48) |
| Pesaje: cambia el objetivo de alguien (deja de crecer, llega a un peso sano) | Se cambia desde la lista (C61) y sus variaciones se recolorean con el objetivo nuevo (C62) |
| Pesaje: alguien sin objetivo sube o baja | La variación va en neutro. La app no decide por su cuenta qué es bueno (C62) |
| Pesaje: se apaga en una copia que tenía datos | Los datos no se borran. Si se vuelve a prender, reaparecen |
| Pesaje: alguien de la lista tiene un solo pesaje | El gráfico muestra ese único punto, sin línea |
| Precio FCI: El servicio de cuotapartes no responde | La corrida no guarda nada y avisa (C111). La noche siguiente vuelve a intentar sola, y la app muestra los últimos valores con su fecha |
| Precio FCI: La base rechaza la corrida (valor cero o negativo, fecha posterior a hoy) | No se guarda ningún valor de esa corrida y el mail dice el motivo (C111). Es la regla del cambio del 2026-11-03 |
| Precio FCI: La carga del histórico falla a mitad de camino | Avisa (C111). Se vuelve a correr y no duplica (C108) |
| Precio FCI: El flujo no corre unos días | Al volver, la corrida trae los días que faltan (C121). Hasta entonces la app muestra el último valor con su fecha |
| Precio FCI: Un código CAFCI que no existe | Cada noche vuelve a pedir su histórico y a avisar por mail, hasta que se corrige el código. Es costo de un pedido por noche |
| Precio FCI: Un FCI sin código CAFCI | No se pide ni se avisa por mail: la app ya muestra "Falta el código CAFCI" (C39) |
| Precio FCI: Código CAFCI de otra clase del mismo fondo, en la misma moneda | No se puede detectar, porque el valor existe y la moneda coincide. Se mitiga revisando antes de la primera corrida que IOL Dólar Ahorro Plus tenga el código de su Clase D, y con la primera señal de éxito |
| Precio FCI: Una clase en dólares que la planilla informa en otra moneda (hay clases con dos monedas distintas en la planilla) | C107: no se guarda y avisa. Nunca se adivina la moneda |
| Precio FCI: Más fondos de los que el servicio acepta en un pedido | Se piden por partes. Ningún fondo queda sin pedir en silencio |
| Precio FCI: La corrida falla y el mail no sale | El último valor queda con su fecha, y a los 7 días se marca como desactualizado (C38) |
| Inversiones: el mismo instrumento con precio en una cuenta y sin precio en otra | No puede pasar: el precio es del instrumento, no de la cuenta. Si el instrumento no tiene precio, todas sus cuentas dicen "Sin precio" |
| Inversiones: un instrumento en pesos y otro en dólares con el mismo nombre (AAPL y AAPLD) | Son dos instrumentos distintos (C80), dos filas, cada una en su moneda |
| Inversiones: una dirección con un filtro de una persona o cuenta borrada | Se ignora el filtro, se ve todo y se avisa que esa persona o cuenta ya no existe. Al elegir otro filtro, lo borrado sale de la dirección y el aviso se va. Pasa lo mismo en Operaciones, que comparte los filtros. _Decidido el 2026-12-10, al verificar: manda el código._ |
| Inversiones: una venta deja la cuenta en cero | Esa cuenta desaparece del detalle. Si era la única, el instrumento desaparece de la lista |
| Inversiones: montos con muchos dígitos en el celular | En el celular va la tarjeta (C144), no la tabla |
| Inversiones: alguien suma a mano las compras de una cuenta con ventas y no le da | La nota de C142 explica por qué. El número que vale es el de la fila |
| Inversiones: una compra con comisión | Lo invertido de esa compra la incluye, así las compras sin ventas suman lo mismo que la cuenta (C12) |
| Inversiones: dos compras el mismo día | Aparecen las dos, en el orden en que se cargaron |
| Inversiones: una compra cuyo precio es más alto que el actual y otra más bajo | Cada una muestra su propio rendimiento, en rojo o en verde, aunque la fila sumada diga otra cosa |
| Inversiones: alguien guardó la dirección de una cuenta para ver su posición | La cuenta se abre igual y el enlace "Ver sus inversiones" lleva a lo mismo |
| Precio de acciones: PPI caído, claves vencidas o anuladas, o PPI corta el acceso a la API | Los términos le permiten cortarlo cuando quiera. La app sigue con los últimos precios (C155) y llega un mail ese día (C156) |
| Precio de acciones: una ON que venció | PPI no la encuentra o devuelve un precio viejo. Queda con su último precio y su fecha, y C38 la marca desactualizada. El mail la nombra |
| Precio de acciones: el ticker cargado no es la especie que se tiene (`AAPL` en vez de `AAPLD`) | La especie está en otra moneda y el precio no se guarda (C151). El mail lo nombra |
| Precio de acciones: muchas aperturas seguidas | Un pedido cada 20 minutos como mucho (C149), así no se abusa de la API |
| Precio de acciones: se cambia el ticker o la moneda de un instrumento mientras se piden precios | Rige lo que ya existe: los precios de la clave vieja se borran y el pedido con la clave vieja se saltea |
| Precio de acciones: alguien consigue las claves de PPI | Con lo que documenta la API, podría operar y transferir, aunque la app nunca lo haga (C159). Se mitiga con las claves solo en el servidor (C157), con poca plata en la cuenta de PPI, y anulando las claves desde la cuenta si se sospecha una filtración |
| Precio de acciones: los términos de PPI prohíben retransmitir el dato a terceros | Los precios se ven solo dentro del grupo, con login (C158), y nunca se publican. Cada copia usa las claves de PPI de su propio grupo |
| Precio de acciones: precio de un día sin operaciones | Se guarda con la fecha del último precio operado (C153), nunca como si fuera de hoy |
| Precio de acciones: una copia de otro grupo sin cuenta en PPI | Sus acciones, CEDEARs y ONs quedan en "Sin precio" (regla 5). Nada de PPI queda fijo en el código: las claves son de cada copia (regla 6) |
| Precio de acciones: PPI devuelve un precio con fecha posterior a hoy | Se saltea solo ese instrumento y el mail lo nombra, porque la base rechazaría el pedido entero. Decidido el 2026-12-11, al verificar: manda el código |
| Precio de acciones: PPI devuelve un precio con más de 8 decimales | Se redondea a 8, porque la base no guarda más. Decidido el 2026-12-11, al verificar: manda el código |
| Precio de acciones: el mismo día hay instrumentos sin precio y además un pedido que falla | Cada aviso tiene su propio tope por día (C156), así que llegan los dos. Decidido el 2026-12-11 en la revisión de código, que cambió lo que se había anotado al verificar |
| Precio de acciones: un pedido falla | Ya ocupó los 20 minutos (C149): el siguiente intento es la primera apertura después de esos 20 minutos, y el mail lo dice así. Decidido el 2026-12-11 en la revisión de código |
| Precio de acciones: un precio positivo pero tan chico que redondeado a 8 decimales da cero | No se guarda y el instrumento queda con su problema, así no frena a los demás. Decidido el 2026-12-11 en la revisión de código |
| Precio de acciones: quien abrió la app queda registrado en el proceso | Las ejecuciones que salen bien no se guardan, porque llevan el token de sesión de quien abrió la app. Las que fallan sí, para ver qué pasó, y el token vence en una hora. Decidido el 2026-12-11 en la revisión de código |
| Precio de acciones: un grupo con muchos instrumentos (unos 40 o más) | Límite conocido: el pedido puede pasar los 60 segundos que espera la app, y la pantalla no se actualiza sola. Los precios se guardan igual y se ven al volver a entrar. Con 4 instrumentos tarda 2 segundos. Se revisa si un grupo llega a tantos. Anotado el 2026-12-11 en la revisión de código |
| Precio de USA y cripto: Una acción de USA cargada con mercado Argentina | PPI no la encuentra y el mail la nombra, como hoy. Se corrige el mercado en Instrumentos (C164) |
| Precio de USA y cripto: Una acción argentina cargada con mercado USA (`YPFD` en USA) | Alpaca no la encuentra, o encuentra el ADR `YPF` si el ticker coincide. El mail nombra la que no encuentra. Un ticker que coincide con otro papel de USA no se puede detectar: se mitiga porque la acción arranca en Argentina (C161) |
| Precio de USA y cripto: Alpaca caído, claves anuladas o cambia su plan gratis | La app sigue con los últimos precios (C155) y llega un mail ese día (C156). Alpaca ya cambió sus planes de datos otras veces |
| Precio de USA y cripto: Alguien consigue las claves de Alpaca | Solo puede operar con plata de mentira en la cuenta de práctica. Se anulan y se generan otras desde la cuenta |
| Precio de USA y cripto: Feriado de USA que no es feriado en Argentina, o al revés | El precio va con la fecha del día que operó en USA (C168), no con el calendario argentino |
| Precio de USA y cripto: Una copia de otro grupo sin claves de Alpaca | Sus acciones y ETF de USA quedan en "Sin precio" (regla 5), y lo argentino sigue con PPI. Nada de Alpaca queda fijo en el código: las claves son de cada copia (regla 6) |
| Precio de USA y cripto: Alpaca no permite redistribuir sus datos | Los precios se ven solo dentro del grupo, con login (C158), y nunca se publican |
| Precio de USA y cripto: Un ticker de USA con punto o barra (`BRK.B`) | Se pide como lo escribe Alpaca. Si no lo encuentra, el mail lo nombra y se corrige el ticker |
| Precio de USA y cripto: Una cripto cargada con el par en el ticker (`BTC/USD` o `BTCUSD`) | Alpaca no encuentra el par y el mail la nombra. Se corrige el ticker a `BTC` |
| Precio de USA y cripto: Una stablecoin (`USDT`, `USDC`) | Se pide igual que cualquier cripto. Su precio ronda US$ 1 y se muestra como tal, nunca como $ 0 |
| Precio de USA y cripto: Una cripto en pesos ya cargada en el real | El cambio no se sube hasta corregirla (C165), así ninguna queda en pesos sin que se note |
| Precio de USA y cripto: La migración rellena el mercado de lo ya cargado | El trigger de autoría marcó cada instrumento como "Modificado el 11/12/2026" sin autor. Decidido por Noelia el 2026-12-11: se deja así. Quién lo cargó no se perdió. La próxima migración que rellene una columna tiene que apagar el trigger `<tabla>_autoria` alrededor del update |
| Precio de USA y cripto: Se cambia el mercado mientras se piden precios | Rige lo que ya existe para el ticker y la moneda: el pedido con el mercado viejo se saltea y los precios viejos se borran |
| Precio de acciones: alguien golpea la ruta del pedido de precios desde afuera | Además del tope de 20 minutos de la base (C149), el servidor acepta como mucho 10 pedidos por minuto desde una misma dirección, y solo POST. Decidido el 2026-12-11, al verificar: manda el código |
| Precio de acciones: al subir las migraciones al real, una dice que algo "already exists" | Pasó el 2026-12-11: dos migraciones del 2026-12-10 estaban aplicadas pero no anotadas en la lista de migraciones del proyecto. Se comprobó que existían sus funciones y su vista, y se anotaron como aplicadas sin volver a correrlas. La guía lo explica en "Para tener en cuenta" |
| Cartera en el resumen: el Resumen y Inversiones muestran números distintos para lo mismo | Salen de la misma cuenta de la base, pedida sin filtro. Un test compara cada instrumento y cada total de las dos pantallas |
| Cartera en el resumen: alguien buscaba lo de una persona en el Resumen y no lo encuentra | El enlace "Ver de quién es cada uno" lleva a Inversiones, donde se filtra por persona (C134) |
| Cartera en el resumen: con muchos instrumentos, el bloque se alarga en el celular y empuja los últimos movimientos | Un renglón por instrumento, sin costo ni cantidad. Verificado el 2026-12-18 con datos de ejemplo; falta mirarlo con la cartera real al publicar. Si queda largo, mostrar solo los más grandes va en otro cambio |

## 8. Preguntas abiertas

La moneda de la operación quedó resuelta en el plan: se guarda en la operación y tiene que ser la del instrumento.

- **No bloqueante.** ¿Las ON que ya amortizaron cotizan cada 100 de valor nominal original o del residual? Cambia la cuenta de C36 para esas ON. Se confirma con un precio real de PPI cuando el grupo cargue una ON (cambio del 2026-12-11).
- **No bloqueante.** ¿Una cuenta de práctica de Alpaca sin uso se da de baja después de un tiempo? Si pasa, el mail de fuente que no respondió (C156) lo avisa (cambio del 2026-12-11). Las otras preguntas de ese cambio quedaron resueltas con Alpaca real: un solo pedido trae varios tickers con 15 minutos de demora, y el cierre de la barra diaria es el de la rueda regular.
- **No bloqueante.** ¿Siete días es el umbral correcto para "desactualizado" (C38)? Se ajusta después de usarlo.
- **No bloqueante.** ¿4 días es un buen umbral para avisar que la planilla de la CAFCI está vieja (C113)? Con un fin de semana largo puede avisar de más. Se ajusta después de usarlo. Los otros dos puntos abiertos del cambio del 2026-12-03 quedaron resueltos: el mail va a la dirección de la variable `MAIL_AVISOS` de n8n, y la Clase D de IOL Dólar Ahorro Plus viene en dólares (comprobado el 2026-12-03 contra el banco).
- **No bloqueante.** En Pesaje, ¿300 kg es un buen tope (C51)? Se ajusta si molesta al usarlo.
