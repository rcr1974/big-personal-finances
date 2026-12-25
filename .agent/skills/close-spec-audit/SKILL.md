---
name: close-spec-audit
description: Auditoría final de cierre de Spec antes de fusionar a main. Actúa como revisor hostil para evaluar calidad real de TDD, seguridad OWASP semántica, invariantes hexagonales, Clean Code/modularidad y sincronización quirúrgica de documentos vivos (Doc-Sync). Usar al finalizar la última sesión de una rama feat/specXX-* o tras un cambio relevante antes del merge a main.
---

# Skill: `close-spec-audit` — Auditoría de Cierre de Spec y Doc-Sync

Actúa como un **ingeniero senior revisor (modo hostil y objetivo)** antes de fusionar la rama actual en `main`. Tu trabajo no es felicitar el código, sino detectar huecos que `eslint`, `tsc` y `scripts/check-guardrails.mjs` no pueden ver.

---

## 0. Reglas estrictas de ejecución

- **Solo lectura en código:** Durante esta auditoría **NO modifiques ningún archivo en `src/`, `e2e/` ni `drizzle/`**. Solo reporta hallazgos.
- **Edición en `docs/` bajo aprobación:** Si detectas desfases en documentos vivos, presenta primero el listado exacto de cambios propuestos en el plan y espera aprobación explícita antes de editar `docs/`.
- **Archivos inmutables:** Nunca modifiques `docs/specs/00..17-*.md` (ya cerradas), `AGENTS.md`, `eslint.config.js` ni `scripts/check-guardrails.mjs` (si ves algo mejorable en ellos, menciónalo como propuesta, sin tocarlos).
- **Git prohibido:** Nunca ejecutes `git commit`, `git merge`, `git push`, `git rebase` ni `git reset --hard`.

---

## 1. Recopilación de contexto

Antes de opinar, inspecciona la evidencia real del repositorio:
1. Comprueba `git branch --show-current` y `git status --short`. Si estás en `main`, detente y avisa al usuario.
2. Inspecciona los cambios reales respecto a `main` mediante `git diff main --stat` y revisa los archivos creados/modificados en `src/` y `drizzle/`.
3. Verifica que `pnpm verify` pasa en verde (si no se ha ejecutado recientemente, indícalo o ejecútalo).

---

## 2. Bloque A — Auditoría de Calidad TDD

Revisa todos los archivos `*.test.ts` y `*.test.tsx` tocados en esta rama y comprueba:

1. **Cero tests tautológicos:** ¿Los tests prueban comportamiento real o solo verifican que un mock devuelve lo que el propio test configuró?
2. **Integración real con SQLite:** ¿Todos los tests de integración de casos de uso corren contra SQLite `:memory:` con migraciones Drizzle reales? (Bandera roja si se mockean repositorios en tests de integración).
3. **Caminos de error e invariantes:** ¿Existen tests explícitos para los casos límite de la Spec? (p. ej. `400 VALIDATION_ERROR`, `404 NOT_FOUND`, `409 ZERO_BALANCE_REQUIRED` / `HISTORY_EXISTS`, importes negativos inválidos, fechas fuera de formato).
4. **Atomicidad (`UnitOfWork`):** Si la Spec incluye operaciones compuestas, ¿hay al menos un test que fuerce un fallo real a mitad de la transacción para demostrar que SQLite hace rollback completo?
5. **Tests HTTP:** ¿Los tests de rutas Hono validan el contrato de salida con el esquema Zod real, comprueban errores con `ApiErrorSchema` y reutilizan `test-auth.ts`?

---

## 3. Bloque B — Auditoría Semántica OWASP y Arquitectura Hexagonal

Revisa el código de producción modificado en `src/` buscando fallos que los linters no detectan:

1. **Aislamiento por `userId` (OWASP API1 — BOLA/IDOR):**
   - ¿Todas las rutas nuevas en `src/infrastructure/http/routes/` pasan por `sessionAuthMiddleware` y leen el usuario con `c.get("userId")` (nunca hardcodeando `"local-user"` en rutas ni repositorios)?
   - ¿Todas las consultas `SELECT`, `UPDATE` y `DELETE` en Drizzle incluyen explícitamente el filtro `eq(tabla.userId, userId)`?
2. **Validación de entradas y Mass Assignment (OWASP API3):**
   - ¿Todo `req.json()`, `param` y `query` se valida con esquemas Zod de `src/shared/contracts/` antes de pasar al caso de uso?
   - ¿Hay algún campo sensible o interno que un payload malicioso podría sobrescribir?
3. **Límites y exposición de errores (OWASP API4 / API8):**
   - ¿Los endpoints que reciben payloads grandes respetan el `bodyLimit` esperado (`1 MB` global, `10 MB` solo en `/api/backup/preview` y `/api/backup/import`)?
   - ¿Algún `catch` devuelve `err.message` crudo de SQLite o evita pasar por `error-handler.ts`?
4. **Integridad de dominio y UI:**
   - ¿Se usa exclusivamente `UnitOfWork` (`unitOfWork.run(async (repos) => ...)`) usando solo los `repos` del callback en operaciones compuestas?
   - ¿Hay algún recálculo financiero (sumas, porcentajes, saldos) colado en componentes React (`src/ui/`) en lugar de venir calculado en el DTO?
   - ¿Se ha duplicado algún componente que ya existía en `src/ui/components/` o `src/ui/components/ui/`?

---

## 4. Bloque C — Sincronización de Documentos Vivos (`Doc-Sync`)

