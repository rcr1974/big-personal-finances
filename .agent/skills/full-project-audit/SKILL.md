---
name: full-project-audit
description: Auditoría periódica del proyecto completo (cada 4–5 Specs o antes de un hito/release) para detectar deriva transversal acumulada, duplicación entre módulos, deuda Clean Code, huecos OWASP o desajustes globales en docs/. Funciona en 2 fases (radiografía determinista a 0 tokens + auditoría semántica acotada por focos calientes o bloque) para evitar quemar cuota leyendo los >1.000 archivos de src/ en un solo hilo.
---

# Skill: `full-project-audit` — Auditoría Periódica de Proyecto Completo

Actúa como un **arquitecto/revisor senior en modo hostil y objetivo** para evaluar la salud transversal del repositorio completo (más allá del diff de una sola Spec).

El proyecto supera los 1.000 archivos en `src/` (~1,8M tokens en bruto), por lo que esta skill **NUNCA lee el repositorio entero de golpe**: usa un flujo estricto en **2 fases** para obtener máxima visibilidad con una fracción mínima de cuota.

---

## 0. Reglas estrictas de ejecución y ahorro de cuota

- **Solo lectura:** Durante la auditoría **NO modifiques ningún archivo en `src/`, `e2e/`, `drizzle/` ni `docs/`**. Solo genera el diagnóstico priorizado y el plan de remediación.
- **Archivos inmutables:** Nunca propongas relajar `eslint.config.js`, `tsconfig.json` ni `scripts/check-guardrails.mjs` para ocultar deuda; cualquier ajuste de guardrails requeriría aprobación explícita del usuario.
- **Git prohibido:** Nunca ejecutes `git commit`, `git merge`, `git push`, `git rebase` ni `git reset --hard`.
- **Prohibido ejecutar `pnpm verify`:** No lances la suite completa ni E2E dentro de esta skill; asume que la verificación de verde se ejecuta en local.
- **Prohibido leer archivos generados masivos:** Nunca abras `docs/sample-data/*.backup.json` ni `drizzle/meta/*_snapshot.json`.
- **Presupuesto acotado por sesión:** En la Fase 2 audita **un único bloque o un máximo de ~10–15 archivos hotspot** por conversación, leyendo archivos independientes en paralelo.
- **Separar auditoría y corrección (ahorro crítico de cuota):** Si la auditoría detecta refactors, fixes o actualizaciones de `docs/`, **separa auditoría y corrección en hilos distintos** (abre una nueva conversación pegando solo los hallazgos/plan priorizado) **o ejecuta `/compact` justo después del informe** si decides corregir en la misma conversación, para evitar que cada turno de fix arrastre los 150k+ tokens de lectura previa. Incluye siempre este recordatorio al cerrar el informe.

---

## 1. Fase 1 — Radiografía Determinista Global (0 tokens de lectura fuente)

Ejecuta primero en una sola llamada el preflight global:

```powershell
git branch --show-current; git status --short; node scripts/audit-preflight.mjs --all
```

Esta radiografía ofrece gratis:
- Distribución de archivos y líneas efectivas por capa (`shared`, `domain`, `application`, `infrastructure`, `ui`).
- Ranking completo de **Hotspots en Zona Amarilla/Roja** (producción `> 350` L y tests `> 500` L).
- **Red Flags Deterministas Globales** (`EMPTY_CATCH`, `CONSOLE_LOG`, `ROUTE_NO_USER_ID`, `ROUTE_JSON_WITHOUT_ZOD`, `ROUTE_LOCAL_CATCH`, `REPO_QUERY_NO_USER_ID`, `INTEGRATION_VI_MOCK`, `TEST_ONLY_OR_SKIP`).
- **Inventario real para Doc-Sync** (todas las tablas SQLite en `schema*.ts`, módulos de rutas HTTP y componentes UI compartidos).

---

## 2. Selección del alcance de Fase 2 (evitar barridos masivos)

