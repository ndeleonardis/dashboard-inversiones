# Plan del cambio: moneda por defecto en pesos

> Cambio sobre la v1. Fecha 2026-11-13. Implementa la spec `docs/changes/2026-11-13-moneda-por-defecto/spec.md`.

## 1. Objetivo

Que el alta de gasto y de ingreso arranque con Moneda en Pesos, sin tocar la edición ni la base.

## 2. Contexto del problema

El formulario de alta inicializa `moneda` con cadena vacía, y la validación pide elegirla. Con el valor inicial en `ARS`, la validación deja de disparar por moneda en el alta.

## 3. Spec de referencia

`docs/changes/2026-11-13-moneda-por-defecto/spec.md`.

## 4. Código existente

- **Se toca.** `src/pantallas/gastos/Gastos.tsx` (valor inicial de `NuevoGasto`), `src/pantallas/ingresos/Ingresos.tsx` (valor inicial de `NuevoIngreso`), y los tests `gastos.test.tsx` e `ingresos.test.tsx`.
- **No se toca.** La validación compartida de `movimientos.tsx`, la edición, la base, las semillas y los modelos de datos. La restricción de la tabla sigue pidiendo moneda.

## 5. Stack y arquitectura

| Decisión | Alternativa descartada y por qué |
|---|---|
| **Valor inicial `'ARS'` en el formulario de alta** | Un default en la base. Cambiaría la restricción de la tabla y no hace falta: el alta siempre pasa por el formulario |
| **Constante en el código, no en `moneda.ts`** | Un parámetro de configuración por grupo. La regla 6 pide que nada específico de un grupo viaje en el código, pero pesos como moneda inicial es igual para todas las copias del producto y no pide configuración |

## 6. Tareas

1. **Gasto.** Tests: el campo arranca en Pesos y el gasto se guarda como ARS; se saca la moneda de la lista de campos obligatorios del test de validación. Código: valor inicial `'ARS'` en `NuevoGasto`.
2. **Ingreso.** Tests: el campo arranca en Pesos y el ingreso se guarda como ARS; se saca la moneda de la lista de campos obligatorios del test de validación. Código: valor inicial `'ARS'` en `NuevoIngreso`.
3. **Verificación.** Correr los tests de `src/pantallas/gastos` e `src/pantallas/ingresos`.

## 7. Criterios y tests

| Criterio | Test |
|---|---|
| C60 | `gastos.test.tsx`: "la moneda arranca en pesos al cargar un gasto nuevo" |
| C61 | `ingresos.test.tsx`: "la moneda arranca en pesos al cargar un ingreso nuevo" |
| C62 | Los mismos dos tests, con la aserción de `moneda: 'ARS'` en la base |
| C63 | El test de validación de cada pantalla ya no espera el error de moneda |
| C64 | Sin test nuevo: la edición usa `valoresDeMovimiento`, que toma la moneda del registro. Se cubre con los tests de edición existentes |

## 8. Estado

Implementado y con los tests de gastos e ingresos en verde (16 de 16). Pendiente el commit.
