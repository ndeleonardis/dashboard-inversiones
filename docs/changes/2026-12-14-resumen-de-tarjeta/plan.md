# Plan del cambio: el resumen de la tarjeta de crédito, línea por línea

> Cambio sobre la v1. Fecha 2026-12-14. Implementa la spec `docs/changes/2026-12-14-resumen-de-tarjeta/spec.md`, aprobada por Noelia el 2026-12-14.

## 1. Objetivo

Que desde Gastos se pueda subir el PDF del resumen de una tarjeta de Santander, ICBC o Mercado Pago, y que quede guardado como un gasto por moneda, con el total exacto, el vencimiento y el detalle de cada línea.

## 2. Contexto del problema

Hoy la tarjeta entra, si entra, como un gasto suelto con el total, sin saber qué hay adentro. El detalle está en el PDF del banco, y cada banco lo arma distinto. Los tres resúmenes reales que se probaron tienen texto, no piden contraseña y sus líneas suman el total a pagar al centavo.

## 3. Spec de referencia

`docs/changes/2026-12-14-resumen-de-tarjeta/spec.md`.

## 4. Código existente

**Se reusa.**

- La autoría (`agregar_autoria`), el RLS `solo_miembros` y los códigos de error propios (`LH0xx`), con su traducción en `src/datos/errores.ts`.
- El patrón de guardar todo o nada en una función de la base, como `guardar_pesajes` y `guardar_operacion_con_instrumento`.
- La suma exacta en centavos con `BigInt` de `src/dominio/reparto.ts`, y `formatearMonto` / `Monto` para mostrar.
- `Carga`, `Encabezado`, `Borrar`, `Confirmacion`, `Formulario` y `Campo` de `src/componentes/`.
- `abrirApp`, `crearRepositorioFalso` y `crearBase` (PGlite) de `tests/`.
- `scripts/guardas.ts`, que revisa que no haya datos reales en el repo.

**Se toca.**

- `supabase/migrations/`: una migración nueva.
- `src/datos/`: `tipos-base.ts` (regenerado), `repositorio.ts`, `errores.ts` y un módulo nuevo `pdf.ts`.
- `src/dominio/resumenes/`: módulo nuevo con un archivo por formato.
- `src/pantallas/gastos/`: `Gastos.tsx` y pantallas nuevas `Resumenes.tsx` y `SubirResumen.tsx`.
- `src/pantallas/cuentas/Cuentas.tsx`: la lista de tarjetas.
- `src/rutas.ts`, `src/App.tsx`, `src/estilos/componentes.css` y `DESIGN.md`.
- `tests/interfaz/repositorio-falso.ts` y `tests/fixtures/resumenes/` (nuevo).
- `PRD.md` (secciones 4 y 7) y `docs/modelo-de-datos.md`.
- `package.json`: `pdfjs-dist` como dependencia y `pdf-lib` como dependencia de desarrollo.

**No se toca.** Inversiones, operaciones, precios, Pesaje y el Resumen del mes (el gasto de la tarjeta ya entra en `resumen_mes` como cualquier gasto).

## 5. Stack y arquitectura

El stack no cambia: React, TypeScript, Supabase y Vitest. Se suman `pdfjs-dist` para leer el PDF en el navegador y `pdf-lib`, solo en los tests, para armar PDFs de prueba con datos inventados.

