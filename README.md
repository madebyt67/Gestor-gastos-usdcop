# Gestor de Gastos y Presupuesto Personal (COP / USD)

Aplicación web full-stack para registrar ingresos y gastos personales en **COP** o **USD**, controlar un presupuesto mensual y visualizar totales convertidos automáticamente entre ambas monedas.

## Stack tecnológico

- **Backend:** Node.js (18+), Express 4, SQLite (`sqlite3` con SQL directo parametrizado)
- **Seguridad y Auth:** `bcryptjs`, `jsonwebtoken` (JWT *stateless*), `dotenv`, `cors`
- **Frontend:** HTML5 semántico, CSS3, Bootstrap 5.3 + Bootstrap Icons (CDN) y JavaScript vanilla ES6+ modular
- **Pruebas y CI/CD:** Runner nativo `node --test`, `supertest` y GitHub Actions

## Arquitectura MVC

```text
├── config/          # Variables de entorno (.env) y conexión/esquema SQLite
├── middlewares/     # Logger HTTP, autenticación JWT, validadores y manejo de errores
├── models/          # Lógica de negocio y consultas SQL parametrizadas (sin req/res)
├── controllers/     # Controladores delgados (validación HTTP, coordinación y JSON)
├── routes/          # Definición de rutas REST y montaje de middlewares
├── public/          # Frontend estático (HTML5 semántico, CSS3 y módulos ES6+)
├── scripts/         # Seed idempotente para datos de demostración
├── tests/           # Pruebas unitarias y de integración HTTP (:memory:)
├── app.js           # Instancia de Express exportable (sin listen)
└── server.js        # Inicialización de BD y arranque del servidor
```

## Endpoints REST

| Método | Ruta | Auth | Descripción | Códigos HTTP |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/api/health` | No | Estado del servidor y SQLite | `200`, `500` |
| `GET` | `/api/exchange-rate` | No | Tasa vigente USD -> COP (caché + fallback `.env`) | `200`, `500` |
| `POST` | `/api/auth/register` | No | Registro de usuario y categorías semilla | `201`, `400`, `409` |
| `POST` | `/api/auth/login` | No | Inicio de sesión y emisión de JWT | `200`, `400`, `401` |
| `GET` | `/api/auth/me` | Sí | Perfil del usuario autenticado | `200`, `401`, `404` |
| `PATCH` | `/api/auth/budget` | Sí | Actualizar presupuesto mensual y moneda preferida | `200`, `400`, `401` |
| `GET` | `/api/categories` | Sí | Listar categorías (`?type=income\|expense`) | `200`, `400`, `401` |
| `POST` | `/api/categories` | Sí | Crear categoría | `201`, `400`, `401`, `409` |
| `PUT` | `/api/categories/:id` | Sí | Editar categoría propia | `200`, `400`, `401`, `404`, `409` |
| `DELETE` | `/api/categories/:id` | Sí | Eliminar categoría sin movimientos | `204`, `400`, `401`, `404`, `409` |
| `GET` | `/api/transactions` | Sí | Listar movimientos (`?month=&type=&categoryId=`) | `200`, `400`, `401` |
| `GET` | `/api/transactions/summary` | Sí | Resumen mensual en COP/USD y desglose por categoría | `200`, `400`, `401` |
| `GET` | `/api/transactions/:id` | Sí | Detalle de un movimiento propio | `200`, `400`, `401`, `404` |
| `POST` | `/api/transactions` | Sí | Registrar movimiento (calcula `amount_cop` si es USD) | `201`, `400`, `401`, `404` |
| `PUT` | `/api/transactions/:id` | Sí | Editar movimiento propio | `200`, `400`, `401`, `404` |
| `DELETE` | `/api/transactions/:id` | Sí | Eliminar movimiento propio | `204`, `400`, `401`, `404` |

## Instalación y ejecución local

1. **Instalar dependencias:**
   ```bash
   npm install
   ```
2. **Configurar variables de entorno:**
   Copia `.env.example` a `.env` y ajusta `JWT_SECRET` si es necesario.
3. **Cargar datos demo (opcional e idempotente):**
   ```bash
   npm run seed
   ```
   Crea el usuario `demo@finanzas.com` / `Demo1234*` con categorías iniciales y 9 movimientos del mes actual en COP y USD.
4. **Iniciar en desarrollo o producción:**
   ```bash
   npm run dev     # desarrollo con nodemon
   npm start       # ejecución estándar
   ```
   Abre `http://localhost:3000`.
5. **Ejecutar pruebas automatizadas:**
   ```bash
   npm test
   ```

## Variables de entorno

| Variable | Descripción | Valor por defecto |
| :--- | :--- | :--- |
| `PORT` | Puerto HTTP del servidor | `3000` |
| `NODE_ENV` | Entorno (`development`, `test`, `production`) | `development` |
| `DB_PATH` | Ruta del archivo SQLite (o `:memory:`) | `./data/finanzas.sqlite` |
| `JWT_SECRET` | Clave secreta para firmar/verificar tokens JWT | *(obligatoria fuera de test)* |
| `JWT_EXPIRES_IN` | Vigencia del token JWT | `7d` |
| `EXCHANGE_API_URL` | Endpoint público de tasa USD -> COP | `https://open.er-api.com/v6/latest/USD` |
| `FALLBACK_USD_TO_COP` | Tasa de respaldo si falla la API externa | `4000` |

## Flujo de ramas, CI y despliegue

- **Ramas:** trabajo en `dev` y cambios estables integrados mediante *Pull Request* hacia `main`.
- **CI (GitHub Actions):** `.github/workflows/ci.yml` ejecuta `npm ci`, `node --check` sobre backend/frontend y `npm test` (con SQLite `:memory:`) en cada `push` o `pull_request` a `main` y `dev`.
- **Despliegue (Render / Railway):**
  - Comando de build: `npm install`
  - Comando de inicio: `npm start`
  - El servidor escucha en `process.env.PORT` y `initDb()` crea automáticamente las tablas e índices si la base SQLite está vacía.
  - Configura `NODE_ENV=production`, un `JWT_SECRET` seguro y `DB_PATH` apuntando a un volumen persistente (por ejemplo `/var/data/finanzas.sqlite`).

## Vibe Coding estructurado y revisión manual

El desarrollo se ejecutó de forma incremental en cuatro fases (base de datos y modelos, API REST MVC, frontend vanilla y pruebas/CI) guiadas por restricciones explícitas del curso. Cada módulo generado pasó por revisión manual y pruebas automatizadas para verificar consultas SQL parametrizadas (`?`), manipulación segura del DOM con `textContent` (sin `innerHTML`), control de acceso por usuario (`req.user.id`) y manejo consistente de códigos HTTP.
