# FinTech Chat Backend

NestJS + strict TypeScript (**zero `any`**) chat backend using **PostgreSQL (Prisma ORM)** and **Firebase Firestore**.

See [`backend/README.md`](./backend/README.md) for architecture, schema, API contracts, setup, and test instructions.

## Quick Start

```powershell
cd backend
npm run prisma:generate
npm run prisma:migrate:dev -- --name init
npm run prisma:seed
npm run start:dev
```

- API Base URL: `http://localhost:3000`
- Swagger UI: `http://localhost:3000/api/docs`
- Health Check: `http://localhost:3000/health`
