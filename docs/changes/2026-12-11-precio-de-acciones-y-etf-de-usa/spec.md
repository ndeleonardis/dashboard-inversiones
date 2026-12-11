# Cambio: precio de las acciones y los ETF de USA, y de la cripto

> Cambio sobre la spec `docs/specs/2026-10-26-lemonhouse-v1.md`. Fecha 2026-12-11. Solo dice qué cambia.
>
> Saca de lo que queda fuera "Traer los valores automáticamente" para las acciones y los ETF que cotizan en USA y para la cripto, con Alpaca como fuente. Para USA es lo que ya dice el PRD (sección 5). Para la cripto, Alpaca reemplaza a CoinGecko, porque ya está en el pedido y usa las mismas claves (decidido por Noelia el 2026-12-11). Suma el mercado de cada instrumento (Argentina, USA o Cripto), porque hoy nada distingue una acción argentina en dólares (`YPFD`) de una acción de USA (`CRM`).

## 1. Overview

Cada instrumento pasa a decir en qué mercado cotiza: Argentina, USA o Cripto. Cuando alguien abre LemonHouse, además de pedirle a PPI los precios argentinos, la app le pide a Alpaca el precio de las acciones y los ETF de USA y de la cripto, con el mismo tope de una vez cada 20 minutos, y los guarda en dólares.

## 2. Usuarios objetivo

- **Quien mira sus inversiones (Noelia y Sergio).** Tiene acciones y ETF en un broker del exterior, y cripto, y quiere ver cuánto valen hoy sin entrar al broker ni a la billetera.
- **Quien carga una compra.** Necesita decir si lo que compró cotiza en Argentina o en USA, sin que la pantalla se complique para los tipos donde no hay duda.
- **La dueña del proceso de precios (Noelia).** Necesita enterarse si Alpaca deja de dar precios, igual que con PPI.

## 3. Contexto del problema

Desde el cambio del 2026-12-11 las acciones, los CEDEARs y las ONs argentinas tienen precio solo. Las acciones y los ETF de USA y la cripto siguen en "Sin precio", así que el total del grupo en dólares se muestra parcial (C41) y no se ve su rendimiento.

Además, una acción de USA cargada como "Acción en dólares" hoy se le pide a PPI, que no la encuentra, y el mail de cada día la nombra como un error (pasó con `CRM`). La app no tiene forma de saber que esa acción no es argentina.

Alpaca da gratis el precio de todo el mercado de USA con 15 minutos de demora, y el de la cripto contra el dólar, con las claves de una cuenta de práctica que no tiene plata real.

## 4. Señales de éxito

- Al abrir la app, las acciones y los ETF de USA y la cripto muestran un valor del día, y el total en dólares deja de decir "parcial" por ellos.
- El mail de PPI deja de nombrar acciones de USA como "especie no encontrada".

## 5. Alcance

### Entra

- El mercado de cada instrumento: Argentina, USA o Cripto. Se elige al cargar una acción o un ETF nuevos, y se corrige en Instrumentos. Los demás tipos lo tienen fijo.
- Dar mercado a los instrumentos que ya existen, sin carga a mano salvo las acciones de USA que hoy figuran como argentinas.
- Traer al abrir la app, desde Alpaca, el precio de cada acción y ETF de USA y de cada cripto, con el mismo pedido y el mismo tope de 20 minutos que los de PPI.
- Toda cripto se carga en dólares, como lo de USA.
- Pedirle a PPI solo los instrumentos del mercado argentino.
- Sumar a Alpaca en los mails de aviso que ya existen.
- Actualizar la sección 5 del PRD: Alpaca con una cuenta de práctica para USA y para cripto (reemplaza a CoinGecko), precio de todo el mercado de USA con 15 minutos de demora, y claves propias de cada copia.

### Queda fuera

