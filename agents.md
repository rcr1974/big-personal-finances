# AGENTS.md — Guardrails de Ingeniería (Finanzas Personales MVP v1.0)

Este documento define las reglas **no negociables** para cualquier agente de código que trabaje en este repositorio. Antes de planificar o escribir código, lee también `@README.md`, `@docs/architecture.md`, `@docs/blueprint.md` y `@docs/design/design.md`.

---

## 1. Estructura de Carpetas Obligatoria (`src/`)

Respetar estrictamente este árbol. Prohibido inventar carpetas raíz paralelas o mezclar responsabilidades entre capas:

```text
src/
├── shared/                      # Transversal compartido (Frontend + Backend)
│   ├── contracts/               # Esquemas Zod y DTOs (Input / Output)
│   └── formatters/              # Utilidades puras (EUR, %, YearMonth)
├── domain/                      # Núcleo de Dominio (100% puro, cero I/O)
│   ├── entities/                # Entidades y tipos de dominio
│   ├── value-objects/           # Money (céntimos enteros), YearMonth
│   ├── errors/                  # DomainError y errores tipados
│   ├── services/                # Calculadoras puras (Balance, Portfolio, Goal, Distribution)
│   └── ports/                   # Interfaces async de repositorios, Clock y UnitOfWork
├── application/                 # Orquestación de Casos de Uso
│   └── use-cases/               # Agrupados por módulo (accounts/, vehicles/, etc.)
├── infrastructure/              # Adaptadores y Configuración
│   ├── persistence/drizzle/     # schema.ts, client.ts, unit-of-work.ts, repositorios
│   ├── http/                    # server.ts, entry.ts, error-handler.ts, middleware/, routes/
│   └── di/                      # container.ts (inyección de dependencias)
└── ui/                          # SPA React (Vite + Tailwind CSS v4)
    ├── api/                     # http-client.ts y hooks TanStack Query
    ├── components/
    │   ├── ui/                  # Nivel 1: primitivos shadcn/ui
    │   ├── domain/              # Nivel 2b: componentes de negocio compartidos entre vistas
    │   └── *.tsx                # Nivel 2a: componentes compartidos puros (MoneyInput, KpiCard...)
    ├── features/                # Nivel 3: pantallas aisladas por módulo
    ├── layout/                  # AppShell
    ├── lib/                     # utils.ts (cn)
    └── styles/                  # globals.css (@theme Tailwind v4)
```

---

## 2. Fronteras Hexagonales y de UI (Verificadas por ESLint)

- `shared` → solo puede importar de `shared`.
- `domain` → solo puede importar de `shared` y `domain` (cero React, cero Hono, cero Drizzle, cero `Date.now()` directo: usar puerto `Clock`).
- `application` → solo puede importar de `shared`, `domain` y `application`.
- `infrastructure` → implementa los puertos de `domain` e invoca casos de uso de `application`.
- `ui` → solo puede importar de `shared` y `ui`. Se comunica con el backend **únicamente vía HTTP (`/api/*`)**.
  - **Prohibido importar entre carpetas hermanas de `src/ui/features/*`**. Si un componente de negocio se usa en dos pantallas, debe promoverse a `src/ui/components/domain/`.
  - `src/ui/components/*.tsx` (Nivel 2a) debe permanecer presentacional (sin importar `src/ui/api/`).

---

## 3. Invariantes Financieros, de Datos y Seguridad

1. **Aritmética en céntimos enteros (`INTEGER`):**
   - Todo importe monetario se almacena, transfiere y calcula en **céntimos enteros** (`*Cents` / `*_cents` / Value Object `Money`).
   - **Prohibido** usar coma flotante (`float`, `parseFloat`, `Number(x) * 100`) para dinero en `domain/`, `application/` y `shared/formatters/`.
2. **Aislamiento por usuario y asincronía:**
   - Todos los puertos de repositorio son `async` (`Promise<...>`).
   - Todas las tablas, consultas SQL y casos de uso filtran explícitamente por `userId` (valor fijo `"local-user"` en local).
3. **Saldos calculados e integridad histórica:**
   - El saldo de una cuenta nunca se sobrescribe: se calcula en cascada histórica en `BalanceCalculator`.
   - **Zero-Balance Gate:** prohibido archivar cuentas o vehículos con saldo/valor distinto de `0,00 €`.
   - Prohibido el borrado físico de entidades con historial (`HistoryExistsError`).
4. **Atomicidad (`UnitOfWork`):**
   - Toda operación compuesta (Venta total, Cierre mensual, Importación JSON, Reset, Demo data, sincronización de valoración) se ejecuta dentro de `unitOfWork.run(async (repos) => ...)` usando exclusivamente los `repos` recibidos en el callback.
