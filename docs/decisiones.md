# Registro de decisiones

Cada entrada explica qué se decidió, por qué, qué otras opciones había y qué preguntaría un entrevistador.

---

## 1. Historial de git limpio, sin datos de la pastelería original

**Fecha:** 2026-12-08 · **Fase:** 0 → 1

**Decisión:** el repositorio empieza con un solo commit, "Punto de partida del proyecto", hecho en una rama huérfana (`git checkout --orphan`) que reemplazó a `main`. Antes de ese commit se quitaron los datos de la pastelería de la que nació el proyecto:

- `.firebaserc`, que apuntaba a su proyecto de Firebase (con él, `npm run publicar` habría desplegado sobre su hosting).
- `firestore.rules`, que tenía los correos de sus cuentas.
- Las cuentas, la contraseña de muestra y las colonias reales de `src/config.ts` y `src/data/sampleOrders.ts`, cambiadas por datos inventados.

La marca (nombre, logo, colores) se queda por ahora: se reemplaza en la Fase 2 con `src/config/brand.ts`.

**Por qué:** es un proyecto nuevo y separado, y es parte de un portafolio público. El historial heredado tenía datos de otra persona y el identificador de un proyecto de Firebase con datos reales. Borrar los archivos en un commit nuevo no basta: el historial los sigue mostrando.

**Otras opciones:**
- *Conservar el historial heredado.* Es más honesto sobre el origen, pero expone los datos de la pastelería original.
- *Commit inicial con el código tal cual.* Más simple, pero los correos y el ID del proyecto quedarían en el primer commit.
- *Reescribir el historial con `git filter-repo`.* Conserva la evolución, pero es más complejo y no aporta nada a este proyecto nuevo.

**Pregunta de entrevista:** *"¿Por qué no basta con borrar un archivo sensible en un commit nuevo?"*
Porque git guarda cada versión: cualquiera puede ver el archivo con `git log` o `git show` en un commit anterior. Hay que reescribir el historial (rama huérfana, `filter-repo`) y hacer `push --force`. Si era un secreto de verdad (una llave o contraseña), además hay que **rotarlo**, porque pudo haberse copiado antes.
