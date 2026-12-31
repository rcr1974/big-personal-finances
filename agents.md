# AGENTS.md — Guardrails de Ingeniería (Finanzas Personales MVP v1.0)

Este documento define las reglas **no negociables** para cualquier agente de código que trabaje en este repositorio. Antes de planificar o escribir código, consulta **de forma selectiva** solo las secciones pertinentes de `@docs/blueprint.md` (usando su índice inicial), `@docs/design/design.md` (si tocas UI), `@docs/architecture.md` (si hay impacto estructural) y la Spec activa, evitando cargar documentación irrelevante en el contexto.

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

## 5. Metodología de Trabajo (SDD + TDD Estricto + Clean Code)

1. **Alcance estricto por Spec / Sesión y presupuesto de contexto (tokens):**
   - Implementar únicamente el alcance y los casos de uso indicados para la sesión activa (`S01`–`S43` y futuras Specs).
   - Prohibido introducir datos *mock* permanentes o adelantar funcionalidades fuera de alcance (`README.md` sección 3).
   - **Sesiones acotadas al redactar Specs:** toda sesión nueva debe diseñarse para tocar como máximo **~10–18 archivos** y cubrir **1–2 responsabilidades claras** (si una Spec requiere más trabajo, dividir en 4–5 sesiones cortas en lugar de 3 sesiones sobredimensionadas).
   - **Lectura quirúrgica de contexto:** leer únicamente la Spec activa, las secciones concretas de `docs/blueprint.md` / `docs/design/design.md` que aplican a la tarea y únicamente la captura Stitch PNG de la pantalla en curso. **Prohibido** abrir `docs/sample-data/synthetic-5y.backup.json` o `data/synthetic-*.backup.json` dentro del contexto del agente.
   - **Descomposición previa en `/plan`:** antes de escribir código, listar los módulos, hooks y subcomponentes que se crearán garantizando que ninguno supere los límites de Clean Code.
2. **TDD estricto (Red → Green → Refactor) con ejecución acotada:**
   - Escribir siempre el test **primero** (formateadores, dominio, casos de uso, rutas Hono y componentes con lógica).
   - Durante el ciclo **Red → Green → Refactor**, ejecutar únicamente el archivo de test activo (`pnpm test:run <ruta-al-archivo.test.ts>`) para minimizar ruido y consumo de contexto.
   - Verificar que **falla (Red)** por el motivo esperado.
   - Implementar el código **mínimo** para que pase (**Green**) en ese test acotado.
   - **Fase `Refactor` obligatoria (no negociable):** nunca dar una tarea por terminada al llegar a Green si el archivo o la función supera los límites de Clean Code. Extraer helpers puros, validadores por subdominio, custom hooks o subcomponentes manteniendo el test en verde; reservar la suite completa y `pnpm verify` para el cierre de la sesión.
   - Los tests de integración de casos de uso corren siempre contra **SQLite `:memory:` con migraciones Drizzle reales** (prohibido mockear la base de datos en integración).
