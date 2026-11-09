# website — Plan de infraestructura y arquitectura

Proyecto personal de aprendizaje: portfolio + generador de CVs, con todo el stack montado por nosotros
(front, back, BD, proxy, CI/CD, backups), con herramientas open source y coste ~0 €.

> Última revisión: 2026-11-09. Muchos datos (límites de Oracle, políticas de is-a.dev, versiones) vienen de
> fuentes de terceros y cambian rápido: **verifica en la fuente oficial antes de ejecutar cada paso**.
> Marcamos con ⚠️ lo que no está confirmado.

---

## 0. Decisiones tomadas

| Tema | Decisión |
|---|---|
| Hosting | **Oracle Cloud Always Free** (VM ARM Ampere A1). Plan B: GCP e2-micro o un VPS barato |
| Dominio | **`<nombre>.is-a.dev`** (subdominio gratis vía PR a GitHub) |
| Región Oracle | **US East (Ashburn), identificador OCI `us-ashburn-1`**. Debe ser la home region al registrarse (no se puede cambiar). No es una región de AWS: `us-east-1` es nomenclatura de AWS |
| Frontend | **Angular** como **SPA** (sin SSR), standalone, signals, zoneless |
| Ruta `/cv` | Ruta del front que **envía un JSON a la API** para generar el CV. Más adelante se le añade encima un formulario con validación |
| Motor de render del PDF | **pdfmake en el backend** (librería Node, sin navegador). Se prueba con un spike antes de darlo por bueno (sección 4.3) |
| Imágenes del CV | **Base64 dentro del JSON**, máximo **2 MB por imagen** |
| Acceso a `/cv` | **Público**: cualquiera que entre puede generar un CV, sin login. Implica protección anti-abuso (sección 4.4) |
| Backend | **Node + TypeScript con Fastify 5** (decidido 2026-11-09; encaja con pdfmake y valida contra el OpenAPI) |
| BD | **PostgreSQL** |
| Proxy / HTTPS | **Caddy** (certificados Let's Encrypt automáticos) |
| Despliegue | **Docker Compose** sobre una VM Linux |
| Funcionalidad estrella | Generador de CVs a partir de datos e imágenes aportados por el usuario (sección 4) |

## 1. Arquitectura objetivo

```
Usuario ─► DNS (<nombre>.is-a.dev, registro A) ─► IP pública de la VM Oracle
                                                      │
                                   Caddy :80/:443 (HTTPS automático)
                                    ├─ /           → Angular SPA estática (incluye la ruta /cv)
                                    └─ /api/*      → Backend (Node/TS, por confirmar); p. ej. POST /api/cv recibe el JSON
                                                      │
                          red Docker interna (sin puertos publicados)
                                    ├─ Backend ─► PostgreSQL
                                    └─ Backend ─► Generación del PDF con pdfmake (en el propio proceso)
Extras: backups (restic), monitorización (Uptime Kuma), CI/CD (GitHub Actions + GHCR)
```

Front y API salen del mismo origen (`/` y `/api`), así que no hay CORS.

## 2. Orden de ejecución

El orden no es el de las fases por número, porque el PR de is-a.dev **exige un preview de la web** y
Let's Encrypt **exige que el DNS ya resuelva**. Secuencia práctica:

1. Fase 0 (local) y Fase 1 (cuenta Oracle) — pueden hacerse en paralelo.
2. Fase 2: crear VM y asegurarla.
3. Fase 3: Caddy con una página placeholder, usando un hostname temporal tipo `1-2-3-4.sslip.io` (ver Fase 4).
4. Fase 4: PR a is-a.dev con ese placeholder como preview.
5. Fases 5-9: BD, front, back, CV, CI/CD, operación.

## 3. Fases

### Fase 0 · Preparación local
- [x] Monorepo: `/frontend`, `/backend`, `/infra`, `/docs` (carpetas creadas, con `.gitignore` base).
- [x] Herramientas instaladas (2026-11-09): Git 2.56, Docker 29.8 (Docker Desktop), Node 26.13.0 LTS y npm 11.20,
      Angular CLI 22.2.6. Nota: `node`/`ng` no estaban en el PATH de las terminales ya abiertas; abrir una nueva.
- [x] Clave SSH generada (`~/.ssh/id_ed25519`, comentario `website`). La clave **pública** es la que se pega en Oracle;
      la privada no sale de tu equipo y no se sube al repo.
- [x] Cuenta de GitHub lista (necesaria para is-a.dev y para GHCR/Actions). GitHub CLI 2.103 instalado y con sesión
      (cuenta `LeandroVP`). Repo **privado** <https://github.com/LeandroVP/website>, con `origin` configurado.

### Fase 1 · Alta en Oracle Cloud (sí, hay que darse de alta)
Requisitos: email, teléfono para SMS y **tarjeta de crédito** (Oracle indica que normalmente solo se usa para
verificación y no se cobra salvo que se haga upgrade). Una cuenta por email/teléfono/tarjeta.
Las tarjetas virtuales (Revolut, Privacy…) y a veces las de débito/prepago suelen rechazarse ⚠️ (anécdotas, no política oficial).

- [ ] Ir a <https://signup.oraclecloud.com> y completar el formulario (captcha, SMS, verificación de tarjeta).
      Puede aparecer una retención temporal pequeña que se libera sola.
- [ ] **Home region: US East (Ashburn) (`us-ashburn-1`)**. No se puede cambiar después y los recursos Always Free
      de cómputo solo se crean ahí. Se cita como la región con capacidad ARM más fiable ⚠️ (opinión de la comunidad).
      Comprueba que aparece como opción en el desplegable de registro.
- [ ] Activar MFA en la cuenta.
- [ ] Crear un **budget/alerta de coste** (Billing → Budgets) a 1 € para enterarte de cualquier cargo.
- [ ] Comprobar en la consola los límites actuales. Según varias fuentes el Always Free A1 pasó de
      4 OCPU/24 GB a **2 OCPU/12 GB** (1.500 OCPU-h y 9.000 GB-h/mes) ⚠️ fecha de entrada en vigor discordante
      (jun–ago 2026). Referencia oficial: <https://docs.oracle.com/en-us/iaas/Content/FreeTier/resourceref.htm>.

### Fase 2 · VM y hardening
- [ ] Crear instancia `VM.Standard.A1.Flex`, **2 OCPU / 12 GB** (no pasarse del límite), Ubuntu LTS arm64,
      disco de arranque 50-100 GB (el total gratis son 200 GB), pegar la clave pública SSH.
- [ ] Si sale **"Out of capacity"**: reintentar en otra hora/AD, o valorar el upgrade a *Pay As You Go*
      (se menciona como vía para mejor capacidad, manteniéndose dentro de los límites gratis ⚠️ sin confirmar;
      con el budget de 1 € activo).
- [ ] Reservar la IP pública (para que no cambie) y apuntarla.
- [ ] En la **VCN → Security List**: abrir TCP 22 (idealmente solo desde tu IP), 80 y 443.
- [ ] En la VM: usuario no root, `PasswordAuthentication no`, `ufw` (22/80/443), `fail2ban`,
      `unattended-upgrades`. Ojo: las imágenes de Oracle traen reglas `iptables` propias que también bloquean 80/443.
- [ ] Instalar Docker Engine + plugin Compose.
- [ ] Mantener algo de carga para no ser candidato a **reclamación por inactividad** (umbral ~15-20 % de
      CPU/red/memoria según la fuente ⚠️): Uptime Kuma y el propio backend ayudan; si no, un cron ligero.
- [ ] Snapshot/backup del volumen de arranque tras dejarlo configurado.

### Fase 3 · Caddy + placeholder
- [x] `infra/docker-compose.yml` con Caddy y un `Caddyfile` con fallback de SPA y cabeceras de seguridad básicas
      (ahora sirve el build de Angular; ver Fase 7). La dirección sale de `SITE_ADDRESS` (`infra/.env.example`; por defecto `:80`,
      HTTP). Probado en local con Docker: `/` y `/cv` devuelven 200.
- [ ] Probar HTTPS con `https://<IP-con-guiones>.sslip.io` (sslip.io resuelve esa IP; Caddy obtiene el
      certificado automáticamente). ⚠️ servicio de terceros, solo para el arranque.

### Fase 4 · Subdominio is-a.dev
Docs: <https://docs.is-a.dev/> · FAQ: <https://docs.is-a.dev/faq/> · Estructura: <https://docs.is-a.dev/domain-structure/>

- [ ] Leer FAQ y términos. Reglas relevantes: el subdominio raíz debe relacionarse con desarrollo de software
      (un portfolio de dev encaja); **NS no se concede para self-hosting**, así que usamos registros A/AAAA/CNAME.
- [ ] Elegir nombre: minúsculas, alfanuméricos y guiones; comprobar que `domains/<nombre>.json` no existe en el repo.
- [ ] **Fork** de <https://github.com/is-a-dev/register>.
- [ ] Crear `domains/<nombre>.json`, por ejemplo:
      ```json
      {
        "owner": { "username": "TU_USUARIO_GITHUB", "email": "tu@correo" },
        "records": { "A": ["IP.PUBLICA.DE.LA.VM"] }
      }
      ```
      ⚠️ El esquema exacto (campos de `owner`, uso de `proxied`) **cópialo de los ejemplos del repo/docs**,
      no de aquí. Dejar `proxied` desactivado al principio.
- [ ] Validar el JSON (jsonlint o la validación del propio repo).
- [ ] Abrir el PR con la plantilla del repo, incluyendo **enlace + captura** del placeholder (Fase 3).
- [ ] Esperar revisión y merge; la propagación puede tardar hasta ~24 h.
- [ ] Cuando resuelva: cambiar el `Caddyfile` a `<nombre>.is-a.dev`, recargar y comprobar el certificado.
- [ ] Guardar el dominio como variable (`.env`) para poder cambiarlo si el subdominio desaparece.

> Si en el futuro se quiere Cloudflare Tunnel/DNS propio hará falta un dominio propio (de pago, barato):
> con is-a.dev no se puede delegar el DNS.

### Fase 5 · PostgreSQL
- [x] Contenedor `postgres:17-alpine` en `infra/docker-compose.yml` con volumen persistente, healthcheck y **sin puerto
      publicado** (solo red interna). Probado en local: arranca sano y responde a consultas.
- [x] Usuario/BD dedicados (`website`), contraseña **obligatoria** desde `infra/.env` (fuera de git; plantilla en
      `.env.example`). Más adelante: SOPS o Docker secrets.
- [ ] Elegir herramienta de migraciones según el backend.
- [ ] Script `pg_dump` programado (se completa en Fase 9).

### Fase 6 · Contrato OpenAPI (antes del backend)
- [x] **Borrador v0.1 en [openapi.yaml](openapi.yaml)** (OpenAPI 3.1, valida con Redocly): `POST /api/cv` (JSON → PDF),
      `GET /api/health` y errores en formato RFC 9457. `/cv` es público: `security: []` explícito.
- [x] Esquema JSON del CV (subconjunto de JSON Resume + `template`): `basics`, `work`, `education`, `skills`,
      `languages`, con longitudes máximas en todos los campos. Será la **base de la validación** de la API y del formulario.
- [x] Imágenes como **base64 dentro del JSON** con `contentType` (PNG/JPEG) y `data` (sin prefijo `data:`). Máximo
      **2 MB decodificados** (2.796.204 caracteres base64). De momento solo **una foto** (`basics.photo`); los logos
      por empresa/estudio se pueden añadir después.
- [ ] Revisar el borrador: campos que faltan (proyectos, certificaciones…), plantillas disponibles, y endpoints del portfolio.
- [ ] Confirmar los límites propuestos: petición completa de 3 MB y umbral de rate limiting.
- [x] Backend decidido: **Node + TypeScript + Fastify 5**, en `backend/`. Esqueleto hecho: `GET /api/health`, tests con
      Vitest, `tsc` compila a `dist/` y arranca. (TypeScript 7 y Node 26.)
- [ ] Backend: validar `POST /api/cv` contra el esquema del OpenAPI (400/413/415 en problem+json).
- [ ] Backend: validación real de la imagen (firma PNG/JPEG, 2 MB decodificados).
- [ ] Backend: rate limiting por IP (configurable).
- [ ] Backend: Dockerfile, servicio en compose y `/api/*` en Caddy.
- [ ] Backend: generación del PDF con pdfmake (spike, pendiente).
- [ ] Generar el cliente TypeScript para Angular (`openapi-generator` o `ng-openapi-gen`).

### Fase 7 · Frontend Angular
- [x] **Esqueleto creado en `frontend/`** (Angular 22.2, CSS, router, tests con Vitest, `--zoneless`, sin SSR). Sin
      `zone.js` en las dependencias; `ng build` y `ng test` pasan. El build sale en `dist/frontend/browser/`.
- [ ] Estado con `signal`/`computed`/`resource` y formularios con Signal Forms al ir construyendo las pantallas.
- [x] **SPA estática** servida por Caddy (decidido, sin SSR). El *fallback* a `index.html` ya está en el `Caddyfile`
      (Fase 3), para que las rutas del router (`/cv`, etc.) funcionen al recargar.
- [ ] Páginas: portfolio público + ruta `/cv`.
- [ ] Ruta `/cv`, primera versión: envía un JSON a `POST /api/cv` y muestra/descarga el resultado.
- [ ] Ruta `/cv`, segunda versión: formulario con validación (Signal Forms) por encima, que construye ese JSON.
- [x] `infra/web.Dockerfile` multi-stage (Node 26 compila → Caddy sirve `dist/frontend/browser`), con `.dockerignore`.
      `docker compose` construye la imagen `caddy`. Probado en local: `/` es Angular, `/cv` hace fallback a la SPA,
      el JS se sirve con gzip. ⚠️ Pendiente: construirla para **arm64** (la VM es ARM) en CI con `buildx` (Fase 8).
- [x] Página de bienvenida de Angular sustituida por un componente `Home` con el placeholder "Próximamente" (carga
      diferida en la ruta `/`), listo para enseñarlo en el PR de is-a.dev. `ng build` y `ng test` pasan.

### Fase 8 · CI/CD
- [ ] GitHub Actions: lint + tests + build de imágenes **multi-arch (amd64 + arm64)** con `docker buildx`
      (la VM es ARM) → publicar en GHCR.
- [ ] Despliegue: SSH a la VM → `docker compose pull && docker compose up -d`.
- [ ] Opcional más adelante, para aprender IaC: OpenTofu (crear la VM) + Ansible (configurarla).

### Fase 9 · Operación
- [ ] **Backups**: `pg_dump` (+ volúmenes con datos persistentes, si los hubiera) → `restic` a almacenamiento externo (p. ej. Backblaze B2,
      tiene un tier gratis pequeño ⚠️ verificar). **Probar una restauración real.** Los backups no pueden vivir solo en Oracle.
- [ ] Monitorización: Uptime Kuma (y opcionalmente Prometheus + Grafana + Loki).
- [ ] Rotación de logs de Docker; vigilar disco.
- [ ] Calendario de actualizaciones (imágenes base, SO, certificados).

## 4. Módulo de generación de CVs

### 4.1 Requisito
El usuario aporta datos estructurados (experiencia, estudios, skills, etc.) e imágenes (foto, logos) y obtiene un
CV en PDF, con posibilidad de elegir plantilla.

Flujo decidido:
1. El generador es una ruta más del front: `/cv`.
2. La ruta envía un **JSON** a nuestra API (`POST /api/cv`), que genera el CV.
3. Después se añade por encima un **formulario con validación** que construye ese JSON.

Ver el CV **dentro de la web** (vista previa) no necesita ningún motor de PDF: lo puede renderizar el propio Angular
con HTML/CSS. El motor de PDF solo es necesario para **generar el fichero PDF en el servidor**.

### 4.2 Librerías Node investigadas

| Opción | Qué es | Encaje |
|---|---|---|
| **Puppeteer / Playwright** | Navegador headless que imprime HTML/CSS a PDF | **Mejor encaje**: un CV es HTML/CSS; plantillas con CSS moderno, fuentes y fidelidad total. Coste: dependencia de Chromium (RAM, imagen Docker grande, ARM). |
| **JSON Resume** (`resumed` / `resume-cli`) | Esquema estándar de CV en JSON + CLI/API para renderizar con temas y exportar PDF (usa Puppeteer) | **Muy buen punto de partida para el modelo de datos** y para tener temas ya hechos. `resumed` es la reimplementación ligera y moderna; `resume-cli` original está archivado (movido al monorepo de jsonresume.org). Algunos temas generan 2 páginas por defecto. |
| **pdfmake** | PDF declarativo desde un objeto JSON; sin navegador | Ligero y sin Chromium; control menos fino del diseño; imágenes OK. Buena alternativa si queremos evitar Chromium. |
| **@react-pdf/renderer** | PDF con componentes React | Solo tiene sentido si el backend usa React; no encaja con Angular. |
| **PDFKit** | API de bajo nivel | Demasiado trabajo para maquetar CVs. |
| **jsPDF** | Pensado para navegador | No es su hábitat en Node. |
| **html-pdf / wkhtmltopdf** | Motores obsoletos | **Evitar.** |

Complementos (de mi conocimiento, ⚠️ no verificados en esta investigación): **Gotenberg** (API HTTP en Docker que envuelve
Chromium, evita meter Chromium en el backend), **sharp** (redimensionar/optimizar imágenes subidas, funciona en ARM),
**Typst** (alternativa moderna de maquetación con bindings a Node).

### 4.3 Motor de render del PDF — decidido: pdfmake (a probar)
Se usa **pdfmake** en el backend: una librería Node que construye el PDF a partir de un objeto declarativo, sin
navegador ni contenedor extra. Playwright/Chromium queda descartado: solo serviría para convertir HTML a PDF en el
servidor, no para ver el CV en la web (eso lo hace Angular con HTML/CSS). Las otras opciones evaluadas fueron la
impresión desde el navegador (opción A) y Chromium headless (opción C).

Plan de prueba: un **spike** con un CV de ejemplo (con foto en base64) para comprobar que pdfmake da una maquetación
aceptable. Si no lo hace, se reevalúa (Chromium como alternativa).

Decisiones que no dependen del motor:
1. **Modelo de datos**: base en el esquema **JSON Resume** + campos propios (imágenes, orden, plantilla elegida). Estándar,
   con validación y temas ya existentes (aunque los temas HTML de JSON Resume no sirven con pdfmake: solo el esquema).
2. **Sin persistencia**: el servicio es *stateless*; recibe el JSON, devuelve el PDF y no guarda nada. Evita almacenar
   datos personales de desconocidos y simplifica los backups.

### 4.4 Puntos a validar pronto (spike en Fase 6-7)
- [ ] Spike de pdfmake: CV de prueba de 1 página con foto, saltos de página y fuentes embebidas.
- [ ] Probar pdfmake en **arm64** en la VM real (es JS puro, pero comprobar dependencias nativas si las hubiera).
- [ ] Validación del JSON contra el esquema del OpenAPI en el servidor (el formulario del front no basta: la API es pública).
- [ ] Imágenes: solo PNG/JPEG, comprobando el **contenido real** (firma del fichero) y no solo la extensión o el
      `data:` declarado, y **máximo 2 MB decodificados** por imagen. Limitar también el número de imágenes por CV.
- [ ] **Protección del endpoint público**: *rate limiting* por IP (en Caddy o en el backend), límite de tamaño total
      de la petición, límite de tiempo y de concurrencia por generación, y valorar un captcha si hay abuso.
- [ ] Privacidad: el CV lleva datos personales; no guardarlos (stateless) y **no loguear el contenido** de las peticiones.

## 5. Riesgos

| Riesgo | Mitigación |
|---|---|
| Oracle cambia el tier gratis, reclama la VM o suspende la cuenta | Todo en Docker + IaC ligera; backups externos; plan B en GCP/VPS |
| Falta de capacidad ARM al crear la VM | Reintentos en otra hora o dominio de disponibilidad (la región ya es fija), valorar PAYG con budget |
| is-a.dev revoca o rechaza el subdominio | Dominio como variable; opción de dominio propio barato |
| pdfmake no da la calidad de maquetación esperada | Spike temprano; si falla, reevaluar Chromium (contenedor aparte, cola, límites) |
| Abuso del endpoint público `/api/cv` (spam, peticiones masivas, imágenes maliciosas) | Rate limiting, límites de tamaño/tiempo, validación estricta del JSON y de las imágenes, captcha si hace falta |
| Pérdida de datos | Backups restic + prueba de restauración |
| Superficie de ataque (SSH, endpoint público, imágenes recibidas) | Hardening de Fase 2, validación de entradas, actualizaciones |

## 6. Decisiones abiertas
- Lenguaje/framework del backend (tras el OpenAPI).
- Nombre del subdominio: **no hace falta todavía**. Se elige al llegar a la Fase 4, cuando haya una VM con un placeholder
  que enseñar en el PR. Hasta entonces se trabaja con la IP o con `sslip.io`.
- Umbrales concretos de *rate limiting* y de tamaño total de la petición (propuesta en el OpenAPI: 3 MB; falta el rate limit).
- ¿Captcha desde el principio o solo si aparece abuso?

Cerradas: región Oracle (`us-ashburn-1`), Angular como SPA, `/cv` como ruta del front que envía un JSON a la API,
motor de PDF = pdfmake (a probar con un spike), imágenes en base64 con máximo 2 MB, generador público.

## 7. Fuentes
- Oracle Always Free: <https://docs.oracle.com/en-us/iaas/Content/FreeTier/resourceref.htm> · <https://docs.oracle.com/iaas/Content/FreeTier/freetier.htm>
- Recorte del tier ARM: <https://infoq.com/news/2026/07/oracle-cloud-free-tier-limits/> · <https://linuxiac.com/oracle-quietly-cuts-free-tier-ampere-a1-resources-in-half/>
- is-a.dev: <https://docs.is-a.dev/faq/> · <https://docs.is-a.dev/domain-structure/> · <https://github.com/is-a-dev/register>
- Cloudflare Tunnel (por si hay dominio propio): <https://flaviocopes.com/cloudflare-tunnel/>
- Librerías PDF: <https://dev.to/handdot/generate-a-pdf-in-js-summary-and-comparison-of-libraries-3k0p> · <https://apitemplate.io/blog/how-to-convert-html-to-pdf-using-node-js/>
- JSON Resume / resumed: <https://npmjs.com/package/resumed-cli> · <https://github.com/jsonresume/resume-cli>
- Angular 22: <https://dev.to/rigole/angular-22-is-here-everything-you-need-to-know-4g3c>