| Qué | Motivo |
|---|---|
| Gráfico de evolución y rinde para acciones y ETF de USA y cripto | Decisión de Noelia el 2026-12-11. Alpaca da cierres históricos y lo haría posible, pero va en otro cambio (C171) |
| Cripto en pesos | Alpaca da la cripto solo contra el dólar, y la app nunca convierte pesos a dólares. Decidido por Noelia el 2026-12-11: toda cripto se carga en dólares, aunque se haya pagado en pesos |
| Cripto que Alpaca no lista | Alpaca tiene unas 20 monedas. Una que no tiene queda en "Sin precio" y el mail la nombra. Se busca otra fuente si el grupo llega a tener una |
| CoinGecko | Era la fuente prevista para la cripto. Suma otra cuenta, otras claves y otro pedido, cuando Alpaca ya está en el flujo |
| Precio en tiempo real (IEX) | Alpaca gratis da en tiempo real solo los precios de una bolsa, que en papeles con poco volumen pueden no coincidir con el broker. Decidido el 2026-12-11: se prefiere todo el mercado con 15 minutos de demora |
| ETF que cotizan en Argentina | Los ETF que se compran en Argentina se compran como CEDEAR y ya tienen precio de PPI. Un ETF cargado con mercado Argentina queda en "Sin precio" hasta que haga falta |
| Acciones de otros mercados (Europa, Brasil) | Nadie del grupo las tiene. Se suman como mercado cuando aparezcan |
| Operar o consultar saldos en Alpaca | LemonHouse solo lee precios, y nunca opera |
| Mostrar los precios fuera del grupo | Alpaca no permite redistribuir sus datos. La app ya es solo para los miembros del grupo, con login |
| La hora del precio, o avisar que tiene 15 minutos de demora | Se muestra la fecha, como en el resto (C34). Quince minutos no cambian ninguna decisión |

## 6. Comportamiento esperado

### Mercado del instrumento (AGREGA)

- **C161 (P0).** DADO una compra de una acción o un ETF con "Nuevo" elegido, CUANDO se mira el formulario, ENTONCES además de lo que pide C80 se pide el mercado, Argentina o USA, que arranca en Argentina para la acción y en USA para el ETF. Con USA, la moneda queda en dólares y no se puede cambiar.
- **C162 (P0).** DADO un instrumento de otro tipo, CUANDO se crea, ENTONCES su mercado se pone solo y no se pregunta: Argentina para CEDEAR, ON y FCI, y Cripto para cripto. Con cripto, la moneda queda en dólares y no se puede cambiar.
- **C163 (P0).** DADO un instrumento, CUANDO se intenta guardar con un mercado que no corresponde a su tipo (un CEDEAR en USA, una cripto en Argentina), o con mercado USA o Cripto en pesos, ENTONCES no se guarda nada y se marca el campo. Ninguna acción ni ETF de USA ni ninguna cripto puede tener precio en pesos (regla 2).
- **C164 (P0).** DADO una acción o un ETF en Instrumentos, CUANDO se edita, ENTONCES se puede corregir su mercado entre Argentina y USA, aunque tenga operaciones. Al cambiarlo se borran sus precios, como pasa hoy al cambiar el ticker o la moneda, y el próximo pedido trae el de la fuente nueva.
- **C165 (P0).** DADO los instrumentos que ya existen, CUANDO se suma el mercado, ENTONCES cada uno queda con el que le corresponde por su tipo: Argentina para acción, CEDEAR, ON y FCI, Cripto para cripto, y USA para ETF. Un ETF cargado en pesos queda en Argentina, porque USA en pesos no se permite (C163). _Ajustado al planear: la primera versión mandaba todos los ETF a USA._ Ninguno queda sin mercado. Una acción de USA que hoy está cargada (como `CRM`) queda en Argentina y se corrige a mano con C164. Si hay una cripto cargada en pesos, el cambio no se sube y dice cuál es, para corregirla antes.
- **C164 (aclaración).** DADO un instrumento al que se le cambia el tipo, CUANDO su mercado no corresponde al tipo nuevo, ENTONCES pasa al mercado por defecto del tipo nuevo, y sus precios se borran. _Agregado el 2026-12-11 al verificar: manda el código._
- **C161 (aclaración).** DADO una acción o un ETF nuevos o en edición, CUANDO se intenta guardar sin mercado elegido, ENTONCES no se guarda y se pide "Elegí el mercado" en su campo. _Agregado el 2026-12-11 en la revisión de código._
- **C166 (P1).** DADO la lista de Instrumentos, CUANDO se mira, ENTONCES cada instrumento muestra su mercado.

