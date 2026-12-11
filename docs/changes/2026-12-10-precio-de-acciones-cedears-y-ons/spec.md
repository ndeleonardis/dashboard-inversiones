# Cambio: precio de las acciones, los CEDEARs y las ONs

> Cambio sobre la spec `docs/specs/2026-10-26-lemonhouse-v1.md`. Fecha 2026-12-10, fuente cambiada a PPI el 2026-12-11. Solo dice qué cambia.
>
> Saca de lo que queda fuera "Traer los valores automáticamente", para las acciones, los CEDEARs y las ONs. Cambia la fuente que el PRD (sección 5) daba para esos tipos: Open BYMA Data pasa a la API de PPI (Portfolio Personal Inversiones), porque Open BYMA Data solo responde a pedidos que se hacen pasar por un navegador. El PRD se actualiza en este cambio.

## 1. Overview

Cuando alguien del grupo abre LemonHouse, la app trae de PPI el último precio de las acciones, los CEDEARs y las ONs del grupo, como mucho una vez cada 20 minutos, y lo guarda. Con eso esos instrumentos muestran su valor actual y su rendimiento sin carga a mano, igual que los FCI.

## 2. Usuarios objetivo

- **Quien mira sus inversiones (Noelia y Sergio).** Abre la app y quiere ver cuánto valen hoy sus acciones, CEDEARs y ONs, sin entrar al broker.
- **La dueña del proceso de precios (Noelia).** Necesita enterarse si PPI deja de dar precios, sin revisar la app todos los días.

## 3. Contexto del problema

Desde el cambio del 2026-12-03 los FCI tienen valor solo. Las acciones, los CEDEARs y las ONs siguen en "Sin precio", así que el total del grupo se muestra parcial (C41, C132) y no se ve el rendimiento. La fuente elegida el 2026-10-25, Open BYMA Data, ahora bloquea los pedidos automáticos, y saltear ese bloqueo no corresponde.

Las fuentes que quedan piden credenciales de una cuenta de broker con permiso para operar. Noelia tiene cuenta en PPI y casi no la usa: su API da precios en tiempo real, sin costo, con claves de API propias en vez de la contraseña de la cuenta, y si las claves se filtran hay poco en juego.

Traer el precio cada 20 minutos aunque nadie mire no sirve de nada: lo que importa es el precio al momento de abrir la app.

## 4. Señales de éxito

- Al abrir la app en horario de mercado, las acciones, los CEDEARs y las ONs muestran un valor del día, y el total del grupo deja de decir "parcial" por ellas.
- El valor de una tenencia coincide con el que muestra el broker para la misma especie, salvo los minutos entre una consulta y otra.

## 5. Alcance

### Entra

- Traer al abrir la app el precio de cada acción, CEDEAR y ON que esté cargada como instrumento, desde PPI, por la especie exacta (el ticker define la moneda: `AAPL` en pesos y `AAPLD` en dólares).
- No volver a pedir si el último pedido fue hace menos de 20 minutos.
- Guardar el precio con la fecha del día al que corresponde, una fila por instrumento y fecha, que se pisa dentro del mismo día.
- Mail a la dueña del proceso cuando PPI no responde o algún instrumento no recibe precio, como mucho uno por día.
- Actualizar la sección 5 del PRD con PPI como fuente de las acciones argentinas, los CEDEARs y las ONs, y con que cada copia usa sus propias claves de PPI.

### Queda fuera

| Qué | Motivo |
|---|---|
| ETF, acciones de EE.UU. y cripto | Decisión de Noelia: solo mercado argentino en este cambio. Van en otros cambios, de a una fuente por vez |
| Traer precios cuando nadie abre la app (cada 20 minutos o al cierre) | Decidido el 2026-12-10: importa el precio al abrir. Los días sin abrir la app no queda precio guardado |
| Gráfico de evolución y rinde para acciones, CEDEARs y ONs | Con precios solo de los días en que se abre la app, el histórico tiene huecos y el gráfico se leería mal |
| La hora del precio | Se muestra la fecha, como en los FCI (C34). La hora no cambia ninguna decisión |
| Comprar, vender, transferir o mirar saldos desde la app | No es para eso. LemonHouse solo lee precios, y nunca opera |
| Mostrar los precios fuera del grupo | Los términos de PPI permiten el uso propio y prohíben retransmitir el dato a terceros. La app ya es solo para los miembros del grupo, con login |
| API de IOL | Elegida primero el 2026-12-10 y cambiada por PPI el 2026-12-11: pide el usuario y la contraseña de la cuenta, que sirven también para entrar a la web, y la cuenta tiene plata. PPI usa claves de API propias, en una cuenta que casi no se usa |
| Open BYMA Data | Solo responde a pedidos que se hacen pasar por un navegador. Probado el 2026-12-10 y el 2026-12-11, desde la notebook y desde la VM: con el identificador propio del pedido da 403 ("blocked by a Web Application Firewall"), y solo da 200 con un `User-Agent` de navegador. Disfrazar el pedido es esquivar un bloqueo puesto a propósito, y la app quedaría en "Sin precio" sin aviso si BYMA lo ajusta. No se vuelve a probar |
| API oficial de BYMA | Pide contrato y USD 60 por mes |
| data912 | Descartada por Noelia el 2026-12-10. Es un proyecto de hobby que avisa que puede apagarse |

