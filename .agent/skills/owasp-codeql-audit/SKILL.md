---
name: owasp-codeql-audit
description: Auditoría integral de seguridad AppSec y análisis estático estilo GitHub CodeQL (javascript-typescript) sobre todo el repositorio. Cubre OWASP Top 10:2025, OWASP API Security Top 10:2023, OWASP ASVS 5.0 (L1/L2) y las suites de CodeQL (default, security-extended y security-and-quality) en src/, scripts/, e2e/ y configuración, optimizada con triage determinista de sinks para repositorios grandes. Usar para detectar vulnerabilidades reales, anticipar o contrastar alertas de GitHub Code Scanning y planificar remediaciones seguras sin modificar código durante la auditoría.
---

# Skill: `owasp-codeql-audit` — Auditoría Integral OWASP 2025 + ASVS 5.0 + GitHub CodeQL

Actúa como **auditor sénior de seguridad de aplicaciones (AppSec)** y **especialista en análisis estático CodeQL (`javascript-typescript`)**. Audita **todo el repositorio** (`src/`, `scripts/`, `e2e/`, configuración de servidor/build/Vite/Drizzle/pnpm y ficheros rastreados en git), no solo los últimos cambios.

---

## 0. Reglas estrictas de ejecución y ahorro de cuota

- **Modo SOLO LECTURA:** Durante la auditoría **NO modifiques código, configuración ni datos**, no instales paquetes, no lances peticiones contra servicios externos y **no muestres el valor de ningún secreto**.
- **Git prohibido:** Nunca ejecutes `git commit`, `git merge`, `git push`, `git rebase` ni `git reset --hard`.
- **Prohibido ejecutar `pnpm verify`:** Reserva `pnpm verify` para la fase posterior de remediación.
- **Prohibido abrir archivos masivos de datos sintéticos o snapshots:** Nunca abras `docs/sample-data/*.backup.json`, `data/*.backup.json` ni `drizzle/meta/*_snapshot.json`; verifica únicamente su ubicación, `.gitignore` y si pueden exponerse por HTTP/estáticos.
- **Lectura dirigida por evidencia (*triage determinista primero*):** El repositorio supera los 1.000 archivos. Ejecuta siempre la **Fase 0** antes de abrir archivos fuente y agrupa lecturas independientes en paralelo.
- **No inventar ni dar por segura la app:** Si no puedes revisar un bloque o una comprobación (p. ej. `pnpm audit` offline), decláralo explícitamente en *Cobertura y limitaciones*.
- **Separar auditoría y corrección:** Al entregar el informe con hallazgos, recuerda al usuario separar la fase de corrección en lotes cortos con TDD (usando `/compact` o un hilo nuevo con el informe) para no arrastrar todo el contexto de auditoría.

---

## 1. Stack y Modelo de Amenazas del Repositorio

- **Stack real:** TypeScript, Node.js, Hono (`@hono/node-server`), Zod v4, Drizzle ORM, SQLite/libSQL (`@libsql/client`), React 19, React Router v7, Vite, Recharts, `yahoo-finance2`, `write-excel-file`, pnpm.
- **Arquitectura *local-first* con sesión efímera (`cierre_session`, `userId = "local-user"`):** Evalúa las fronteras de confianza reales en lugar de buscar roles multi-tenant inexistentes:
  1. **Web maliciosa en otra pestaña atacando `localhost`:** DNS Rebinding (`Host`), CSRF (`Origin`/`Referer`/`Sec-Fetch-Site` + cabecera `X-Cierre-Client`), abuso de `POST /api/auth/bootstrap`, CORS con credenciales, fuga de cookies o lectura cross-origin.
  2. **Exposición local o en red LAN:** binding accidental en `0.0.0.0` vs `127.0.0.1`, *Path Traversal* en servidor de estáticos (`dist/`), exposición de archivos SQLite (`.db`, `-wal`, `-shm`) o backups, secretos o archivos sensibles rastreados en git.
  3. **Entradas no confiables:** body/query/params/headers HTTP, ficheros de backup JSON/CSV importados por el usuario, y respuestas externas de `yahoo-finance2`.
  4. **Exportación y ejecución local:** *Formula Injection* (CWE-1236) en Excel/CSV (`write-excel-file`), *Command/Path Injection* en `scripts/*.mjs|ts` y `e2e/`, cadena de suministro (`pnpm-lock.yaml`, scripts de instalación).

---