3. **Clean Code, Principio de Responsabilidad Única (SRP) y cohesión interna (verificados por ESLint):**
   - **Principio de Responsabilidad Única (SRP) en Arquitectura Hexagonal + Clean:** cada módulo, clase, servicio, caso de uso, hook y componente debe tener **una sola razón de cambio**:
     - `domain/`: las entidades solo protegen invariantes de su agregado; los servicios puros resuelven **un único algoritmo o subdominio** (prohibido concentrar validación de múltiples tablas, múltiples parsers o varios cálculos inconexos en un solo servicio); los puertos de repositorio se agrupan por agregado.
     - `application/`: **1 archivo = 1 caso de uso = 1 acción de negocio** (orquestación pura sin reglas de cálculo repetidas ni detalles de Drizzle/Hono); si requiere >3 dependencias, inyectarlas como un único objeto `deps` tipado.
     - `infrastructure/`: 1 repositorio = 1 agregado/tabla; 1 archivo de rutas Hono = 1 recurso REST (solo validación Zod → caso de uso → respuesta HTTP, cero lógica de negocio); composición DI separada por *bounded context*.
     - `ui/`: separación estricta entre **estado/efectos** (custom hooks `use*.ts`), **lógica pura de transformación** (helpers `.ts`) y **presentación** (subcomponentes cohesivos). Prohibido concentrar múltiples pestañas, formularios extensos, lógica de interacción compleja y tablas en una sola función React.
   - **Principios Clean Code y SOLID aplicables (además de SRP y DIP hexagonal):**
     - **OCP (Abierto/Cerrado por composición):** en puntos transversales que crecen con cada Spec (`container`, validadores de backup, builders de demo, parsers), extender añadiendo un módulo registrable en vez de engordar un `if/else` o archivo central.
     - **ISP (Segregación de Interfaces):** inyectar solo los puertos/sub-interfaces que necesita cada caso de uso; prohibido pasar el contenedor completo o un objeto con todos los repositorios.
     - **DRY con criterio (Regla de Tres) + KISS/YAGNI:** evitar duplicar lógica de negocio o UI entre módulos hermanos, pero no crear abstracciones especulativas para requisitos fuera de la Spec activa.
     - **Claridad, inmutabilidad y *Fail Fast*:** usar *early returns* (cláusulas de guarda), constantes con nombre en lugar de *magic numbers/strings*, datos inmutables (`readonly`, sin mutar argumentos en `domain/services/`), nombres que expresen intención, cero código muerto/comentado (comentar solo el *"por qué"* de un invariante, no el *"qué"*) y **prohibido silenciar errores con `catch` vacío** (lanzar siempre `DomainError` tipado).
   - **Modelo pragmático de 2 niveles (verificado por ESLint y `close-spec-audit`):**
     - **Objetivos recomendados por defecto (estándar diario):** archivos prod `≤ 350` L · tests `≤ 500` L · funciones de lógica `≤ 80` L · componentes `.tsx` `≤ 150` L · `complexity ≤ 15` · `max-depth ≤ 4` · `max-params ≤ 4`.
     - **Techos duros en `error` en ESLint (barrera anti-monolito, con `skipBlankLines` y `skipComments`):** archivos prod `500` L · tests `650` L · funciones de lógica `120` L · componentes `.tsx` `220` L · `complexity: 20` · `max-depth: 5` · `max-params: 5`.
     - **Pragmatismo coste/beneficio y regla anti-abuso:** la cohesión prevalece sobre la fragmentación artificial (no trocear un archivo declarativo como `schema.ts`, un contrato Zod cohesivo o una función lineal simple si dividirlo empeora la legibilidad). Sin embargo, el margen entre el objetivo recomendado y el techo duro (**"zona amarilla"**) es un **colchón excepcional, no el nuevo objetivo**: cualquier archivo nuevo que entre en zona amarilla debe justificarse por coste/beneficio y será revisado de forma hostil en `close-spec-audit`. El agente **nunca** puede autoconcederse excepciones al techo duro sin aprobación explícita del usuario en `/plan`.
4. **Jerarquía de verdad ante discrepancias (Cambios evolutivos):**
   - Para el código ya implementado en sesiones anteriores, los **contratos reales en `src/shared/contracts/` y `src/infrastructure/persistence/drizzle/schema.ts`** prevalecen sobre las Specs ya cerradas. Prohibido "deshacer" mejoras existentes para volver a una Spec antigua.
   - Si detectas una contradicción real entre el código existente y `docs/blueprint.md` o la **Spec activa**, **detente y pregúntame en el plan** antes de escribir código.
   - Cualquier cambio transversal en tablas, enums, endpoints o tokens debe actualizar `docs/blueprint.md` / `docs/design/design.md` en el mismo lote de cambios que el código.