## 6. Comportamiento esperado

### Traer el precio al abrir (AGREGA)

- **C148 (P0).** DADO una acción, un CEDEAR o una ON cargados como instrumento, CUANDO alguien del grupo abre la app y el último pedido de precios fue hace más de 20 minutos, ENTONCES se le pide a PPI el último precio de cada uno, se guarda, y Inversiones y el Resumen muestran el valor actual (C34) y el rendimiento (C42) sin que nadie cargue nada.
- **C149 (P0).** DADO que el último pedido de precios fue hace 20 minutos o menos, CUANDO alguien abre la app, ENTONCES no se le pide nada a PPI y se muestran los precios guardados con su fecha. Si dos personas abren la app a la vez, PPI recibe un solo pedido.
- **C150 (P1).** DADO que se abre la app y hace falta pedir precios, CUANDO se muestra la pantalla, ENTONCES no espera a PPI: se ve enseguida con los precios guardados y se actualiza sola cuando llegan los nuevos.
- **C151 (P0).** DADO un instrumento, CUANDO se pide su precio, ENTONCES se pide por su ticker exacto, y el precio se guarda solo si la especie que encontró PPI está en la moneda del instrumento. Si está en otra, si PPI no dice en qué moneda está, o si la especie no se encuentra, no se guarda nada y el instrumento sigue con su último precio o "Sin precio" (C37). Nunca se guarda un precio en una moneda que no es la del instrumento (regla 2).
- **C152 (P0).** DADO una ON, CUANDO llega su precio, ENTONCES se guarda cada 100 de valor nominal, así su valor sale como dice C36.
- **C153 (P0).** DADO un día sin operaciones (fin de semana, feriado, antes de que abra el mercado o una especie que no operó), CUANDO se pide el precio, ENTONCES se guarda con la fecha del último precio operado, no con la de hoy, así C38 lo marca como desactualizado cuando corresponde.
- **C154 (P0).** DADO que se pide el precio varias veces en el mismo día, CUANDO se guarda, ENTONCES queda una sola fila por instrumento y fecha, con el último precio. Los demás días no se tocan.

### Cuando algo falla (AGREGA)

- **C155 (P0).** DADO que PPI no responde, rechaza las claves o devuelve un error, CUANDO alguien abre la app, ENTONCES la app funciona igual y cada instrumento muestra su último precio con su fecha, o "Sin precio". Nunca muestra $ 0 ni un error que impida usarla.
- **C156 (P1).** DADO un día en que PPI falló o algún instrumento no recibió precio (especie que no existe o moneda que no coincide), CUANDO pasa, ENTONCES llega un mail a la dueña del proceso que dice qué falló y nombra cada instrumento con su motivo en palabras ("PPI no encontró la especie YCA6O"). Llega como mucho un mail de instrumentos sin precio y uno de falla por día, aunque la app se abra muchas veces. _Modificado el 2026-12-11 en la revisión de código: eran un solo mail por día entre los dos, y un aviso de la mañana tapaba una falla de la tarde._

### Seguridad de la cuenta de PPI (AGREGA)

- **C157 (P0).** DADO las claves de API de PPI, CUANDO la app pide precios, ENTONCES nunca llegan al navegador, a la app publicada ni al repo. Viven solo del lado del servidor, en la copia del grupo (regla 7). La contraseña de la cuenta de PPI no se usa ni se guarda en ningún lado.
- **C158 (P0).** DADO alguien que no entró con un usuario del grupo, CUANDO intenta disparar un pedido de precios, ENTONCES se rechaza y no se le pide nada a PPI.
- **C159 (P0).** DADO el pedido de precios, CUANDO habla con PPI, ENTONCES solo consulta precios y busca instrumentos. Nunca crea ni cancela órdenes, transfiere, toca cuentas bancarias ni consulta saldos.

### Futuro (P2, no se construye)

- **C160 (P2).** DADO las acciones, los CEDEARs y las ONs, CUANDO se decida guardar su precio todos los días aunque nadie abra la app, ENTONCES se suma una corrida al cierre y con eso el gráfico y el rinde. Este cambio no debe impedirlo.

### Lo que modifica en la spec principal

- **MODIFICA la tabla "Queda fuera" (sección 5).** Las filas "Traer los valores automáticamente de acciones, CEDEAR, ON, ETF y cripto" y "Valores de acciones, CEDEAR, ON, ETF y cripto desde sus fuentes" pasan a nombrar solo ETF y cripto.
- **MODIFICA la pregunta abierta sobre las ON que ya amortizaron.** Se confirmaba "en el cambio de Open BYMA". Pasa a confirmarse en este cambio, con un precio real de PPI.

## 7. Posibles errores y mitigaciones