## 2. Fase 0 — Triage Determinista de Superficies y Sinks (0 tokens de lectura ciega)

Antes de auditar archivos uno a uno, ejecuta comandos de solo lectura agrupados para obtener el inventario exacto de:

1. **Rutas y servidor HTTP:** todos los archivos en `src/infrastructure/http/` (server, entry, error-handler, middlewares, rutas) y `scripts/start-prod.mjs`.
2. **Persistencia y SQL:** `src/infrastructure/persistence/drizzle/` + búsqueda de `sql.raw`, `sql.identifier`, `.as(`, ``sql` ``, `.execute(`, `inArray(`, `PRAGMA`.
3. **Sinks peligrosos en `src/`, `scripts/` y `e2e/`:**
   - Proceso/código: `child_process`, `exec`, `execSync`, `spawn`, `eval(`, `new Function`, `vm.`.
   - Sistema de archivos/rutas: `fs.`, `node:fs`, `readFile`, `writeFile`, `createReadStream`, `path.join`, `path.resolve`, `serveStatic`.
   - Regex dinámicas o con backtracking potencial: `new RegExp(`, cuantificadores anidados o anclados al final (`/0+$/`, `/^_+|_+$/g`, `/\.?0+$/`) en validadores/parsers/host checks.
   - Sanitización/escapado incompleto (`js/incomplete-sanitization`): llamadas a `.replace("...", ...)` con primer argumento string literal (incluyendo llamadas multilínea y en `src/ui/`, `scripts/` y `e2e/`), así como escapes parciales de metacaracteres regex (`.replace(/[...]/g, "\\$&")` sin cubrir `/[.*+?^${}()|[\]\\]/g`).
   - Objetos/prototipos/cripto: `JSON.parse`, `Object.assign`, `__proto__`, `constructor`, `Math.random`, `timingSafeEqual`, `createHash`, `randomBytes`, `randomUUID`.
   - Red y externos: `yahoo-finance2`, `fetch(`, `http://`, `https://`, `URL(`, `redirect`.
   - Exportación/cabeceras: `write-excel-file`, `Content-Disposition`, `Content-Type`, `Set-Cookie`, `Access-Control-`.
   - Frontend/DOM: `dangerouslySetInnerHTML`, `innerHTML`, `outerHTML`, `document.write`, `window.open`, `location.href`, `javascript:`, `target="_blank"`, `localStorage`, `sessionStorage`, `postMessage`, `createObjectURL`, `VITE_`, tooltips/formatters de Recharts.
4. **Configuración y git:** `vite.config.ts`, `drizzle.config.ts`, `package.json`, `pnpm-workspace.yaml`, `.gitignore`, archivos sensibles rastreados (`git ls-files` filtrando `.env`, `.db`, `.sqlite`, `.pem`, `.key`, `.json` en `data/`).
5. **Preflight existente (si está disponible):** `node scripts/audit-preflight.mjs --all` para detectar `ROUTE_NO_USER_ID`, `ROUTE_JSON_WITHOUT_ZOD`, `ROUTE_LOCAL_CATCH`, `REPO_QUERY_NO_USER_ID`, `EMPTY_CATCH`, `CONSOLE_LOG`.

Si el usuario ha pegado alertas de CodeQL de GitHub o existe un `.sarif`, incorpóralas desde este punto para verificarlas 1 a 1.

---

## 3. Fase 1 — Mapa de Superficie de Ataque

Construye y documenta un mapa conciso pero completo:
1. **Inventario de rutas HTTP/API y estáticos:** método, path, middlewares efectivos en orden de ejecución (`Host`, `Origin`/CSRF, `sessionAuthMiddleware`, `bodyLimit`, `secureHeaders`/CSP, rate limiting), validación Zod (body/query/params/headers), origen de `userId` (`c.get("userId")`) y rutas exentas.
2. **Datos sensibles:** entidades financieras, tokens/cookies de sesión, backups JSON/CSV/Excel, base de datos SQLite y archivos `-wal`/`-shm`.
3. **Entradas externas e integraciones:** `yahoo-finance2`, importación/exportación de archivos, variables de entorno (servidor y `VITE_*`), argumentos CLI/entorno en `scripts/`.

---

## 4. Fase 2 — Análisis Semántico OWASP (Top 10:2025 + API Top 10:2023 + ASVS 5.0 L1/L2)

Traza cada entrada desde su *source* hasta su *sink* cubriendo sistemáticamente las 10 categorías de **OWASP Top 10:2025**, **OWASP API Security Top 10:2023** y **ASVS 5.0** (mínimo L1; L2 en sesión, validación financiera, integridad y manejo de errores):

- **A01:2025 – Broken Access Control & SSRF:**
  - Rutas sin `sessionAuthMiddleware`, orden incorrecto de middlewares o bypass por normalización de path (`//api`, `..`, `%2e%2e`, sufijos) o método HTTP (`HEAD`/`OPTIONS`).
  - Aislamiento por `userId` en **todas** las consultas SQL (`SELECT`/`UPDATE`/`DELETE`) y casos de uso (API1 BOLA/IDOR).
  - *Path Traversal* en servido de estáticos (`dist/`, `public/`), rutas SQLite y `scripts/`.
  - **SSRF / URL Injection (API7):** parámetros de usuario (tickers, símbolos, consultas, rangos) pasados a `yahoo-finance2` o `fetch()` sin lista blanca estricta ni bloqueo de caracteres de ruta/query/esquema.
- **A02:2025 – Security Misconfiguration (API8):**
  - Binding de red (`127.0.0.1` vs `0.0.0.0`) en desarrollo, producción (`start-prod.mjs`) y Vite (`vite.config.ts`).
  - Validación de `Host` anti DNS Rebinding (¿acepta `localhost.evil.com`, IPv6 `[::1]`, múltiples `Host`, puertos arbitrarios, bypass por regex incompleta?).
  - CORS, `secureHeaders` y **CSP efectiva** (sin `unsafe-inline`/`unsafe-eval` innecesarios, `frame-ancestors`, `object-src`, `base-uri`), cabeceras también en errores y estáticos.
  - Flags de cookies (`HttpOnly`, `SameSite=Strict`, `Path`, `Secure` cuando aplique), sourcemaps en `dist/`, SQLite/WAL/backups expuestos como estáticos o rastreados en git.
- **A03:2025 – Software Supply Chain Failures:**
  - `package.json`, `pnpm-lock.yaml`, `pnpm-workspace.yaml` (política de scripts de instalación `onlyBuiltDependencies`, `ignore-scripts`), rangos de versiones y dependencias con historial conocido de vulnerabilidades en las versiones bloqueadas.
  - Revisión de workflows CI/CD si existen en `.github/`.
- **A04:2025 – Cryptographic Failures:**
  - Generación segura de tokens/IDs (`crypto.randomBytes`/`randomUUID` vs `Math.random()`).
  - Comparación en tiempo constante (`crypto.timingSafeEqual`) comprobando manejo seguro cuando los buffers tienen distinta longitud (sin filtrar longitud ni provocar `RangeError` no controlado).
  - Entropía, caducidad, almacenamiento y no exposición en claro de secretos o tokens de sesión.
- **A05:2025 – Injection:**
  - **SQL:** `sql.raw()`, `sql.identifier()`, `.as()`, ordenación/filtros dinámicos, cláusulas `LIKE` con comodines sin escapar (`%`, `_`), y límite de variables SQLite con `inArray(...)` masivos.
  - **Prototype Pollution:** `__proto__`, `constructor`, `prototype`, indexación dinámica `obj[userKey] = ...`, merges profundos y deserialización de backups JSON.
  - **Frontend / DOM / XSS:** `dangerouslySetInnerHTML`, URLs controladas por usuario (`javascript:`, `data:`, `vbscript:`), Open Redirect en React Router, `target="_blank"` sin `rel="noopener noreferrer"`, tooltips/etiquetas SVG en Recharts, `createObjectURL` con MIME inseguro, secretos en `VITE_*` o datos sensibles en `localStorage`.
  - **Sistema / Datos:** *Command/Shell Injection* en `scripts/` y `e2e/` (`exec`/`spawn` con `shell: true` o interpolación de argumentos/entorno), **ReDoS** en regex de validación/parseo, **CSV/Excel Formula Injection (CWE-1236)** en `write-excel-file` y exportaciones CSV (celdas que empiecen por `=`, `+`, `-`, `@`, `\t`, `\r`), *Header / Content-Disposition Injection* y **Log/CRLF Injection**.
- **A06:2025 – Insecure Design & Lógica Financiera (API4 / API6):**
  - Integridad numérica: importes negativos no permitidos, `NaN`/`Infinity`, desbordamiento por encima de `Number.MAX_SAFE_INTEGER`, uso de coma flotante en cálculos monetarios.
  - Invariantes de negocio: bypass de *Zero-Balance Gate*, borrado con historial (`HistoryExistsError`), pasos saltados, fechas o `YearMonth` imposibles.
  - Concurrencia y atomicidad: condiciones de carrera (TOCTOU), peticiones repetidas o concurrentes en cierre mensual, ventas, importación de backup o reset; uso estricto de `UnitOfWork` (solo `repos` del callback) y activación de `PRAGMA foreign_keys = ON`.
  - **API4 (Unrestricted Resource Consumption):** `bodyLimit` en todas las rutas (incluyendo `multipart`/JSON grandes/profundamente anidados), paginación/rangos de fechas sin límite, ausencia de rate limiting en rutas costosas o de bootstrap, ausencia de timeouts/límites de concurrencia hacia `yahoo-finance2`.
- **A07:2025 – Authentication & Session Failures (API2):**
  - Seguridad de `POST /api/auth/bootstrap`: ¿puede invocarse desde otra pestaña u origen externo?, ¿exige `Origin`/`Sec-Fetch-Site` + `X-Cierre-Client`?, ¿permite fijación o sobreescritura de sesión?
  - Protección CSRF completa en **todas** las mutaciones (`POST`, `PUT`, `PATCH`, `DELETE`), verificación de `Content-Type` y comportamiento si faltan `Origin`/`Referer`.
  - Ciclo de vida de sesión: expiración, rotación/invalidación tras reset/importación si procede.
- **A08:2025 – Software or Data Integrity Failures (API3 / API10):**
  - **Mass Assignment / BOPLA (API3):** esquemas Zod en body/query/params/headers sin validar o que acepten `userId`, `id`, `createdAt` u otros campos internos; exceso de datos expuestos en DTOs de respuesta.
  - Integridad en importación de backups JSON: validación de esquema estricta, límites de tamaño/número de registros, integridad referencial antes de persistir y reemplazo 100% atómico.
  - **API10 (Unsafe Consumption of APIs):** validación estricta con Zod/sanitización de toda respuesta de `yahoo-finance2` (precios negativos/`NaN`, tipos inesperados, tamaños excesivos, errores de red).
- **A09:2025 – Security Logging and Alerting Failures:**
  - Logs que filtren tokens, cookies, stack traces o datos financieros sensibles.
  - Ausencia de registro seguro ante eventos críticos (intentos fallidos de sesión/Host/CSRF, importación destructiva, reset) y protección contra inyección de saltos de línea (CRLF) en logs.
- **A10:2025 – Mishandling of Exceptional Conditions:**
  - Middlewares o validaciones que fallen abierto (*fail-open* en `Host`, `Origin`, auth, parsing).
  - Bloques `catch` vacíos o que silencien fallos de integridad/seguridad.
  - Estados parciales si una operación falla a mitad, promesas no manejadas, y exposición de `err.stack` o mensajes internos de SQLite/libSQL en respuestas HTTP (todo error debe pasar por `error-handler.ts` y cumplir `ApiErrorSchema`).

---

## 5. Fase 3 — Análisis Específico de GitHub CodeQL (`javascript-typescript`)

1. **Verificación 1 a 1 de alertas existentes:** si el usuario aportó alertas de GitHub Code Scanning o un archivo `.sarif`, valida cada alerta contra el código actual.
2. **Simulación sistemática de las suites de CodeQL (`default`, `security-extended`, `security-and-quality`)** sobre `src/`, `scripts/` y `e2e/`, rastreando explícitamente *source → sanitizer reconocido por CodeQL → sink*:
   - **Taint / Inyección:** `js/sql-injection`, `js/path-injection`, `js/zipslip`, `js/command-line-injection`, `js/shell-command-injection-from-environment`, `js/code-injection`, `js/xss`, `js/xss-through-dom`, `js/reflected-xss`, `js/stored-xss`, `js/request-forgery`, `js/client-side-unvalidated-url-redirection`, `js/server-side-unvalidated-url-redirection`, `js/http-to-file-access`, `js/file-access-to-http`.
   - **Regex y sanitización:** `js/redos`, `js/polynomial-redos`, `js/incomplete-sanitization` (escaneando expresamente `.replace("<literal>", ...)` multilínea en `src/`, `src/ui/`, `scripts/` y `e2e/`, además de escapes parciales de regex), `js/incomplete-multi-character-sanitization`, `js/incomplete-hostname-regexp`, `js/incomplete-url-substring-sanitization`, `js/bad-tag-filter`.
   - **Objetos, tipos y HTTP:** `js/prototype-pollution`, `js/prototype-polluting-assignment`, `js/prototype-polluting-merge`, `js/type-confusion-through-parameter-tampering`, `js/missing-rate-limiting`, `js/csrf`, `js/cors-misconfiguration-for-credentials`, `js/clear-text-cookie`, `js/insecure-cookie`, `js/stack-trace-exposure`, `js/log-injection`, `js/clear-text-logging`, `js/clear-text-storage-of-sensitive-data`, `js/insecure-randomness`, `js/hardcoded-credentials`, `js/resource-exhaustion`, `js/insecure-temporary-file`.
   - **Calidad y bugs de seguridad (`security-and-quality`):** `js/tainted-format-string`, `js/loop-bound-injection`, `js/disabling-certificate-validation`, `js/overly-permissive-range`, `js/comparison-between-incompatible-types`, `js/unneeded-defensive-code`, `js/trivial-conditional`.
3. **Clasificación dual obligatoria:** distingue siempre entre:
   - **`Confirmado (Vulnerabilidad)`:** explotable bajo el modelo de amenazas real.
   - **`Confirmado (Alerta CodeQL / Hardening)`:** mitigado en otra capa o de impacto reducido en local, pero dispara (o es muy probable que dispare) una alerta de GitHub CodeQL y conviene corregirlo limpiamente sin supresiones ciegas (`// lgtm` / `codeql` ignore).
   - **`Sospecha (Requiere validación)`:** depende de comportamiento externo, configuración de runtime o dependencia no verificable en modo offline.

---

## 6. Fase 4 — Verificación Adversarial

Antes de emitir el informe:
1. Relee cada archivo afectado, los middlewares globales (`server.ts`, `middleware/*`, `error-handler.ts`), los contratos Zod implicados y los tests existentes para **intentar refutar** cada candidato.
2. Verifica que la severidad asignada no supere el impacto realmente demostrable bajo el modelo de amenazas.
3. Incluye una breve lista de **candidatos descartados** (si eran sospechosos evidentes que resultaron bien mitigados) para demostrar rigor y evitar dudas al lector.

---

## 7. Formato Obligatorio del Informe Final

1. **Resumen ejecutivo y cobertura:** alcance revisado (`src/`, `scripts/`, `e2e/`, configuración) y veredicto global.
2. **Mapa compacto de superficie de ataque (Fase 1):** rutas HTTP/estáticos, middlewares, datos sensibles e integraciones externas.
3. **Tabla resumen ordenada por severidad** (`Crítica`, `Alta`, `Media`, `Baja`, `Informativa/CodeQL`):
   - Columnas: `ID` | `Título` | `Tipo / Estado` (`Confirmado` / `Alerta CodeQL` / `Sospecha`) | `OWASP 2025 / API / ASVS 5.0` | `CWE` | `CodeQL Rule ID` | `Ubicación`.
4. **Detalle por hallazgo:**
   - Clasificación completa (OWASP 2025, API Top 10, ASVS 5.0, CWE, CodeQL Rule ID).
   - Archivo y rango de líneas exacto + evidencia *source → sink*.
   - Escenario de explotación realista (o motivo exacto por el que CodeQL levanta la alerta).
   - Impacto concreto.
   - Corrección mínima recomendada (respetando arquitectura hexagonal y guardrails de `AGENTS.md`, sin `eslint-disable` ni supresiones ciegas).
   - Test automatizado concreto (Vitest / integración Hono) que demuestre el fallo y valide el fix.
5. **Candidatos revisados y descartados** (falsos positivos confirmados como mitigados).
6. **Lo que no se ha podido revisar y por qué** (p. ej. CVEs online con `pnpm audit`/OSV, configuración live en GitHub, bloques pendientes si se auditó por partes).
7. **Plan de remediación sugerido y control de cuota:**
   - Agrupa los hallazgos en mini-lotes seguros (≤10–15 archivos por lote) listos para corregir con TDD en la rama activa.
   - Recuerda explícitamente:
     > *"Para ahorrar cuota, te recomiendo ejecutar `/compact` justo ahora o abrir un hilo nuevo pegando solo los hallazgos/lote que quieras corregir antes de empezar a editar código."*
