---
name: close-spec-audit
description: Auditoría final de cierre de Spec antes de fusionar a main. Actúa como revisor hostil para evaluar calidad real de TDD, seguridad OWASP semántica, invariantes hexagonales, Clean Code/modularidad y sincronización quirúrgica de documentos vivos (Doc-Sync), optimizada para bajo consumo de tokens mediante pre-triage determinista. Usar al finalizar la última sesión de una rama feat/specXX-* o tras un cambio relevante antes del merge a main.
---

# Skill: `close-spec-audit` — Auditoría de Cierre de Spec y Doc-Sync

Actúa como un **ingeniero senior revisor (modo hostil y objetivo)** antes de fusionar la rama actual en `main`. Tu trabajo no es felicitar el código, sino detectar huecos semánticos que `eslint`, `tsc` y `scripts/check-guardrails.mjs` no pueden ver, **con disciplina estricta de presupuesto de tokens**.

---

## 0. Reglas estrictas de ejecución y ahorro de cuota

- **Solo lectura en código:** Durante esta auditoría **NO modifiques ningún archivo en `src/`, `e2e/` ni `drizzle/`**. Solo reporta hallazgos.
- **Edición en `docs/` bajo aprobación:** Si detectas desfases en documentos vivos, presenta primero el listado exacto de cambios propuestos y espera aprobación explícita antes de editar `docs/`.
- **Archivos inmutables:** Nunca modifiques `docs/specs/00..17-*.md` (ya cerradas), `AGENTS.md`, `eslint.config.js` ni `scripts/check-guardrails.mjs` (si ves algo mejorable en ellos, menciónalo como propuesta, sin tocarlos).
- **Git prohibido:** Nunca ejecutes `git commit`, `git merge`, `git push`, `git rebase` ni `git reset --hard`.
- **Prohibido ejecutar `pnpm verify`:** No lances `pnpm verify` durante la auditoría (consume turnos y contexto con logs de Vitest/Playwright/Build). Asume que el usuario lo ejecuta en local o recuérdaselo al final.
- **Prohibido leer o volcar archivos generados masivos:** Nunca abras ni incluyas en `git diff` sin filtro `docs/sample-data/*.backup.json` ni `drizzle/meta/*_snapshot.json` (usa siempre exclusiones pathspec `':!docs/sample-data/*.json' ':!drizzle/meta/*_snapshot.json'`).
- **Agrupar lecturas en paralelo:** Lanza las lecturas de archivos independientes en el mismo turno para minimizar el número total de turnos.
- **Separar auditoría y corrección (ahorro crítico de cuota):** Si la auditoría devuelve hallazgos que corregir en código o `docs/`, **separa auditoría y corrección en hilos distintos** (abre una nueva conversación pegando solo los hallazgos del informe) **o ejecuta `/compact` justo después del informe** si decides corregir en la misma conversación, para evitar que cada turno de fix arrastre los 150k+ tokens de lectura previa. Incluye siempre este recordatorio al cerrar el informe si hay hallazgos.

---

## 1. Recopilación determinista y Triage (1 solo comando)

Antes de abrir ningún archivo fuente, ejecuta en una sola llamada:

```powershell
git status --short; node scripts/audit-preflight.mjs --diff main
```

1. Si la rama actual es `main`, **detente y avisa al usuario**.
2. Si el preflight reporta archivos protegidos tocados (`AGENTS.md`, `eslint.config.js`, `tsconfig.json`, `scripts/check-guardrails.mjs`, specs cerradas) o `> 20 %` de archivos nuevos en Zona Amarilla/Roja → márcalo inmediatamente como **Hallazgo Crítico (`BLOQUEADA`)**.
3. **Estrategia obligatoria de lectura por 3 niveles (cubre el 100% de archivos nuevos Y modificados sin releer código antiguo intacto):**
   - **Nivel 1 (lectura completa):** lee los archivos listados en `Nivel 1` del preflight (archivos **nuevos**, archivos **modificados de alto riesgo** como `schema*.ts`, rutas HTTP, repositorios Drizzle, `unit-of-work.ts`, `backup/`, y modificados en Zona Roja o Zona Amarilla con >30 L cambiadas).
   - **Nivel 2 (solo diff con contexto):** para los archivos de `Nivel 2` (modificados relevantes >30 L o en Zona Amarilla con retoques pequeños), revisa su diff real con `git diff -U5 main -- <archivos>`. **Abre el archivo completo únicamente si el diff levanta sospechas** (falta de `userId`, duda de atomicidad o violación de SRP).
   - **Nivel 3 (diff compacto agrupado):** para los archivos de `Nivel 3` (modificados con ≤30 L cambiadas, típicos refactors transversales), inspecciona un diff agrupado con `git diff -U1 main -- <rutas o carpetas>` para confirmar que son cambios mecánicos limpios sin abrir esos archivos enteros.

