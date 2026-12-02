# Little Rabbani LMS

A preschool management and reporting system for managing student enrollment, daily classroom observations, and AI-assisted monthly parent reports.

> **Project status:** V2 rebuild. This README documents the current mainline application. Termly reporting is being developed separately and is not part of the current main release.

## Overview

Little Rabbani LMS is a back-office management application developed for an Indonesian Islamic preschool (TK/PAUD).

The application helps preschool administrators manage student records, guardians, classroom observations, and personalized parent reports. Its primary goal is to simplify the process of turning daily classroom observations into meaningful reports for parents.

The system is designed around two user roles: owner and teacher, with role-based access controls enforced through server-side authorization.

## Core Features

### Student and Enrollment Management

- Manage student and guardian records.
- Register students into batches and academic terms.
- Maintain enrollment information for classroom reporting.

### Daily Classroom Reports

- Record individual student observations, including attendance, mood, appetite, and teacher notes.
- Generate narrative content using configurable report templates and placeholders.
- Manage report drafts and sent states.
- Restrict editing of sent reports through a seven-day edit window.
- Review historical daily reports.

### AI-Assisted Monthly Reports

- Generate individual or batch monthly parent reports from accumulated daily classroom observations.
- Use AI-generated structured content to produce personalized report drafts.
- Review, edit, preview, and manage reports through a save, review, and send workflow.
- Configure report templates to align generated narratives with the preschool's reporting style.

### Authentication and Access Control

- Google OAuth authentication through Better Auth.
- Separate owner and teacher roles.
- Server-side authorization for protected routes and reporting operations.

## AI Integration

Monthly report generation uses OpenRouter through the Vercel AI SDK.

The current default model is `deepseek/deepseek-v4-flash`.

AI-generated reports use structured output validated against Zod schemas before being returned to the application.

The generation process is designed to assist report preparation rather than replace teacher judgment. Generated content can be reviewed and edited before being sent to parents.

## Technology Stack

| Layer                | Technology                                     |
| -------------------- | ---------------------------------------------- |
| Runtime              | Bun, Node.js                                   |
| Framework            | Next.js 16, React 19, TypeScript               |
| UI                   | Tailwind CSS 4, shadcn/ui (Base UI), Hugeicons |
| Forms and Validation | React Hook Form, Zod 4                         |
| Backend              | Next.js Server Components and Server Actions   |
| Authentication       | Better Auth, Google OAuth                      |
| Database             | Neon PostgreSQL                                |
| ORM                  | Drizzle ORM                                    |
| AI Integration       | Vercel AI SDK, OpenRouter, DeepSeek            |
| Testing              | Vitest, Playwright                             |
| Deployment           | Vercel, GitHub Actions                         |

## Architecture

The application follows a feature-oriented architecture with a clear separation between application logic and data access.

```text
              Next.js Application
                      |
          +-----------+-----------+
          |                       |
   Server Components       Server Actions
          |                       |
          |                 Zod Validation
          |                       |
          +-----------+-----------+
                      |
               Feature Services
                 /         \
        Repositories     AI Integration
             |                |
         Drizzle ORM       OpenRouter
             |
       Neon PostgreSQL
```

Server Components retrieve data through feature services. Server Actions validate incoming requests and delegate mutations to the appropriate services.

Repositories encapsulate database access through Drizzle ORM.

Authentication and authorization are enforced server-side. AI report generation is handled through a dedicated AI integration layer using the Vercel AI SDK and OpenRouter.

## Getting Started

### Prerequisites

- Bun 1.3.13
- Node.js 20 or newer
- A PostgreSQL database
- Google OAuth credentials
- An OpenRouter API key

### Installation

Clone the repository and install dependencies:

```bash
git clone https://github.com/dapursolusi/little-rabbani.git
cd little-rabbani
bun install
```

Create the local environment file:

```bash
cp .env.example .env.local
```

Configure the required environment variables:

| Variable                       | Description                                |
| ------------------------------ | ------------------------------------------ |
| `DATABASE_URL`                 | PostgreSQL connection string               |
| `BETTER_AUTH_SECRET`           | Better Auth secret                         |
| `GOOGLE_CLIENT_ID`             | Google OAuth client ID                     |
| `GOOGLE_CLIENT_SECRET`         | Google OAuth client secret                 |
| `OPENROUTER_API_KEY`           | OpenRouter API key                         |
| `NEXT_PUBLIC_APP_URL`          | Application public URL                     |
| `NEXT_PUBLIC_BETTER_AUTH_URL`  | Better Auth base URL                       |
| `VAPID_PUBLIC_KEY`             | Required by the current environment schema |
| `VAPID_PRIVATE_KEY`            | Required by the current environment schema |
| `NEXT_PUBLIC_VAPID_PUBLIC_KEY` | Required by the current environment schema |

Note: VAPID environment variables remain required by the current validation schema for legacy reasons. Push notification delivery is not implemented in the current application.

### Database Setup

For a development database, synchronize the schema:

```bash
bun run db:push
```

Alternatively, generate and apply database migrations:

```bash
bun run db:generate
bun run db:migrate
```

Use a dedicated development database. Do not run schema synchronization or migrations against production without an appropriate deployment procedure.

### Run Development Server

```bash
bun run dev
```

The application will be available at [http://localhost:3000](http://localhost:3000).

## Available Commands

| Command                 | Description                      |
| ----------------------- | -------------------------------- |
| `bun run dev`           | Start the development server     |
| `bun run build`         | Build the production application |
| `bun run start`         | Start the production server      |
| `bun run lint`          | Run ESLint                       |
| `bun run typecheck`     | Run TypeScript checks            |
| `bun run test:run`      | Run Vitest tests                 |
| `bun run test:coverage` | Run tests with coverage          |
| `bun run test:e2e`      | Run Playwright end-to-end tests  |
| `bun run db:generate`   | Generate database migrations     |
| `bun run db:migrate`    | Apply database migrations        |
| `bun run db:studio`     | Open Drizzle Studio              |

To run browser tests, install the Playwright browsers first:

```bash
bunx playwright install
```

## Testing and CI

The project uses Vitest for unit and integration testing and Playwright for browser-based end-to-end testing.

GitHub Actions runs automated quality checks on pull requests, including:

- Prettier formatting validation.
- ESLint.
- TypeScript type checking.
- Automated tests and coverage.
- Production build verification.
- Additional repository quality checks.

Production deployment to Vercel is handled through GitHub Actions when changes are pushed to the `main` branch.

## Project Documentation

Additional engineering and product documentation is available in the repository:

- `CONTEXT.md` — Domain terminology and project context.
- `DESIGN.md` — UI and design specifications.
- `docs/PRD.md` — Product requirements.
- `docs/adr/` — Architecture Decision Records.
- `docs/patterns/` — Engineering patterns and implementation conventions.
- `docs/manuals/` — Application usage and setup guides.

## Development Status

The current mainline application includes student management, enrollment, daily classroom reporting, and AI-assisted monthly parent reports.

Termly reporting is under development on the separate `feat/term-report` branch. It is not included in the current `main` release.

The application is actively developed based on the operational needs of the preschool.

## License

See [LICENSE](./LICENSE).