| Decisión | Alternativa descartada y por qué |
|---|---|
| **El PDF se lee en el navegador con pdf.js**, y a la base llegan solo las líneas y los totales | Leerlo en n8n o en la FastAPI. El archivo con nombre, documento y domicilio viajaría al servidor, y C180 pide que no salga del dispositivo |
| **Un lector por formato, con reglas fijas**, sin IA | Un modelo de lenguaje que interprete el PDF. Mandaría el resumen a un servicio de afuera (C180) y puede equivocarse por centavos, que es justo lo que C177 no admite |
| **El texto se toma en el orden del archivo, no por su posición en la página** | Ordenar por coordenadas. En Santander los montos están ubicados en otra fila que la que se ve, y por posición cada consumo se lleva el monto de otro |
| **Se descarta un texto igual a uno anterior en el mismo lugar** (±1 punto) | Quitar líneas repetidas. ICBC dibuja algunas líneas dos veces encima, pero dos compras iguales en el mismo día son reales y están en filas distintas |
| **Cada lector devuelve un resumen neutro** (fechas, líneas con sección, cuota, monto con signo y moneda, total por moneda), y la base no sabe de bancos | Una tabla por banco. C191 pide sumar un formato sin tocar cómo se guarda |
| **La tarjeta es una tabla nueva, `tarjeta`, con dueño**, no un tipo de cuenta | Un tipo de cuenta "Tarjeta de crédito". Aparecería como cuenta para cargar operaciones y en los filtros de Inversiones |
| **Un gasto por moneda con total mayor que cero, enlazado al resumen** (`gasto.resumen_tarjeta_id`) | Guardar el detalle sin gasto. El Resumen del mes y el gráfico de Gastos tendrían que leer otra tabla (C187) |
| **La base vuelve a comprobar que las líneas suman el total** dentro de `guardar_resumen_tarjeta` | Confiar en la pantalla. Una regla que solo vive en la interfaz no cuenta como guarda |
| **Un trigger impide cambiar monto, moneda o fecha de un gasto de resumen** (C189), y borrarlo suelto | Esconder los campos en la pantalla. Se podría cambiar desde el panel o desde otra pantalla |
| **pdf.js se carga solo en la pantalla de subir**, con import dinámico, y su worker como archivo propio, con `isEvalSupported: false` | Cargarlo con toda la app. Pesa cerca de 1 MB, y sin `eval` respeta la política de seguridad de Nginx (`default-src 'self'`) |
| **Los PDFs de prueba se arman con `pdf-lib` y datos inventados**, y reproducen las dos trampas (montos corridos y texto duplicado) | Guardar PDFs reales. El repo es público (regla 3) |
| **El año de una fecha sin año sale del cierre**: si el mes es posterior al del cierre, es del año anterior | Pedírselo a la persona. Siempre se puede deducir |
| **Un resumen sin gastos** (saldo cero o a favor en las dos monedas) **se ve en la lista de resúmenes** | Solo un aviso al subirlo. Cierra la pregunta no bloqueante de la spec: se pierde el rastro si no queda en ningún lado |

## 6. Guardas de la constitución

| Regla | Guarda en este cambio |
|---|---|
| 1. Español | Los textos nuevos van en la pantalla y los tests de pantalla los buscan por su texto en español (T8 a T11) |
| 2. Nunca sumar pesos con dólares | Cada línea y cada total llevan `moneda`. `cuadrar` suma por moneda y la base compara por moneda (tests de T3 y T6 con un resumen mezclado). Un gasto por moneda, con `unique (resumen_tarjeta_id, moneda)` |
| 3. Datos reales solo en la base | Los PDFs de prueba se generan con nombres y comercios inventados (T2). `guardas.test.ts` se amplía para que falle si hay un `.pdf` versionado fuera de `tests/fixtures/resumenes/`, y esos se revisan con `buscarNombresDelGrupo` |
| 4. Toda operación tiene cuenta | No aplica. La tarjeta no es cuenta y no tiene operaciones. Test de T6: `operacion` no acepta una tarjeta |
| 5. Sin precio no es cero | No aplica. Lo análogo: un resumen que no cuadra nunca se guarda (C177), y un total en cero no crea un gasto en cero |
| 6. Nada específico de un grupo | Los lectores son por formato de banco, como las fuentes de precios. Las tarjetas, sus dueños y las categorías son datos. Los tests usan tarjetas y categorías inventadas |
| 7. Secretos solo en `.env` | No hay secretos nuevos |

## 7. Lista de tareas

### T1. Leer números y fechas de los resúmenes

- **Archivo.** `src/dominio/resumenes/lectura.ts` (nuevo) y su test.
- **Qué hace.** `leerMonto("794.015,51-")`, `leerMonto("-$ 319.488,18")`, `leerMonto("menos 147.841,00 pesos")` devuelven centavos con signo. `leerFecha("08.06.26")`, `leerFecha("02/06/26")` y `leerFecha("21/jun", cierre)` devuelven `AAAA-MM-DD`, deduciendo el año con el cierre.
- **Test.** Cada forma de monto y de fecha de los tres formatos. "21/dic" con cierre en enero da el año anterior. Un texto que no se entiende devuelve error, nunca cero.
- **Depende de.** Nada.

### T2. PDFs de prueba inventados

- **Archivo.** `scripts/resumenes-de-prueba.mjs` y `tests/fixtures/resumenes/` (santander.pdf, icbc.pdf, mercado-pago.pdf, sin-texto.pdf, otro-banco.pdf).
- **Qué hace.** Arma con `pdf-lib` un PDF por formato con el mismo orden de secciones y títulos que el real, con comercios y titulares inventados. El de Santander ubica los montos corridos de su fila; el de ICBC dibuja dos veces algunas líneas; el de Mercado Pago usa fechas sin año y un consumo en dólares.
- **Test.** El script corre en el test de T4 y el resultado es el que está versionado (no hay PDFs a mano). `guardas.test.ts` revisa que los PDFs no tengan nombres del grupo.
- **Depende de.** Nada.

