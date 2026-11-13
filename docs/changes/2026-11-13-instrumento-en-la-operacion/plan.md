# Plan del cambio: el instrumento se carga en la operación

> Cambio sobre la v1. Fecha 2026-11-13. Implementa la spec `docs/changes/2026-11-13-instrumento-en-la-operacion/spec.md`.

## 1. Objetivo

Que la compra de un activo nuevo se cargue entera en "Nueva operación": se elige el tipo de activo, uno ya cargado o "Nuevo", y al guardar quedan el activo y la operación juntos, o ninguno.

## 2. Contexto del problema

Hoy un activo nuevo obliga a salir de la operación, darlo de alta en Instrumentos y volver. El combo Instrumento junta todos los activos sin separar por tipo.

## 3. Spec de referencia

`docs/changes/2026-11-13-instrumento-en-la-operacion/spec.md`.

## 4. Código existente

**Se reusa.**

- `public.guardar_instrumento` (migración `20261029060000`). Ya guarda el activo con sus datos propios en una transacción. La función nueva la llama, no la copia.
- `Formulario`, que no pierde lo escrito si guardar falla y marca el campo del error.
- `errores.ts`. Los mensajes del activo (`instrumento_ticker_moneda_unico`, `instrumento_on_con_vencimiento` y los de datos propios) ya existen y ya nombran su campo.
- `validar`, `datosDe` y los campos de `Instrumentos.tsx`, que pasan a un módulo compartido.
- `crearBase` de `tests/base/` y `abrirApp` con `crearRepositorioFalso` de `tests/interfaz/`.

**Se toca.**

- `supabase/migrations/`: una migración nueva.
- `src/datos/tipos-base.ts` (se regenera con `npm run db:tipos`), `repositorio.ts`, `consultas.ts` y `tests/interfaz/repositorio-falso.ts`.
- `src/componentes/Campo.tsx`: una prop nueva.
- `src/pantallas/instrumentos/Instrumentos.tsx` y un módulo nuevo `campos.tsx` al lado.
- `src/pantallas/operaciones/Operaciones.tsx`.
- `src/rutas.ts` y `src/App.tsx`: sale la ruta de "Nuevo instrumento".
- Los tests `operaciones.test.tsx` e `instrumentos.test.tsx`, y uno nuevo en `tests/base/`.

**No se toca.** Las tablas, la posición, el resumen, los precios, los filtros de la lista de operaciones y la edición de instrumentos.

## 5. Stack y arquitectura

El stack no cambia. Los tests corren con Vitest: los de la base contra PGlite (`tests/base/`) y los de pantalla con Testing Library y el repositorio falso.

| Decisión | Alternativa descartada y por qué |
|---|---|
| **Una función de la base, `guardar_operacion_con_instrumento`**, que llama a `guardar_instrumento` e inserta la operación en la misma transacción. Corre con los permisos de quien la llama, así valen el RLS y la autoría | Dos llamadas desde la pantalla (crear el activo, después la operación). Si la segunda falla queda un activo suelto, y al reintentar salta "ya existe ese ticker". Rompe C83 |
| **La función sirve solo para el activo nuevo.** La operación sobre un activo ya cargado sigue con `crear('operacion')`, como hoy | Una función única para los dos casos. Cambia un camino que ya funciona y tiene tests, sin ganar nada |
| **"Nuevo" es un valor más del campo del activo** (`instrumento_id = 'nuevo'`), y los datos del activo son campos del mismo formulario | Un formulario aparte o una ventana encima. Dos formularios no se guardan juntos y el borrador que recupera lo escrito perdería la mitad |
| **El tipo de activo se llama `tipo_activo` en el formulario.** `tipo` sigue siendo compra o venta | Renombrar `tipo` de la operación. Toca la edición y todos los tests sin necesidad. Un error de la base sobre el tipo del activo se pasa a `tipo_activo` al guardar, para que no marque el campo de compra o venta |
| **Los campos del activo salen a `instrumentos/campos.tsx`** y los usan las dos pantallas | Copiarlos en `Operaciones.tsx`. Las reglas del ratio, el residual y el vencimiento quedarían en dos lugares |
| **`Campo` suma la prop `alCambiar`**, para soltar el activo elegido cuando cambia el tipo de activo o se pasa a venta | Calcular en cada render si lo elegido sigue valiendo. El valor viejo quedaría guardado en el formulario y en el borrador, y podría reaparecer |
| **El ticker repetido se detecta en la pantalla** con los activos ya leídos, mientras se escribe, y ofrece un botón para elegir el que existe. La restricción única de la base queda como respaldo | Esperar el error de la base. Llega tarde y sin el activo existente a mano para ofrecerlo (C84) |
| **Los tipos de activo salen de la tabla `tipo_instrumento`**, como hoy | Una lista fija en el código. Un tipo nuevo pediría tocar la pantalla |
| **La ruta `/instrumentos/nuevo` se borra.** Esa dirección cae en el detalle, que ya dice "No se encontró" | Redirigir a "Nueva operación". Nadie tiene esa dirección guardada, no vale una regla más |

