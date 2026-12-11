# Copiloto Emprendedor

Copiloto de negocios para emprendedores y microemprendedores de Chile: descubrir qué vender, calcular costos y precios, investigar el mercado y generar contenido comercial.

Todo corre en local. IA, búsqueda web, pagos, correo y archivos funcionan en **modo mock**: nada sale del computador.

## Qué incluye (MVP, todo en local)

- Landing one-page animada · registro, ingreso y Google (simulado)
- Onboarding en 2 caminos · Mi emprendimiento con memoria revisable · ideas de negocio
- Productos con foto y materiales · **motor de costos y precios** · simulador de descuentos
- Copiloto (modo mock) con herramientas y acciones por confirmar · contenido comercial · investigación de mercado
- Planes con prueba gratis, checkout y webhooks simulados, renovaciones · panel de administración con métricas

## Estructura

```
apps/web/                 React + Vite + Tailwind 4 + shadcn/ui + motion
services/api-core/        Auth, emprendimiento, productos, costos, memoria, admin   → :3001
services/api-copilot/     Copiloto IA, conversaciones, contenido, mercado         → :3002
services/api-billing/     Planes, checkout, webhooks, suscripciones               → :3003
packages/backend-shared/  BD, http, auth, correo, archivos, auditoría (solo backend)
packages/domain/          negocio, memoria, productos, motor de precios, planes, mentor (solo backend)
db/                       migraciones SQL, seeds y script de creación de la BD
config/                   configuración común de Serverless
docs/                     propuesta, registro del proyecto y decisiones
```

Cada servicio sigue el patrón `src/lambda/http → businessLogic → dataLayer → servicesLayer`.

## Requisitos

- Node 22 (`nvm use` en la raíz; el proyecto trae `.nvmrc`).
- MySQL local escuchando en `127.0.0.1:3306`.

## Primera vez

```bash
nvm use
npm install
cp .env.example .env.local      # completar DB_PASSWORD y JWT_SECRET (openssl rand -hex 32)
```

Crear la BD y el usuario: ejecutar `db/setup/00_crear_bd_y_usuario.sql` como root (en Workbench o en la CLI) reemplazando `__PASSWORD__` por el mismo valor de `DB_PASSWORD`. El usuario `copiloto_app` solo tiene acceso a `copiloto_dev` y `copiloto_test`.

```bash
npm run db:migrate              # copiloto_dev
npm run db:migrate -- --test    # copiloto_test
npm run db:seed                 # planes + usuarios admin y demo (credenciales en .env.local)
```

## Día a día

```bash
npm run dev                     # web + 3 servicios → http://localhost:5173
npm run dev -- web core         # solo algunos (ahorra RAM)
npm test                        # tests (unitarios + integración contra copiloto_test)
npm run db:reset                # borra y recrea copiloto_dev (bloqueado fuera de *_dev / *_test)
```

- Los correos (verificación, recuperar contraseña) se imprimen en la consola de `[core]` y quedan en la tabla `outbox_emails`.
- En Workbench: conexión `copiloto_app@127.0.0.1:3306`.
- Usuarios de prueba: `demo@copiloto.local` y `admin@copiloto.local` (contraseñas en `.env.local`). El admin ve el panel en `/app/admin`.
- Pagos: el checkout es simulado (aprobar/rechazar). Las renovaciones se corren desde Admin → Pagos.
- Las migraciones aplicadas no se editan: cada cambio va en un archivo nuevo `db/migrations/NNNN_descripcion.sql`.

## Ingreso con Google

Controlado por `GOOGLE_AUTH_MODE` en `.env.local`:

| Modo | Qué hace |
|---|---|
| `mock` (por defecto) | "Continuar con Google" abre un **simulador local** para elegir una cuenta de prueba. No sale nada del computador. Solo funciona con `STAGE` local o test. |
| `real` | Google de verdad (OpenID Connect con PKCE; el secreto queda solo en el backend). |
| `off` | Botón deshabilitado. |

Para activar el modo real:

1. En [Google Cloud Console](https://console.cloud.google.com/): crear un proyecto, configurar la **pantalla de consentimiento de OAuth** (tipo externo, en modo prueba, agregando tu correo como usuario de prueba) y crear un **ID de cliente de OAuth** de tipo *Aplicación web*.
2. En "URI de redireccionamiento autorizados" agregar `http://localhost:5173/api/core/auth/google/callback`.
3. En `.env.local`: `GOOGLE_AUTH_MODE=real`, `GOOGLE_CLIENT_ID=…` y `GOOGLE_CLIENT_SECRET=…`. Luego reiniciar `npm run dev`.

Reglas de cuentas: si el correo de Google ya existe, se vincula a esa cuenta. Si ese correo nunca se verificó, se anula su contraseña, para que nadie pueda pre-registrar el correo de otra persona. Las cuentas creadas con Google no tienen contraseña y pueden crear una con "¿Olvidaste tu contraseña?".

## Notas técnicas

- **Cookies en local:** `serverless-offline` 13 no soporta `Set-Cookie` con atributos. Solo en `STAGE=local` el backend las envía como `X-Set-Cookie-N` y el proxy de Vite las convierte en `Set-Cookie`. Por eso, para probar el login hay que pasar por `http://localhost:5173/api/...`, no directo al puerto del servicio.
- **Runtime:** Serverless 3.40 avisa que `nodejs22.x` no está en su esquema; AWS sí lo acepta. Es solo un aviso.
- Ver `docs/01-propuesta-fase1.md` (arquitectura) y `docs/REGISTRO.md` (estado, decisiones y pendientes).