### T3. Cuadrar el resumen

- **Archivo.** `src/dominio/resumenes/cuadrar.ts` y su test.
- **Qué hace.** `cuadrar(resumen)` suma las líneas por moneda y las compara con el total de cada moneda. Devuelve `{ ok: true }` o la diferencia por moneda, lista para el mensaje.
- **Test.** C177: con una línea duplicada no cuadra y la diferencia sale exacta ("Las líneas suman $ 867.809,15 y el resumen dice $ 589.996,23"). Regla 2: un consumo en dólares no cambia el total en pesos.
- **Depende de.** T1.

### T4. Sacar el texto del PDF

- **Archivo.** `src/datos/pdf.ts` y su test.
- **Qué hace.** `textoDelPdf(archivo)` abre el PDF con pdf.js (import dinámico, sin `eval`) y devuelve las piezas de texto de cada página en el orden del archivo, descartando las repetidas en el mismo lugar. Un PDF con contraseña o sin texto falla con un error propio.
- **Test.** Con los PDFs de T2: el de ICBC no trae líneas duplicadas, el de Santander deja cada monto después de su consumo, el escaneado da su error, y uno con contraseña también, simulando el aviso de contraseña de pdf.js, porque `pdf-lib` no arma PDFs cifrados (C178).
- **Depende de.** T2.

### T5. Un lector por formato

- **Archivo.** `src/dominio/resumenes/santander.ts`, `icbc.ts`, `mercado-pago.ts`, `reconocer.ts` y sus tests.
- **Qué hace.** Cada lector recibe el texto de T4 y devuelve el resumen neutro: formato, cierre, vencimiento, líneas (sección, fecha, descripción, tarjeta, cuota, monto, moneda) y total por moneda. No lee nombre, documento, domicilio ni números de cuenta. `reconocer` prueba los tres y devuelve el que corresponde, o "no reconocido".
- **Test.** Con el texto de cada PDF de T2: las líneas, las fechas, las cuotas y los totales salen bien, y `cuadrar` da ok. En Mercado Pago el total sale del bloque "Consolidado". C180: el resultado no tiene ningún campo con el titular, y el nombre inventado no aparece en ningún texto del resumen. C178: `otro-banco.pdf` da "no reconocido". C185: el de Santander con una tarjeta adicional agrupa por tarjeta.
- **Depende de.** T1, T3 y T4.

### T6. Las tablas y la función de guardado

- **Archivo.** `supabase/migrations/AAAAMMDDhhmmss_resumen_de_tarjeta.sql` y `tests/base/resumen-de-tarjeta.test.ts`.
- **Qué hace.**
  - `tarjeta` (dueño, nombre), `resumen_tarjeta` (tarjeta, formato, cierre, vencimiento, `unique (tarjeta_id, fecha_cierre)`), `resumen_tarjeta_total` (resumen, moneda, total con signo) y `resumen_tarjeta_linea` (resumen, orden, sección, fecha, descripción, tarjeta, cuota, monto con signo y hasta 2 decimales, moneda). Autoría y RLS en las cuatro.
  - `gasto.resumen_tarjeta_id`, que se borra con el resumen, y `unique (resumen_tarjeta_id, moneda)`.
  - `guardar_resumen_tarjeta(tarjeta, categoria, resumen jsonb)`: vuelve a cuadrar por moneda, guarda todo y crea un gasto por moneda con total mayor que cero, con fecha de vencimiento. Todo o nada. Errores `LH008` (no cuadra) y `LH009` (ya cargado).
  - Trigger sobre `gasto`: con resumen, no cambian monto, moneda ni fecha, y no se borra suelto.
- **Test.** C176: un resumen en pesos y dólares deja dos gastos con el total exacto y el vencimiento. C177: uno que no cuadra se rechaza y no deja nada. C179: el mismo cierre dos veces da `LH009`. C181: sin dueño la tarjeta no existe, y el gasto queda sin persona. C188: borrar el resumen borra líneas, totales y gastos. C189: editar el monto del gasto falla; la categoría y la persona sí cambian. Regla 4: `operacion` no acepta una tarjeta. Total en cero: no crea gasto. RLS: alguien que no es miembro no lee nada.
- **Depende de.** Nada.