| Caso | Qué pasa |
|---|---|
| PPI caído, claves vencidas o anuladas, o PPI corta el acceso a la API | Los términos le permiten cortarlo cuando quiera. La app sigue con los últimos precios (C155) y llega un mail ese día (C156) |
| Una ON que venció | PPI no la encuentra o devuelve un precio viejo. Queda con su último precio y su fecha, y C38 la marca desactualizada. El mail la nombra |
| El ticker cargado no es la especie que se tiene (`AAPL` en vez de `AAPLD`) | La especie está en otra moneda y el precio no se guarda (C151). El mail lo nombra |
| Muchas aperturas seguidas | Un pedido cada 20 minutos como mucho (C149), así no se abusa de la API |
| Se cambia el ticker o la moneda de un instrumento mientras se piden precios | Rige lo que ya existe: los precios de la clave vieja se borran y el pedido con la clave vieja se saltea |
| Alguien consigue las claves de PPI | Con lo que documenta la API, podría operar y transferir, aunque la app nunca lo haga (C159). Se mitiga con las claves solo en el servidor (C157), con poca plata en la cuenta de PPI, y anulando las claves desde la cuenta si se sospecha una filtración |
| Los términos de PPI prohíben retransmitir el dato a terceros | Los precios se ven solo dentro del grupo, con login (C158), y nunca se publican. Cada copia usa las claves de PPI de su propio grupo |
| Precio de un día sin operaciones | Se guarda con la fecha del último precio operado (C153), nunca como si fuera de hoy |
| Una copia de otro grupo sin cuenta en PPI | Sus acciones, CEDEARs y ONs quedan en "Sin precio" (regla 5). Nada de PPI queda fijo en el código: las claves son de cada copia (regla 6) |
| PPI devuelve un precio con fecha posterior a hoy | Se saltea solo ese instrumento y el mail lo nombra, porque la base rechazaría el pedido entero. Decidido el 2026-12-11, al verificar: manda el código |
| PPI devuelve un precio con más de 8 decimales | Se redondea a 8, porque la base no guarda más. Decidido el 2026-12-11, al verificar: manda el código |
| El mismo día hay instrumentos sin precio y además un pedido que falla | Cada aviso tiene su propio tope por día (C156), así que llegan los dos. Decidido el 2026-12-11 en la revisión de código, que cambió lo que se había anotado al verificar |
| Un pedido falla | Ya ocupó los 20 minutos (C149): el siguiente intento es la primera apertura después de esos 20 minutos, y el mail lo dice así. Decidido el 2026-12-11 en la revisión de código |
| Un precio positivo pero tan chico que redondeado a 8 decimales da cero | No se guarda y el instrumento queda con su problema, así no frena a los demás. Decidido el 2026-12-11 en la revisión de código |
| Quien abrió la app queda registrado en el proceso | Las ejecuciones que salen bien no se guardan, porque llevan el token de sesión de quien abrió la app. Las que fallan sí, para ver qué pasó, y el token vence en una hora. Decidido el 2026-12-11 en la revisión de código |
| Un grupo con muchos instrumentos (unos 40 o más) | Límite conocido: el pedido puede pasar los 60 segundos que espera la app, y la pantalla no se actualiza sola. Los precios se guardan igual y se ven al volver a entrar. Con 4 instrumentos tarda 2 segundos. Se revisa si un grupo llega a tantos. Anotado el 2026-12-11 en la revisión de código |
| Alguien golpea la ruta del pedido de precios desde afuera | Además del tope de 20 minutos de la base (C149), el servidor acepta como mucho 10 pedidos por minuto desde una misma dirección, y solo POST. Decidido el 2026-12-11, al verificar: manda el código |
| Al subir las migraciones al real, una dice que algo "already exists" | Pasó el 2026-12-11: dos migraciones del 2026-12-10 estaban aplicadas pero no anotadas en la lista de migraciones del proyecto. Se comprobó que existían sus funciones y su vista, y se anotaron como aplicadas sin volver a correrlas. La guía lo explica en "Para tener en cuenta" |

## 8. Preguntas abiertas

- **Resuelta el 2026-12-11.** ¿En qué moneda viene el precio? La búsqueda de instrumentos de PPI la informa, y se comprobó con datos reales en pesos (GGAL, SPY) y en dólares (SPYD).
- **Resuelta el 2026-12-11.** ¿Cuánto duran el token y el token de renovación de PPI? No importa: se entra a PPI en cada pedido, que llegan cada 20 minutos o más. Si las claves se pueden anular sin cambiar la contraseña sigue sin documentarse: se anulan desde la cuenta, en Gestiones.
- **Resuelta el 2026-12-11.** ¿El sandbox de PPI sirve para las pruebas? No hizo falta: los tests usan respuestas de ejemplo, y la prueba contra PPI se hizo con la cuenta real, solo leyendo precios (C159).
- **Resuelta el 2026-12-11.** ¿Qué liquidación se pide? A 24 horas, la misma para todos los instrumentos.
- **No bloqueante.** ¿Las ON que ya amortizaron cotizan cada 100 de valor nominal original o del residual? Se confirma con un precio real de PPI.
