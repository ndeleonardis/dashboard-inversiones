# Cambio: moneda por defecto en pesos al cargar

> Cambio sobre la spec `docs/specs/2026-10-26-lemonhouse-v1.md`. Fecha 2026-11-13. Solo dice qué cambia.

## 1. Overview

Al cargar un gasto o un ingreso nuevo, el campo Moneda arranca en Pesos. Hoy arranca vacío y obliga a elegir siempre.

## 2. Usuarios objetivo

- **Quien carga movimientos en el día a día.** La mayoría de lo que se anota es en pesos, así que el campo ya viene resuelto.

## 3. Contexto del problema

Cada alta obliga a elegir la moneda aunque casi siempre sea pesos. Es un paso más en una carga que se hace seguido.

## 4. Señales de éxito

- Un gasto o un ingreso en pesos se carga sin tocar el campo Moneda.
- Cambiar a dólares sigue siendo una sola elección.

## 5. Alcance

### Entra

- El alta de gasto y el alta de ingreso arrancan con Moneda en Pesos.

### Queda fuera

| Qué | Motivo |
|---|---|
| Cambiar la moneda de los movimientos ya cargados | No cambia datos existentes. Solo el valor inicial del formulario nuevo |
| Recordar la última moneda usada | Prematuro. Pesos fijo alcanza |
| Cambiar la moneda por defecto de las operaciones o de las posiciones | No se pidió. Son otras pantallas |

## 6. Comportamiento esperado

- **C60 (P2) AGREGA.** DADO que se abre "Nuevo gasto", CUANDO se mira el campo Moneda, ENTONCES dice Pesos.
- **C61 (P2) AGREGA.** DADO que se abre "Nuevo ingreso", CUANDO se mira el campo Moneda, ENTONCES dice Pesos.
- **C62 (P1) AGREGA.** DADO un gasto o un ingreso cargado sin tocar la moneda, CUANDO se guarda, ENTONCES queda en ARS.
- **C63 (P1) CAMBIA.** DADO un alta de gasto o de ingreso, CUANDO se guarda con la moneda vacía, ENTONCES ya no hay error por moneda: el valor inicial la completa. El resto de los errores de validación no cambian.
- **C64 (P0) SIN CAMBIO.** La edición de un movimiento existente muestra y guarda su moneda real, nunca la de por defecto.

## 7. Fuera de alcance de esta versión

- Ninguna guarda nueva en base: la moneda sigue siendo obligatoria en la tabla. Solo cambia el valor que propone el formulario.