### Traer el precio de USA al abrir (AGREGA)

- **C167 (P0).** DADO una acción o un ETF de USA, CUANDO alguien del grupo abre la app y el último pedido de precios fue hace más de 20 minutos, ENTONCES se le pide a Alpaca el precio de todo el mercado de USA de cada uno, con 15 minutos de demora, se guarda en dólares, y Inversiones y el Resumen muestran el valor actual (C34) y el rendimiento (C42) sin que nadie cargue nada. Rigen igual C150 (la pantalla no espera) y C154 (una fila por instrumento y fecha).
- **C168 (P0).** DADO el mercado de USA cerrado (fuera de horario, fin de semana o feriado de USA), CUANDO se pide el precio, ENTONCES se guarda el cierre de la última rueda, con la fecha de ese día en USA y nunca con la de hoy, así C38 lo marca como desactualizado cuando corresponde. Lo que se opera antes de la apertura o después del cierre no cuenta como precio.
- **C169 (P0).** DADO un ticker que Alpaca no encuentra o para el que no hay precio, CUANDO se pide, ENTONCES no se guarda nada y el instrumento sigue con su último precio o "Sin precio" (C37).

### Traer el precio de la cripto al abrir (AGREGA)

- **C172 (P0).** DADO una cripto cargada como instrumento, CUANDO alguien del grupo abre la app y el último pedido de precios fue hace más de 20 minutos, ENTONCES se le pide a Alpaca, en el mismo pedido, el último precio de esa moneda contra el dólar (`BTC` se pide como BTC/USD), se guarda en dólares, y Inversiones y el Resumen muestran el valor actual (C34) y el rendimiento (C42). Rigen igual C150 y C154.
- **C173 (P0).** DADO que la cripto opera todos los días a toda hora, CUANDO llega su precio, ENTONCES se guarda el de la última operación, con la fecha del día argentino en que se operó.
- **C174 (P0).** DADO una cripto que Alpaca no tiene contra el dólar, CUANDO se pide, ENTONCES no se guarda nada, el instrumento sigue con su último precio o "Sin precio" (C37), y el mail la nombra ("Alpaca no tiene el par XYZ/USD").

### PPI solo para Argentina (MODIFICA)

- **MODIFICA C148.** Solo se le piden a PPI las acciones, los CEDEARs y las ONs del mercado argentino. Una acción de USA o una cripto no se le piden a PPI ni aparecen en su mail.
- **MODIFICA C149.** El tope de 20 minutos y el pedido único vale para las dos fuentes juntas: dentro de los 20 minutos no se le pide nada ni a PPI ni a Alpaca, y si dos personas abren a la vez cada fuente recibe un solo pedido.

### Cuando algo falla (MODIFICA)

- **MODIFICA C155.** Vale igual para Alpaca. Además, cada fuente es independiente: si PPI falla, los precios de Alpaca se guardan igual, y al revés.
- **MODIFICA C156.** El mail de instrumentos sin precio y el de falla suman a Alpaca, y cada problema dice de qué fuente es ("Alpaca no encontró el ticker CRMX"). Una fuente que no respondió (PPI o Alpaca) manda su propio mail, "una fuente de precios no respondió", que nombra la fuente. Cada uno de los tres tiene su propio tope de uno por día, así ninguno tapa a otro. _Modificado el 2026-12-11 en la revisión de código: el de fuente compartía el tope con el de falla._

### Seguridad de la cuenta de Alpaca (AGREGA)