---

## 2. Bloque A — Auditoría de Calidad TDD

Evalúa los tests de **Nivel 1** (nuevos) y los diffs de tests de **Nivel 2/3** junto con las `Red Flags Deterministas` del preflight:

1. **Cero tests tautológicos:** ¿Los tests prueban comportamiento real o solo verifican que un mock devuelve lo que el propio test configuró?
2. **Integración real con SQLite:** ¿Todos los tests de integración de casos de uso corren contra SQLite `:memory:` con migraciones Drizzle reales? (Bandera roja si aparece `INTEGRATION_VI_MOCK` o repositorios mockeados).
3. **Caminos de error e invariantes:** ¿Existen tests explícitos para los casos límite de la Spec? (`400 VALIDATION_ERROR`, `404 NOT_FOUND`, `409 ZERO_BALANCE_REQUIRED` / `HISTORY_EXISTS`, importes negativos inválidos, fechas fuera de formato).
4. **Atomicidad (`UnitOfWork`):** Si la Spec incluye operaciones compuestas, ¿hay al menos un test que fuerce un fallo real a mitad de la transacción para demostrar que SQLite hace rollback completo?
5. **Tests HTTP:** ¿Los tests de rutas Hono validan el contrato de salida con el esquema Zod real, comprueban errores con `ApiErrorSchema` y reutilizan `test-auth.ts`?

---

## 3. Bloque B — Auditoría Semántica OWASP y Arquitectura Hexagonal

Evalúa los archivos de producción de **Nivel 1** y los diffs de **Nivel 2/3** buscando fallos que los linters no detectan:

1. **Aislamiento por `userId` (OWASP API1 — BOLA/IDOR):**
   - ¿Todas las rutas nuevas o modificadas en `src/infrastructure/http/routes/` operan bajo `sessionAuthMiddleware` y leen el usuario con `c.get("userId")` (nunca hardcodeando `"local-user"`)?
   - ¿Todas las consultas `SELECT`, `UPDATE` y `DELETE` nuevas/modificadas en Drizzle incluyen explícitamente `eq(tabla.userId, userId)`?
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

## 4. Bloque C — Sincronización Quirúrgica de Documentos Vivos (`Doc-Sync`) y Manual Integrado (`Help-Sync`)

Usa las secciones `## Doc-Sync Triggers` y `## Help-Sync Triggers` del preflight. **No leas los archivos de `docs/` completos**: busca únicamente los encabezados y secciones concretas afectadas mediante búsqueda de texto (`Select-String`) o lectura acotada por rango de líneas:

- `docs/blueprint.md` (solo si cambiaron `schema*.ts`, enums, contratos o rutas HTTP: tablas, columnas, endpoints REST, códigos de error, series de gráficas).
- `docs/design/design.md` (solo si cambiaron tokens, gráficas o componentes compartidos en `src/ui/components/`).
- `docs/architecture.md` (solo si existe una nueva decisión arquitectónica que justifique un ADR).
- `README.md` (solo si cambian comandos o alcance del MVP).
- `scripts/generate-test-backup-5y.mjs` y `scripts/validate-test-backup-5y.ts` (solo si cambiaron `schema*.ts`, `backup*.contract.ts`, enums persistidos o calculadoras de dominio; **sin abrir `synthetic-5y.backup.json`**).
- **Manual de usuario integrado (`Help-Sync`, desde Spec 26):** si la rama añadió o modificó pantallas/pestañas/campos en `src/ui/features/*` (distintos de `help`), rutas en `src/ui/App.tsx` o calculadoras/umbrales en `src/domain/services/*`, comprueba que `src/ui/features/help/content/sections/` y/o `src/ui/features/help/content/calculations/` fueron actualizados (y que toda pantalla nueva incluye `<SectionHelpLink />`). Si faltan cambios funcionales o matemáticos relevantes en el manual → marca **`REQUIERE DOC-SYNC`** indicando exactamente qué archivo de `help/content/` actualizar.