### T7. Repositorio y tipos

- **Archivo.** `src/datos/tipos-base.ts` (con `npm run db:tipos`), `repositorio.ts`, `errores.ts` y `tests/interfaz/repositorio-falso.ts`.
- **Qué hace.** `guardarResumenDeTarjeta(tarjetaId, categoriaId, resumen)` y `lineasDelResumen(id)`. `LH008` y `LH009` con su mensaje. El repositorio falso hace lo mismo que la base, cuadre incluido.
- **Test.** Los mensajes de `LH008` y `LH009` en `errores.test.ts`. El falso rechaza lo mismo que la base (mismo caso de T6).
- **Depende de.** T6.

### T8. Tarjetas en Cuentas

- **Archivo.** `src/pantallas/cuentas/Cuentas.tsx`, `src/rutas.ts` y `cuentas.test.tsx`.
- **Qué hace.** Debajo de las cuentas, la lista de tarjetas con su dueño, el alta (nombre y dueño, ej. "Visa Santander") y la edición. Una tarjeta con resúmenes no se borra.
- **Test.** C181: no se guarda sin dueño. Una tarjeta con resúmenes muestra por qué no se puede borrar.
- **Depende de.** T7.

### T9. Subir un resumen

- **Archivo.** `src/pantallas/gastos/SubirResumen.tsx`, `src/App.tsx`, `src/rutas.ts` y su test.
- **Qué hace.** `/gastos/resumenes/subir`: elegir tarjeta y categoría, elegir el PDF, ver la vista previa (tarjeta, cierre, vencimiento, cada línea y el total de cada moneda) y confirmar. Si no cuadra, se ve la diferencia y no hay botón de guardar. La categoría viene con la del resumen anterior de esa tarjeta.
- **Test.** C175: la vista previa muestra las líneas y los totales del PDF de prueba. C176: al confirmar, Gastos del mes del vencimiento muestra los dos gastos. C177: un resumen que no cuadra no se puede guardar. C178: "No puedo leer este resumen" con los formatos que sí se leen. C179: el mismo resumen otra vez avisa y enlaza al cargado. C182: la categoría viene elegida.
- **Depende de.** T5 y T7.

### T10. El detalle del resumen y la lista

- **Archivo.** `src/pantallas/gastos/Resumenes.tsx`, `Gastos.tsx` y sus tests.
- **Qué hace.**
  - `/gastos/resumenes`: los resúmenes de cada tarjeta, del más nuevo al más viejo, con vencimiento y totales, y "Subir resumen". En Gastos, un enlace a esta pantalla.
  - `/gastos/resumenes/:id`: tarjeta, vencimiento, total y líneas de cada moneda, agrupadas por tarjeta, ordenadas por fecha, con "cuota 2 de 12". El saldo anterior y el pago no se muestran si se cancelan entre sí. "Borrar resumen", con confirmación.
  - En `EditarGasto`, un gasto de resumen muestra el detalle de su moneda y deja cambiar solo la categoría y la persona.
- **Test.** C183: tocar el gasto muestra las líneas de su moneda y suman el total. C184: con el anterior pagado no se ven el saldo ni el pago; con algo impago, sí. C185: dos tarjetas, dos grupos con su subtotal. C186: orden por fecha y "cuota 2 de 12". C187: el gráfico de Gastos y el Resumen del mes cuentan el gasto en el mes del vencimiento. C188: borrar desde el detalle saca los gastos del mes. C189: el monto y la fecha no se editan, y se lee que vienen del resumen.
- **Depende de.** T9.

### T11. Estilos, guía visual y documentos

- **Archivo.** `src/estilos/componentes.css`, `DESIGN.md`, `PRD.md`, `docs/modelo-de-datos.md` y `docs/nginx-ejemplo.conf`.
- **Qué hace.** Estilos de la vista previa y del detalle, sin desplazamiento de costado en 360 px. En el PRD, la sección 7 y el glosario como dice la spec. En el modelo de datos, las tablas nuevas y la trampa de los PDFs (texto corrido y duplicado). En Nginx, `worker-src 'self'` explícito si hace falta para el worker de pdf.js.
- **Test.** **Solo navegador** (`verify-after-changes`): subir los tres resúmenes reales en la copia de desarrollo, ver que cuadran y que el detalle se lee en el celular. Los PDFs reales no se versionan. La suite completa sigue en verde.
- **Depende de.** T10.

### T12. El gasto de un resumen avisa del de la otra moneda