- **C170 (P0).** DADO las claves de Alpaca, CUANDO la app pide precios, ENTONCES son las de una cuenta de práctica, sin plata real, y viven solo del lado del servidor, en la copia del grupo (regla 7). Nunca llegan al navegador, a la app publicada ni al repo. El pedido solo consulta precios, y la ruta del pedido rechaza a quien no entró con un usuario del grupo, como dice C158.

### Futuro (AGREGA)

- **C171 (P2).** DADO las acciones y los ETF de USA y la cripto, CUANDO se decida sumar su gráfico y su rinde, ENTONCES se rellenan los cierres diarios desde la primera compra con los históricos de Alpaca. Este cambio no debe impedirlo.

## 7. Posibles errores y mitigaciones

| Error | Qué pasa |
|---|---|
| Una acción de USA cargada con mercado Argentina | PPI no la encuentra y el mail la nombra, como hoy. Se corrige el mercado en Instrumentos (C164) |
| Una acción argentina cargada con mercado USA (`YPFD` en USA) | Alpaca no la encuentra, o encuentra el ADR `YPF` si el ticker coincide. El mail nombra la que no encuentra. Un ticker que coincide con otro papel de USA no se puede detectar: se mitiga porque la acción arranca en Argentina (C161) |
| Alpaca caído, claves anuladas o cambia su plan gratis | La app sigue con los últimos precios (C155) y llega un mail ese día (C156). Alpaca ya cambió sus planes de datos otras veces |
| Alguien consigue las claves de Alpaca | Solo puede operar con plata de mentira en la cuenta de práctica. Se anulan y se generan otras desde la cuenta |
| Feriado de USA que no es feriado en Argentina, o al revés | El precio va con la fecha del día que operó en USA (C168), no con el calendario argentino |
| Una copia de otro grupo sin claves de Alpaca | Sus acciones y ETF de USA quedan en "Sin precio" (regla 5), y lo argentino sigue con PPI. Nada de Alpaca queda fijo en el código: las claves son de cada copia (regla 6) |
| Alpaca no permite redistribuir sus datos | Los precios se ven solo dentro del grupo, con login (C158), y nunca se publican |
| Un ticker de USA con punto o barra (`BRK.B`) | Se pide como lo escribe Alpaca. Si no lo encuentra, el mail lo nombra y se corrige el ticker |
| Una cripto cargada con el par en el ticker (`BTC/USD` o `BTCUSD`) | Alpaca no encuentra el par y el mail la nombra. Se corrige el ticker a `BTC` |
| Una stablecoin (`USDT`, `USDC`) | Se pide igual que cualquier cripto. Su precio ronda US$ 1 y se muestra como tal, nunca como $ 0 |
| Una cripto en pesos ya cargada en el real | El cambio no se sube hasta corregirla (C165), así ninguna queda en pesos sin que se note |
| La migración rellena el mercado de lo ya cargado | El trigger de autoría marcó cada instrumento como "Modificado el 11/12/2026" sin autor. Decidido por Noelia el 2026-12-11: se deja así. Quién lo cargó no se perdió. La próxima migración que rellene una columna tiene que apagar el trigger `<tabla>_autoria` alrededor del update |
| Se cambia el mercado mientras se piden precios | Rige lo que ya existe para el ticker y la moneda: el pedido con el mercado viejo se saltea y los precios viejos se borran |

## 8. Preguntas abiertas

- **No bloqueante.** ¿El plan gratis de Alpaca deja pedir el último precio de todo el mercado con 15 minutos de demora con un solo pedido para varios tickers, o hay que pedirlo en partes? Se prueba con las claves reales al implementar.
- **No bloqueante.** ¿Una cuenta de práctica de Alpaca sin uso se da de baja después de un tiempo? Se revisa al abrir la cuenta. Si pasa, el mail de falla (C156) lo avisa.
- **No bloqueante.** ¿Alpaca tiene todas las cripto del grupo contra el dólar? Se prueba con las claves reales. La que falte queda en "Sin precio" (C174).
- **No bloqueante.** ¿Dónde está `CRM`? Si es en un broker de USA, es el primer caso real de este cambio y se corrige con C164.
