# AGENTS.md — projectEVE-backend

Guidance for AI coding agents working in `projectEVE-backend/`.

## Tech Stack

- **Runtime & Language:** Node.js 24.x, TypeScript 5.7
- **HTTP & Realtime:** Express 4, Socket.IO 4, Helmet, CORS, Compression, Rate Limit, Swagger (`swagger-jsdoc` / `swagger-ui-express`)
- **Persistence & Cache:** PostgreSQL 15 via Sequelize 6 (`pg`), Redis 4
- **Auth & Email:** JWT (`jsonwebtoken`), `bcryptjs`, `nodemailer`, `resend`
- **Testing:** Jest 29 + `ts-jest`

## Commands

```bash
npm run dev                # Start dev server (ts-node-dev with watch)
npm run build              # Compile TypeScript (tsc -p ./tsconfig.json)
npm run start              # Run compiled JS (dist/index.js)
npm test                   # Run Jest in watch mode
npx jest                   # Run Jest once (CI/non-interactive)
npm run test:coverage      # Jest with coverage report
```

## Architecture (Domain-Driven Design)

### Existing Modules (`src/modules/`)

`admin`, `base-envelope`, `credit-cards`, `debts`, `envelopes`, `fixed-expenses`, `goals`, `graph`, `incomes`, `processed-incomes`, `transactions`, `users`

### Standard Module Structure

```text
src/modules/{module-name}/
├── domain/              # Entity extending AggregateRoot<Props> and domain events
├── dtos/                # Request/Response data contracts
├── repos/               # Repository interface + Sequelize implementation
├── mappers/             # Domain ↔ Persistence ↔ DTO conversions ({Entity}Map)
├── use-cases/           # One folder per operation (create/, update/, delete/, get-by-id/, get-all/)
│   └── {operation}/
│       ├── {Operation}UseCase.ts      # Implements UseCase<IRequest, IResponse>
│       ├── {Operation}Controller.ts   # Extends BaseController
│       ├── {Operation}Errors.ts       # Namespaced error classes
│       ├── {Operation}DTO.ts          # Request DTO type
│       └── index.ts                   # Constructor DI wiring + barrel export
├── infra/http/
│   ├── controller/      # Route-level controller barrel
│   └── routes/          # Express router with auth middleware
└── subscriptions/       # Domain event handlers (optional)
```

### Shared Layer (`src/shared/`)

- `core/`: `UseCase`, `Result`, `Guard`, `AppError`, `Either`
- `domain/`: `Entity`, `AggregateRoot`, `ValueObject`, `UniqueEntityId`, `DomainEvents`, and shared Value Objects (`Id`, `Name`, `Balance`, `Color`, `Percentage`, `Email`, `Password`, `Description`, `PaymentDay`)
- `infrastructure/`: `BaseController`, Sequelize models/migrations, Redis service, auth middleware (`ensureAuthenticated`), Socket.IO setup, Express app/server

## Conventions & Rules

- **Functional error handling:** Use `Result<T>` and `Either<L, A>` (`left` = error, `right` = success). Do not throw raw errors from domain or use cases for expected business failures.
- **Input validation:** Validate required inputs with `Guard.againstNullOrUndefinedBulk()` and domain Value Objects.
- **Dependency injection:** Wire dependencies via constructors in each use case's `index.ts`.
- **Database vs. TS naming:** Database columns use `snake_case`; TypeScript domain/DTO properties use `camelCase`. Map explicitly in `{Entity}Map`.
- **Domain Events:** Publish events via `AggregateRoot` and consume them through `IHandle` subscriptions.
- **Environment variables:** Use the `PROJECT_EVE_` prefix. Never hardcode secrets or DB credentials.
- **Verification:** Run `npm run build` and `npx jest` after changes to confirm compilation and tests pass.