5. **Esquema y nomenclatura cerrados:**
   - Prohibido renombrar tablas, columnas, enums o rutas base definidos en `docs/blueprint.md`.
   - Moneda única `EUR` e interfaz 100% en español (`es-ES`).
6. **Seguridad OWASP y sesión local efímera:**
   - Toda ruta `/api/*` (salvo `GET /api/health` y `POST /api/auth/bootstrap`) debe exigir el middleware `sessionAuthMiddleware` (cookie `cierre_session` con flags `HttpOnly; SameSite=Strict` validada con `crypto.timingSafeEqual`) y obtener el usuario desde el contexto de Hono (`c.get("userId")`).
   - Prohibido desactivar `secureHeaders`, `bodyLimit`, la validación de `Host` (anti DNS Rebinding) o la validación de `Origin` + cabecera `X-Cierre-Client: web` (anti CSRF) en mutaciones.
   - Prohibido exponer `err.stack` o mensajes crudos de SQLite en las respuestas HTTP; todo error pasa por `error-handler.ts` cumpliendo `ApiErrorSchema`.

---

## 4. Diseño, Tailwind CSS v4 y Frontend

- **Estilado exclusivo con Tailwind CSS v4** (`@tailwindcss/vite`) y los tokens `@theme` de `docs/design/design.md` en `src/ui/styles/globals.css`. Prohibido crear CSS sueltos por componente o copiar HTML/CSS literal de Google Stitch.
- **Capturas de Google Stitch (`docs/design/screens/*.png`):** son la referencia visual de layout, jerarquía y proporciones.
- **Cero recálculos financieros en React:** la UI solo formatea y pinta DTOs reales usando `formatCentsToEur`, `formatPercent` y la clase `tabular-nums` en toda cifra numérica.
- **Reutilización obligatoria (Just-in-Time):** antes de crear cualquier componente en `src/ui/`, auditar `src/ui/components/` y `src/ui/components/ui/`. No duplicar tablas, tarjetas KPI, tooltips de Recharts, inputs de moneda ni diálogos de confirmación.
- **4 estados obligatorios en cada pantalla:** *Loading* (skeletons), *Empty* (con CTA), *Error de API* (`ApiError.message` + reintentar) y *Validación Zod*.

---

## 5. Metodología de Trabajo (SDD + TDD Estricto)

1. **Alcance estricto por Spec / Sesión:**
   - Implementar únicamente el alcance y los casos de uso indicados para la sesión activa (`S01`–`S31`).
   - Prohibido introducir datos *mock* permanentes o adelantar funcionalidades fuera de alcance (`README.md` sección 3).
2. **TDD estricto (Red → Green → Refactor) con ejecución acotada:**
   - Escribir siempre el test **primero** (formateadores, dominio, casos de uso, rutas Hono y componentes con lógica).
   - Durante el ciclo **Red → Green → Refactor**, ejecutar únicamente el archivo de test activo (`pnpm test:run <ruta-al-archivo.test.ts>`) para minimizar ruido y consumo de contexto.
   - Verificar que **falla (Red)** por el motivo esperado.
   - Implementar el código **mínimo** para que pase (**Green**) en ese test acotado.
   - Refactorizar manteniendo el test en verde; reservar la suite completa y `pnpm verify` para el cierre de la sesión.
   - Los tests de integración de casos de uso corren siempre contra **SQLite `:memory:` con migraciones Drizzle reales** (prohibido mockear la base de datos en integración).
3. **Jerarquía de verdad ante discrepancias (Cambios evolutivos):**
   - Para el código ya implementado en sesiones anteriores, los **contratos reales en `src/shared/contracts/` y `src/infrastructure/persistence/drizzle/schema.ts`** prevalecen sobre las Specs ya cerradas. Prohibido "deshacer" mejoras existentes para volver a una Spec antigua.
   - Si detectas una contradicción real entre el código existente y `docs/blueprint.md` o la **Spec activa**, **detente y pregúntame en el plan** antes de escribir código.
   - Cualquier cambio transversal en tablas, enums, endpoints o tokens debe actualizar `docs/blueprint.md` / `docs/design/design.md` en el mismo lote de cambios que el código.