5. **Mantenimiento de documentos vivos (`Doc-Sync`), Manual de Usuario (`Help-Sync`) y Auditoría:**
   - **Actualización quirúrgica en el plan:** Si una tarea modifica `schema.ts`, enums, endpoints REST, tokens de diseño o componentes compartidos en `src/ui/components/`, incluye en el `/plan` la actualización mínima necesaria en `docs/blueprint.md`, `docs/design/design.md`, `docs/architecture.md` o `README.md`.
   - **Sincronización del manual de usuario integrado (`Help-Sync`, desde Spec 26):** Si una Spec, mejora o corrección añade o modifica pantallas, pestañas, campos de formulario, opciones relevantes o cualquier calculadora/fórmula de `src/domain/services/`, incluye obligatoriamente en el `/plan` y en la última sesión Frontend la actualización correspondiente en `src/ui/features/help/content/sections/` (y en `src/ui/features/help/content/calculations/` si cambian fórmulas, umbrales o constantes). Si se crea una nueva pantalla/feature, añade su `HelpSectionId` en `src/shared/contracts/help.contract.ts`, su sección completa en el manual y el enlace contextual `<SectionHelpLink />` junto al `<h1>` (validado automáticamente por `help-coverage-guard.test.ts` y revisado en `close-spec-audit` / `full-project-audit`).
   - **Sincronización incremental de datos de prueba (`sample-data`):** Si una Spec o cambio modifica `schema.ts`, `backup.contract.ts`, enums persistidos o reglas/calculadoras de dominio, actualiza de forma incremental `scripts/generate-test-backup-5y.mjs` (o su módulo en `scripts/sample-data/`) y `scripts/validate-test-backup-5y.ts` (solo el bloque nuevo/modificado), regenera `data/synthetic-5y.backup.json` y `docs/sample-data/synthetic-5y.backup.json` con `pnpm run sample-data:generate`, valídalo con `pnpm run sample-data:validate` e indica al usuario el comando si debe re-ejecutarlo.
   - **Inmutabilidad del histórico:** Nunca reescribas ni alteres las Specs ya cerradas (`docs/specs/00..17-*.md` una vez cerradas) ni migraciones SQLite anteriores en `drizzle/`.
   - **Protección de guardrails:** Nunca modifiques `AGENTS.md`, `eslint.config.js` ni `scripts/check-guardrails.mjs` por iniciativa propia; si detectas que una regla necesita ajuste, proponlo en el plan y espera aprobación explícita del usuario.
   - **Auditoría de cierre de Spec:** Antes de fusionar una rama `feat/specXX-*` a `main`, el usuario puede invocar la skill `.agent/skills/close-spec-audit/SKILL.md` en un hilo limpio para auditar calidad TDD, seguridad OWASP semántica, Clean Code/modularidad y sincronización de documentos vivos.
6. **Control de ramas y seguridad en Git:**
   - **Validación obligatoria al inicio:** Antes de proponer cambios en `/plan`, comprueba `git branch --show-current` y `git status --short`.
   - **Protección de `main`:** Nunca edites archivos estando en la rama `main`. Todo cambio debe hacerse en una rama creada desde `main` siguiendo estas convenciones:
     - Desarrollo de Spec: `feat/specXX-nombre` (1 rama por Spec, 1 commit manual por sesión).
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
- Modificar `eslint.config.js`, `tsconfig.json` o `scripts/check-guardrails.mjs` para relajar reglas o techos duros Clean Code en lugar de refactorizar los archivos afectados.
- `parseFloat` dentro de `src/domain/` o `src/shared/formatters/money.ts`.
- Desactivar los middlewares de seguridad OWASP / `sessionAuthMiddleware` o filtrar `err.stack` en respuestas HTTP.

### Comandos obligatorios por fase de la sesión
- **Durante cada ciclo Red → Green → Refactor:** `pnpm test:run <ruta-al-archivo.test.ts>` *(solo el test del archivo en curso; prohibido lanzar `pnpm build` o `pnpm verify` en cada micro-iteración).*
- **Al completar todos los casos de uso de la sesión (antes de revisar):** `pnpm test:run` *(verifica regresiones en toda la suite).*
- **Cobertura bajo demanda (`pnpm test:coverage`):** Solo bajo petición explícita del usuario o en auditorías; no lanzar durante ciclos TDD ni sustituir `pnpm test:run`. Mantener en `vitest.config.ts` el reporter `["text-summary", "json-summary", "html"]` (prohibido cambiar a `text` completo, que vuelca ~870 filas al contexto; el detalle archivo por archivo queda en `coverage/index.html`).
- **Puerta final obligatoria antes de entregar la sesión (`pnpm verify`):**
  - Al terminar la implementación y confirmar en verde los tests acotados de la sesión (`pnpm test:run <rutas-de-esta-sesion>`), **NO ejecutes `pnpm verify` automáticamente**.
  - Lista los archivos creados/modificados y pregunta explícitamente al usuario:
    > *"Tests de la sesión en verde. ¿Quieres ejecutar `pnpm verify` tú en PowerShell para ahorrar tokens o prefieres que lo ejecute yo?"*
  - **Si el usuario elige ejecutarlo en local:** espera su confirmación (si pasa en verde, la sesión queda cerrada para su `git commit`; si falla, corrige únicamente los errores que te pegue y re-valida con tests acotados).
  - **Si el usuario te indica que lo ejecutes tú:** lanza `pnpm verify` (`pnpm guardrails && pnpm lint && pnpm typecheck && pnpm test:run && pnpm build`; a partir de la Spec 11 incluye `pnpm test:e2e`) y corrige cualquier fallo hasta dejarlo en verde.

  *(Ejecuta en secuencia: `pnpm guardrails && pnpm lint && pnpm typecheck && pnpm test:run && pnpm build`. A partir de la Spec 11 incluye también `pnpm test:e2e`).*