## 6. Guardas de la constitución

| Regla | Guarda en este cambio |
|---|---|
| 1. Español | Los textos nuevos van en la pantalla y en `errores.ts`. Los tests de pantalla buscan los campos por su etiqueta en español. La función de la base no agrega mensajes propios |
| 2. Nunca sumar pesos con dólares | La función recibe la moneda una sola vez y la usa para el activo y para la operación. La clave foránea `operacion_moneda_instrumento_fk` rechaza cualquier diferencia. Test de T1 |
| 3. Datos reales solo en la base | Los tests usan tickers y nombres de ejemplo. `tests/base/sin-datos-del-grupo.test.ts` sigue corriendo sobre el repo |
| 4. Toda operación tiene cuenta | `operacion.cuenta_id` es obligatorio y con clave foránea. La función no tiene valor por defecto para la cuenta. Test de T1: sin cuenta no se guarda nada, tampoco el activo |
| 5. Sin precio no es cero | Un activo recién creado no tiene precio y la posición dice "Sin precio" (C37, tests existentes). Este cambio no escribe precios |
| 6. Nada específico de un grupo | Los tipos de activo se leen de `tipo_instrumento`. Test de T4 con un tipo que no está en el código |
| 7. Secretos solo en `.env` | No hay secretos nuevos |

## 7. Lista de tareas

**T1. La función de la base.** Migración nueva `guardar_operacion_con_instrumento`: recibe los datos de la operación (cuenta, tipo, fecha, cantidad, precio, comisión) y los del activo (los mismos de `guardar_instrumento`, sin id), crea el activo, inserta la operación con la moneda del activo y devuelve el id de la operación. Permiso de ejecución para `authenticated`. Después se regenera `tipos-base.ts`.
- Test nuevo `tests/base/operacion-con-instrumento.test.ts`:
  - guarda el activo y la operación, los dos con la autoría de quien cargó (C83, C85);
  - con una cantidad en cero no queda el activo (C83);
  - sin cuenta no queda nada (regla 4);
  - con un ticker y una moneda que ya existen no queda nada (C84);
  - una ON sin vencimiento no guarda nada (C81);
  - un FCI guarda su código CAFCI, y un CEDEAR con ratio en cero no guarda nada (C82);
  - la operación queda en la moneda del activo (regla 2);
  - ni el anónimo ni alguien sin invitación pueden llamarla.

**T2. El repositorio.** `repositorio.ts` suma `guardarOperacionConInstrumento(operacion, instrumento)`, `consultas.ts` lo expone en `useCambios`, y `repositorio-falso.ts` lo imita: si la operación falla, saca el activo que acababa de crear. Depende de T1.
- Test en `src/datos/repositorio.test.ts`: llama a la función de la base con los datos de los dos y sin mandar lo que va en null. Test del repositorio falso: si la operación falla, no queda el activo (C83).

**T3. Los campos del activo, compartidos.** Módulo nuevo `src/pantallas/instrumentos/campos.tsx` con los campos del activo sin el combo de tipo (ticker, nombre, moneda, vencimiento y datos propios según el tipo), su validación y `datosDe`. `Instrumentos.tsx` pasa a usarlo. No cambia nada a la vista.
- Test: `instrumentos.test.tsx` completo sigue en verde sin tocarlo. Es un movimiento de código, así que no lleva test nuevo.

**T4. Tipo de activo y lista por tipo.** En `Operaciones.tsx`, Instrumento se reemplaza por "Tipo de activo" y el campo del activo, que lista solo los de ese tipo. `Campo` suma `alCambiar`, y al cambiar el tipo de activo se suelta el activo elegido. El formulario suma `tipo_activo`. Depende de T3.
- Tests en `operaciones.test.tsx`:
  - el formulario tiene "Tipo de activo" con los tipos de la tabla, incluido uno que no está en el código, y no tiene el combo Instrumento (C76, regla 6);
  - al elegir CEDEAR la lista trae solo los CEDEAR, y al elegir uno se ve la moneda y el total (C77);
  - al cambiar de tipo se suelta el activo y quedan fecha, cantidad, precio y comisión (C79);
  - los tests existentes de alta se adaptan a los dos campos y siguen cubriendo C11.