Agregada el 2026-12-15, con C192.

- **Archivo.** `src/pantallas/gastos/Gastos.tsx` y `resumenes.test.tsx`.
- **Qué hace.** En el gasto de un resumen, busca entre los gastos del mes del vencimiento los del mismo resumen en otra moneda (todos llevan la fecha de vencimiento), y por cada uno dice "Este resumen también tiene US$ 1,99 en otro gasto", con enlace a ese gasto. Sin otro gasto no dice nada: el resumen entero sigue en "Ver el resumen".
- **Test.** C192: desde el gasto en pesos se lee el monto en dólares y el enlace lleva al gasto en dólares, y desde el de dólares, al revés. Con un resumen sin dólares no aparece.
- **Depende de.** T10.

### T13. La categoría viene elegida también en una tarjeta sin resúmenes

Agregada el 2026-12-15, con C182 ampliado.

- **Archivo.** `src/pantallas/gastos/SubirResumen.tsx` y `subir-resumen.test.tsx`.
- **Qué hace.** Con `resumen_tarjeta_total` se sabe qué resúmenes dejaron gasto (un total mayor que cero en alguna moneda). La categoría sale, en este orden, de la elegida a mano con esa tarjeta, del último resumen con gasto de esa tarjeta, de la elegida a mano con otra tarjeta y del último resumen con gasto de cualquier tarjeta. "Último" es por fecha de cierre. La categoría de un resumen es la de su gasto, en el mes del vencimiento.
- **Test.** C182: con un resumen cargado, la pantalla abre con su categoría, también para una tarjeta sin resúmenes. La del resumen de la propia tarjeta gana a la de un resumen más nuevo de otra. Una elegida a mano no se pisa al pasar a una tarjeta sin resúmenes. Un resumen que no dejó gasto no elige nada.
- **Depende de.** T9.

## 8. Cobertura

| Criterio | Tarea | Test |
|---|---|---|
| C175 (P0) | T5, T9 | Lectores con los PDFs de prueba. Vista previa con líneas y totales |
| C176 (P0) | T6, T9 | Dos gastos con el total exacto y el vencimiento, en la base y en la pantalla |
| C177 (P0) | T3, T6, T9 | La diferencia exacta. La base rechaza y no deja nada. Sin botón de guardar |
| C178 (P0) | T4, T5, T9 | Contraseña, sin texto y otro banco dan "No puedo leer este resumen" |
| C179 (P0) | T6, T9 | `LH009` y el aviso con enlace |
| C180 (P0) | T4, T5 | El resumen no tiene datos del titular. El archivo no se guarda: **solo navegador** confirma que no hay pedidos con el PDF (pestaña de red) |
| C181 (P0) | T6, T8 | Tarjeta sin dueño rechazada. Gasto sin persona |
| C182 (P1) | T9, T13 | La categoría viene elegida: la de la tarjeta y, si no tiene, la del último resumen de cualquiera |
| C183 (P0) | T10 | El detalle del gasto suma su total |
| C184 (P0) | T10 | Saldo y pago ocultos si se cancelan, visibles si no |
| C185 (P1) | T5, T10 | Agrupado por tarjeta con subtotal |
| C186 (P1) | T10 | Orden por fecha y "cuota 2 de 12" |
| C187 (P0) | T10 | El gasto cuenta en el mes del vencimiento |
| C188 (P0) | T6, T10 | Borrar el resumen borra todo |
| C189 (P0) | T6, T10 | Monto, moneda y fecha no se editan |
| C192 (P1) | T12 | El gasto de cada moneda enlaza al de la otra, y sin otro gasto no dice nada |
| C190 (P2) | No se construye | Cada línea es una fila propia, así que sumarle una categoría es una columna nueva |
| C191 (P2) | No se construye | Un formato nuevo es un lector nuevo en `src/dominio/resumenes/` que devuelve el resumen neutro |
| Sección 7: texto dibujado dos veces | T4 | El PDF de prueba de ICBC no da líneas duplicadas |
| Sección 7: montos corridos | T4, T5 | El PDF de prueba de Santander asigna cada monto a su consumo |
| Sección 7: fechas sin año | T1, T5 | "21/dic" con cierre en enero |
| Sección 7: total en cero o a favor | T6, T10 | Sin gasto, visible en la lista de resúmenes |
| Sección 7: dólares con percepciones en pesos | T3, T5 | Cada línea en su moneda |
| Sección 7: consumo cargado a mano | No se cubre | La spec lo deja fuera |