4. **Mantenimiento de documentos vivos (`Doc-Sync`) y Auditoría:**
   - **Actualización quirúrgica en el plan:** Si una tarea modifica `schema.ts`, enums, endpoints REST, tokens de diseño o componentes compartidos en `src/ui/components/`, incluye en el `/plan` la actualización mínima necesaria en `docs/blueprint.md`, `docs/design/design.md`, `docs/architecture.md` o `README.md`.
   - **Sincronización incremental de datos de prueba (`sample-data`):** Si una Spec o cambio modifica `schema.ts`, `backup.contract.ts`, enums persistidos o reglas/calculadoras de dominio, actualiza de forma incremental `scripts/generate-test-backup-5y.mjs` y `scripts/validate-test-backup-5y.ts` (solo el bloque nuevo/modificado), regenera `data/synthetic-5y.backup.json` y `docs/sample-data/synthetic-5y.backup.json` con `pnpm run sample-data:generate`, valídalo con `pnpm run sample-data:validate` e indica al usuario el comando si debe re-ejecutarlo.
   - **Inmutabilidad del histórico:** Nunca reescribas ni alteres las Specs ya cerradas (`docs/specs/00..13-*.md` una vez cerradas) ni migraciones SQLite anteriores en `drizzle/`.
   - **Protección de guardrails:** Nunca modifiques `AGENTS.md` ni `scripts/check-guardrails.mjs` por iniciativa propia; si detectas que una regla necesita ajuste, proponlo en el plan y espera aprobación explícita del usuario.
   - **Auditoría de cierre de Spec:** Antes de fusionar una rama `feat/specXX-*` a `main` (especialmente en Specs complejas `04`, `06`, `07` y `10`), el usuario puede invocar la skill `.agent/skills/close-spec-audit/SKILL.md` en un hilo limpio para auditar calidad TDD, seguridad OWASP semántica y sincronización de documentos vivos.
5. **Control de ramas y seguridad en Git:**
   - **Validación obligatoria al inicio:** Antes de proponer cambios en `/plan`, comprueba `git branch --show-current` y `git status --short`.
   - **Protección de `main`:** Nunca edites archivos estando en la rama `main`. Todo cambio debe hacerse en una rama creada desde `main` siguiendo estas convenciones:
     - Desarrollo de Spec: `feat/specXX-nombre` (1 rama por Spec, 1 commit manual por sesión `S01`–`S31`).
     - Corrección de errores tras cerrar una Spec: `fix/descripcion-corta`.
     - Pequeñas modificaciones, mejoras o refactors: `refactor/descripcion-corta`, `chore/descripcion-corta` o `feat/descripcion-corta`.
     - Cambios puramente documentales (`Doc-Sync`): `docs/descripcion-corta`.
   - **Si estás en `main`, la rama no corresponde a la tarea o el árbol está sucio:** Detente, avisa al usuario en el plan e indica el comando `git checkout -b ...` adecuado (solo crea la rama tú mismo si el usuario te da aprobación explícita).
   - **Operaciones Git prohibidas para el agente:** Nunca ejecutes `git commit`, `git merge`, `git push`, `git rebase` ni `git reset --hard`. El control de commits, merges a `main` y borrado de ramas pertenece exclusivamente al usuario tras validar `pnpm verify`.

---

## 6. Puerta de Calidad y Verificación Continua

### Patrones estrictamente prohibidos
- `eslint-disable` (en cualquiera de sus formas).
- `@ts-ignore`, `@ts-expect-error`, `as any`, `any` explícito.
- Modificar `eslint.config.js`, `tsconfig.json` o `scripts/check-guardrails.mjs` para relajar reglas.
- `parseFloat` dentro de `src/domain/` o `src/shared/formatters/money.ts`.
- Desactivar los middlewares de seguridad OWASP / `sessionAuthMiddleware` o filtrar `err.stack` en respuestas HTTP.

### Comandos obligatorios por fase de la sesión
- **Durante cada ciclo Red → Green → Refactor:** `pnpm test:run <ruta-al-archivo.test.ts>` *(solo el test del archivo en curso; prohibido lanzar `pnpm build` o `pnpm verify` en cada micro-iteración).*
- **Al completar todos los casos de uso de la sesión (antes de revisar):** `pnpm test:run` *(verifica regresiones en toda la suite).*
- **Puerta final obligatoria antes de entregar la sesión (`pnpm verify`):**
  - Al terminar la implementación y confirmar en verde los tests acotados de la sesión (`pnpm test:run <rutas-de-esta-sesion>`), **NO ejecutes `pnpm verify` automáticamente**.
  - Lista los archivos creados/modificados y pregunta explícitamente al usuario:
    > *"Tests de la sesión en verde. ¿Quieres ejecutar `pnpm verify` tú en PowerShell para ahorrar tokens o prefieres que lo ejecute yo?"*
  - **Si el usuario elige ejecutarlo en local:** espera su confirmación (si pasa en verde, la sesión queda cerrada para su `git commit`; si falla, corrige únicamente los errores que te pegue y re-valida con tests acotados).
  - **Si el usuario te indica que lo ejecutes tú:** lanza `pnpm verify` (`pnpm guardrails && pnpm lint && pnpm typecheck && pnpm test:run && pnpm build`; a partir de la Spec 11 incluye `pnpm test:e2e`) y corrige cualquier fallo hasta dejarlo en verde.

  *(Ejecuta en secuencia: `pnpm guardrails && pnpm lint && pnpm typecheck && pnpm test:run && pnpm build`. A partir de la Spec 11 incluye también `pnpm test:e2e`).*