Si no hubo triggers o todo coincide al 100%, indícalo explícitamente como **"Sin cambios necesarios en `docs/` ni en el manual integrado"** .

---

## 5. Bloque D — Auditoría de Clean Code, SRP y Anti-Deriva

Parte directamente del **Semáforo Clean Code** ya calculado por `audit-preflight.mjs` (no re-cuentes líneas manualmente):

1. **Control anti-deriva (Zona Verde vs. Zona Amarilla vs. Techo Duro):**
   - **Cero excepciones no aprobadas:** ¿Se tocó `eslint.config.js` para relajar techos duros (`500` L prod / `650` L test / `120` L lógica / `220` L `.tsx` / `complexity: 20` / `max-depth: 5` / `max-params: 5`)? (**Hallazgo Crítico — BLOQUEADA**).
   - **Justificación de Zona Amarilla:** revisa cada archivo nuevo o sustancialmente modificado que caiga en Zona Amarilla (`351–500` L prod / `501–650` L test). Solo se tolera si existe una razón real de cohesión/coste-beneficio (p. ej. `schema.ts` declarativo o contrato Zod cohesivo). Si es un monolito evitable **o si >20 % de los archivos nuevos caen en Zona Amarilla** → **Hallazgo Crítico (`BLOQUEADA`)**.
2. **Principio de Responsabilidad Única (SRP) por capa (Hexagonal + Clean):**
   - `domain/`: ¿Cada servicio puro o entidad tiene una sola razón de cambio (sin mezclar varios algoritmos, parsers o múltiples tablas)?
   - `application/`: ¿Cada archivo corresponde a un único caso de uso de orquestación pura (sin lógica de cálculo duplicada ni >4 parámetros sueltos)?
   - `infrastructure/`: ¿Las rutas Hono solo validan con Zod, invocan el caso de uso y devuelven la respuesta HTTP, y el DI sigue modularizado por *bounded context*?
   - `ui/`: ¿Están separados estado/efectos (`use*.ts`), transformaciones puras (helpers `.ts`) y vista (subcomponentes presentacionales)?
3. **ISP, OCP, claridad y manejo limpio de errores:**
   - ¿Cada caso de uso recibe solo los puertos que usa (ISP) y las extensiones transversales se componen como módulos (OCP)?
   - ¿Hay *magic numbers/strings* repetidos, mutación de parámetros en dominio, código muerto/comentado o bloques `catch` vacíos?
4. **Cohesión en Tests y duplicación (DRY / YAGNI):**
   - ¿Las suites nuevas reutilizan builders/fixtures compartidos en lugar de copiar bloques de setup?
   - ¿Se duplicó lógica no trivial entre módulos hermanos que debería haberse promovido a `src/domain/services/`, `src/shared/` o `src/ui/components/domain/`?

---

## 6. Formato obligatorio del informe

Entrega tu respuesta con esta estructura concisa:

1. **Veredicto:** `LISTA PARA MERGE` | `REQUIERE DOC-SYNC` | `BLOQUEADA (corregir antes de merge)`
2. **Semáforo Clean Code / Anti-Deriva:** Datos del preflight — Nº de archivos en Zona Verde vs. Zona Amarilla/Roja (y % de nuevos en Zona Amarilla) con justificación o rechazo de cada caso relevante.
3. **Hallazgos Críticos (bloqueantes):** `[Archivo:Línea]` + problema concreto + solución mínima esperada (o *"Ninguno"*).
4. **Hallazgos Medios / Deuda Clean Code (no bloqueantes salvo deriva):** Lista breve (o *"Ninguno"*).
5. **Propuesta de `Doc-Sync`:** Qué archivo y sección exacta de `docs/` actualizar y por qué (o *"Sin cambios necesarios"*).
6. **Siguiente paso recomendado (control de cuota):**
   - Si el veredicto es `LISTA PARA MERGE`, recuerda confirmar `pnpm verify` en local antes del merge.
   - Si hay hallazgos de código o `Doc-Sync` por aplicar, indica explícitamente al usuario:
     > *"Para ahorrar cuota, te recomiendo **separar auditoría y corrección en hilos distintos** (abre un hilo nuevo pegando solo los hallazgos de arriba) **o ejecutar `/compact` justo ahora antes de corregir en esta misma conversación**, evitando que cada turno de fix arrastre todo el contexto de lectura previa."*