- **Si el usuario indicó un bloque concreto en su prompt**, ve directo a ese bloque en la Fase 2.
- **Si el usuario pidió una auditoría global sin especificar bloque**, presenta en ~10 líneas el resumen de la Fase 1 y **pregunta qué bloque quiere profundizar ahora** (o recomienda el de mayor riesgo según los hotspots/red flags):
  1. **`hotspots` (Recomendado como primer paso):** Auditar los 8–12 archivos más grandes en Zona Amarilla/Roja + cualquier `Red Flag Determinista` para detectar monolitos acumulados y violaciones de SRP.
  2. **`security-persistence`:** Revisar de forma transversal `src/infrastructure/http/server.ts`, middlewares de seguridad, todas las rutas en `src/infrastructure/http/routes/` (validación Zod, `userId`, `bodyLimit`, errores) y los repositorios Drizzle + `UnitOfWork` (aislamiento BOLA/IDOR y atomicidad).
  3. **`domain-application`:** Revisar servicios puros de `src/domain/services/`, invariantes de entidades (cero coma flotante, inmutabilidad, `Clock`) y casos de uso complejos de `src/application/use-cases/` (ISP, duplicación entre módulos, orquestación pura).
  4. **`ui-duplication`:** Detectar duplicación transversal entre `src/ui/features/*`, recálculos financieros colados en React, componentes candidatos a promover a `src/ui/components/domain/` y cumplimiento de los 4 estados obligatorios.
  5. **`doc-sync-global`:** Contrastar el inventario real del preflight (tablas SQLite, rutas REST, componentes UI compartidos, scripts de `package.json`) contra las secciones correspondientes de `docs/blueprint.md`, `docs/design/design.md`, `docs/architecture.md` y `README.md` mediante búsquedas quirúrgicas (sin leer documentos completos innecesariamente), así como el manual de usuario integrado (`src/ui/features/help/content/sections/` y `calculations/`, `Help-Sync`) frente a las pantallas y calculadoras reales de `src/domain/services/`.

---

## 3. Fase 2 — Checklist de Revisión Profunda (según bloque elegido)

Evalúa el bloque elegido con criterio hostil y basado en evidencia real (`Archivo:Línea`):

- **Arquitectura Hexagonal y Clean Code:**
  - ¿Existen archivos en Zona Amarilla sin justificación de cohesión que deberían dividirse en helpers, hooks o subcomponentes?
  - ¿Hay lógica duplicada entre módulos creados en Specs distintas (p. ej. `analysis` vs `watchlist`, `portfolio` vs `reports`, validadores de backup)?
  - ¿Se mantiene SRP, OCP e ISP en puntos centrales (`di/`, `backup/`, `settings/`)?
- **Seguridad OWASP e Integridad Financiera:**
  - Aislamiento estricto por `userId` en rutas y consultas SQL (API1).
  - Validación Zod en toda entrada externa y ausencia de Mass Assignment (API3).
  - Límites de tamaño, rate-limiting y sanitización de errores sin fugas de SQLite (API4/API8).
  - Aritmética 100% entera en céntimos y atomicidad `UnitOfWork` en mutaciones compuestas.
- **Calidad de Tests (muestreo dirigido):**
  - ¿Los tests de integración de los módulos críticos usan SQLite `:memory:` real con migraciones y prueban rollbacks y caminos de error?
  - ¿Las suites >500 L acumulan setup duplicado que debería extraerse a `fixtures/`?
- **Sincronización Documental (`Doc-Sync` y `Help-Sync`):**
  - ¿Faltan tablas, endpoints, enums o componentes compartidos en `docs/blueprint.md` / `docs/design/design.md`?
  - ¿El manual de usuario integrado (`src/ui/features/help/content/`) refleja todas las pantallas, campos, opciones y fórmulas reales actuales sin deriva?

---

## 4. Formato obligatorio del informe

Entrega tu respuesta con esta estructura concisa y accionable:

1. **Alcance auditado:** Bloque elegido + resumen cuantitativo de la Fase 1 (total archivos, nº hotspots prod/test, nº red flags deterministas).
2. **Estado global de salud:** `SALUDABLE` | `DEUDA CONTROLADA` | `REQUIERE REFACTOR PRIORITARIO`
3. **Hallazgos Críticos (Seguridad / Integridad / Regresiones):** `[Archivo:Línea]` + riesgo real + remediación mínima (o *"Ninguno"*).
4. **Deuda Transversal y Oportunidades de Refactor (priorizadas P1 / P2):** Agrupadas por impacto/esfuerzo (monolitos en Zona Amarilla, duplicación entre módulos, mejoras de tests).
5. **Desfases de `Doc-Sync` Global:** Archivo y sección exacta (o *"Sin cambios necesarios"* / *"No evaluado en este bloque"*).
6. **Plan sugerido de sesiones cortas y control de cuota:**
   - Agrupa las correcciones en mini-lotes seguros (ramas `fix/...`, `refactor/...` o `docs/...` de ≤10–15 archivos cada uno).
   - Recuerda explícitamente al usuario:
     > *"Para ahorrar cuota, te recomiendo **separar auditoría y corrección en hilos distintos** (abre un hilo nuevo pegando solo los hallazgos/lote que quieras atacar) **o ejecutar `/compact` justo ahora antes de corregir en esta misma conversación**, evitando que cada turno de fix arrastre todo el contexto de lectura previa."*