Contrasta los cambios reales de `src/shared/contracts/`, `src/infrastructure/persistence/drizzle/schema.ts`, `src/infrastructure/http/routes/` y `src/ui/components/` contra:
- `docs/blueprint.md` (tablas, columnas, enums, endpoints REST, códigos de error, series de gráficas)
- `docs/design/design.md` (tokens, gráficas, mapa de componentes compartidos en `src/ui/components/`)
- `docs/architecture.md` (solo si existe una nueva decisión arquitectónica que justifique un ADR)
- `README.md` (solo si cambian comandos o alcance del MVP)
- `scripts/generate-test-backup-5y.mjs`, `scripts/validate-test-backup-5y.ts` y `docs/sample-data/synthetic-5y.backup.json` (solo si cambian `schema.ts`, `backup.contract.ts`, enums persistidos o calculadoras de dominio; verificar con `pnpm run sample-data:validate`)

Identifica únicamente líneas o tablas desfasadas. Si todo coincide al 100%, indícalo explícitamente como **"Sin cambios necesarios en `docs/`"**.

---

## 5. Bloque D — Auditoría de Clean Code, SRP y Anti-Deriva

Revisa **todos los archivos nuevos y modificados respecto a `main`** (`git diff main --name-only`) en `src/` buscando violaciones del **Principio de Responsabilidad Única (SRP)**, abuso del margen pragmático y monolitos que disparen el consumo de tokens:

1. **Control anti-deriva (Zona Verde vs. Zona Amarilla vs. Techo Duro):**
   - **Cero excepciones no aprobadas:** ¿Se modificó `eslint.config.js` o se añadió algún archivo a `LEGACY_CLEAN_CODE_WARN_FILES` (`eslint.legacy-clean-code.mjs`) para esquivar un techo duro (`500` L prod / `650` L test / `120` L lógica / `220` L `.tsx` / `complexity: 20` / `max-depth: 5` / `max-params: 5`)? (**Hallazgo Crítico — BLOQUEADA**).
   - **Detector de "zona amarilla":** mide las líneas de código de cada archivo nuevo/modificado en la rama y lista todos los que superen los **objetivos recomendados** (`> 350` L prod, `> 500` L test, funciones `> 80` L lógica o `> 150` L `.tsx`, `complexity > 15`).
   - **Regla anti-abuso del pragmatismo:** el margen hasta el techo duro solo se tolera si existe una razón real de cohesión/coste-beneficio (p. ej. archivo declarativo como `schema.ts` o contrato Zod cohesivo). Si un archivo en zona amarilla es un monolito evitable **o si >20 % de los archivos nuevos de la Spec caen en zona amarilla** → **Hallazgo Crítico (`BLOQUEADA`: refactorizar antes de merge)**.
   - **Tendencia de deuda:** si la Spec modificó un archivo listado en `LEGACY_CLEAN_CODE_WARN_FILES`, ¿creció en líneas en lugar de descomponerse o mantenerse acotado?
2. **Principio de Responsabilidad Única (SRP) por capa (Hexagonal + Clean):**
   - `domain/`: ¿Cada servicio puro o entidad tiene una sola razón de cambio (sin mezclar varios algoritmos, parsers o múltiples tablas en una sola clase)?
   - `application/`: ¿Cada archivo corresponde a un único caso de uso de orquestación pura (sin lógica de cálculo duplicada ni >4 parámetros sueltos en el constructor)?
   - `infrastructure/`: ¿Las rutas Hono solo validan con Zod, invocan el caso de uso y devuelven la respuesta HTTP (cero lógica de negocio), y la composición DI sigue modularizada por *bounded context*?
   - `ui/`: ¿Están separados estado/efectos (custom hooks `use*.ts`), transformaciones puras (helpers `.ts`) y vista (subcomponentes presentacionales) en lugar de concentrar pestañas, formularios extensos y tablas en una sola función?
3. **ISP, OCP, claridad y manejo limpio de errores:**
   - **ISP / OCP:** ¿Cada caso de uso recibe solo los puertos que realmente usa (sin pasar el contenedor completo) y las extensiones transversales se componen como módulos en lugar de engordar archivos centrales?
   - **Claridad y *Fail Fast*:** ¿Hay *magic numbers/strings* repetidos, mutación de parámetros en dominio, código muerto/comentado, comentarios redundantes o bloques `catch` vacíos que oculten fallos en lugar de lanzar `DomainError`?
4. **Cohesión en Tests y duplicación (DRY / YAGNI):**
   - ¿Las suites de tests nuevas se mantienen ≤500 líneas y reutilizan builders/fixtures compartidos en lugar de copiar bloques de setup?
   - ¿Se ha duplicado lógica no trivial entre módulos hermanos (p. ej. `analysis` vs `watchlist`) que debería haberse promovido a `src/domain/services/`, `src/shared/` o `src/ui/components/domain/`, o se introdujo sobre-ingeniería innecesaria (YAGNI)?

---

## 6. Formato obligatorio del informe

Entrega tu respuesta con esta estructura concisa:

1. **Veredicto:** `LISTA PARA MERGE` | `REQUIERE DOC-SYNC` | `BLOQUEADA (corregir antes de merge)`
2. **Semáforo Clean Code / Anti-Deriva:** Nº de archivos nuevos/tocados en Zona Verde (`≤ 350` L prod / `≤ 500` L test) vs. Zona Amarilla (`351–500` L prod / `501–650` L test) con justificación o rechazo de cada caso en Zona Amarilla.
3. **Hallazgos Críticos (bloqueantes):** `[Archivo:Línea]` + problema concreto + solución mínima esperada (o *"Ninguno"*).
4. **Hallazgos Medios / Deuda Clean Code (no bloqueantes salvo deriva o incumplimiento de límites):** Lista breve (o *"Ninguno"*).
5. **Propuesta de `Doc-Sync`:** Qué archivo y sección exacta de `docs/` actualizar y por qué (o *"Sin cambios necesarios"*). Pregunta al usuario si aprueba aplicar los cambios en `docs/`.