**T5. Activo nuevo.** La lista suma "Nuevo" al final en una compra. Con "Nuevo", o si el tipo no tiene activos, se dibujan los campos de T3. La validación suma los del activo, el total usa la moneda escrita y guardar llama a `guardarOperacionConInstrumento`. Depende de T2 y T4.
- Tests en `operaciones.test.tsx`:
  - con "Nuevo" aparecen ticker, nombre y moneda, no se vuelve a pedir el tipo, y el total sale en la moneda elegida (C80);
  - un tipo sin activos dibuja los campos directo, sin lista (C78);
  - al guardar quedan el activo y la operación, y el activo aparece en Instrumentos con quién lo cargó (C83, C85);
  - una ON nueva sin vencimiento no se envía y marca el campo (C81);
  - un CEDEAR nuevo se guarda con ratio y subyacente, y un ratio con punto queda marcado (C82);
  - si la operación falla, el formulario sigue abierto con lo escrito y no queda el activo (C83);
  - si se pasa de "Nuevo" a un activo ya cargado, lo escrito del activo no se guarda.

**T6. Ticker repetido.** Mientras se escribe un activo nuevo, si el ticker y la moneda coinciden con uno ya cargado, se avisa debajo del ticker y un botón lo elige (cambia el tipo de activo si hace falta). Enviar así no guarda. Depende de T5.
- Tests en `operaciones.test.tsx`: el aviso aparece con el nombre del activo existente, el botón lo deja elegido y enviar sin tocarlo no guarda nada (C84). El mismo ticker en la otra moneda no avisa y se guarda.

**T7. Venta y edición.** En una venta la lista no ofrece "Nuevo", y un tipo sin activos dice que no hay nada de ese tipo para vender. Pasar de compra a venta con "Nuevo" elegido lo suelta. Al editar, el tipo de activo y el activo llegan elegidos y no hay "Nuevo". Depende de T5.
- Tests en `operaciones.test.tsx`: los tres casos de la venta (C86), y la edición con los dos campos elegidos, sin "Nuevo", y cambiando a otro activo ya cargado (C87).

**T8. Instrumentos sin alta, y operación sin activos.** Se borran `NuevoInstrumento`, su ruta y el botón del encabezado. La lista vacía dice que los activos se cargan al cargar una operación, con el enlace. "Nueva operación" ya no frena si no hay activos, y el aviso de la cuenta sigue. Se revisa `docs/levantar-una-copia.md` por si nombra el alta de instrumentos. Depende de T5.
- Tests:
  - `instrumentos.test.tsx`: no hay enlace "Nuevo instrumento", la lista vacía lleva a "Nueva operación" y `/instrumentos/nuevo` dice "No se encontró" (C88). Los tests de alta que había (C8, C9, C10) se pasan a la edición o se borran si T5 ya cubre lo mismo;
  - `operaciones.test.tsx`: con cuentas y sin activos se ve el formulario, y sin cuentas sigue el aviso (C89).

**T9. Cierre.** `npm run verificar` (tipos, tests y build) en verde.

## 8. Cobertura

| Criterio | Tarea | Test |
|---|---|---|
| C76 | T4 | `operaciones.test.tsx`: tipo de activo con los tipos de la tabla |
| C77 | T4 | `operaciones.test.tsx`: la lista trae solo los del tipo, con moneda y total |
| C78 | T5 | `operaciones.test.tsx`: un tipo sin activos dibuja los campos directo |
| C79 | T4 | `operaciones.test.tsx`: cambiar el tipo suelta el activo y deja lo demás |
| C80 | T5 | `operaciones.test.tsx`: campos del activo nuevo y total en su moneda |
| C81 | T1, T5 | Base: ON sin vencimiento no guarda nada. Pantalla: marca el campo |
| C82 | T1, T5 | Base: CAFCI y ratio. Pantalla: CEDEAR con ratio y subyacente |
| C83 | T1, T2, T5 | Base: todo o nada. Repositorio falso: todo o nada. Pantalla: no se pierde lo escrito |
| C84 | T1, T6 | Base: ticker repetido no guarda nada. Pantalla: aviso y botón para elegirlo |
| C85 | T1, T5 | Base: autoría del activo. Pantalla: aparece en Instrumentos con quién lo cargó |
| C86 | T7 | `operaciones.test.tsx`: venta sin "Nuevo" |
| C87 | T7 | `operaciones.test.tsx`: edición con los dos campos elegidos |
| C88 | T8 | `instrumentos.test.tsx`: sin alta y con la lista vacía enlazada |
| C89 | T8 | `operaciones.test.tsx`: formulario con cuentas y sin activos |

**Solo navegador**, para `verify-after-changes`: que el formulario con los campos del activo se lea bien en el celular, y el nombre del segundo campo (pregunta abierta de la spec). Arranca como "Activo".

## 9. Publicación

La migración de T1 tiene que estar en la base real antes de publicar la app, porque la pantalla nueva llama a la función. Subir la base y publicar los corre Noelia.
