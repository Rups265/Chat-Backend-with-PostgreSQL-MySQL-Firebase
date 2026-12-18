# FinTech Chat Backend (NestJS + TypeScript + PostgreSQL + Firebase Firestore)

A production-grade, strictly typed (**zero `any`**) NestJS chat backend implementing hybrid relational + NoSQL persistence:
- **PostgreSQL (Prisma ORM):** Users, Chats (`DIRECT` & `GROUP`), and Chat Memberships with ACID transactions and canonical `directKey` uniqueness.
- **Firebase Firestore:** Messages, timestamp ordering, per-message read receipts, monotonic `lastSeen` pointers, and message edit/soft-delete.

---

## Architecture Overview

```mermaid
flowchart LR
    Client["Client / API Consumer"] --> Nest["NestJS API (Strict TS, ValidationPipe, GlobalExceptionFilter)"]
    Nest --> UsersMod["UsersModule"]
    Nest --> ChatsMod["ChatsModule"]
    Nest --> MsgMod["MessagesModule"]
    UsersMod --> PG[("PostgreSQL (Prisma)")]
    ChatsMod --> PG
    MsgMod --> ChatsMod
    MsgMod --> FS[("Firebase Firestore")]
```

### Key Senior-Level Design Decisions
1. **Race-Free Idempotent 1:1 Chats (`directKey`):**
   - `POST /chat/create` computes a deterministic canonical key `sort([userAId, userBId]).join(':')` stored in a `UNIQUE` PostgreSQL column (`chats.direct_key`). Concurrent or reversed `(userBId, userAId)` requests always resolve to the same `chatId`.
2. **Authoritative Monotonic Timestamps & Ordering:**
   - Messages are stamped server-side with strictly monotonic Firestore `Timestamp`s (`nextMonotonicTimestamp()`), ensuring deterministic chronological ordering even under sub-millisecond bursts.
   - `GET /chat/:chatId/messages?limit=50` returns the latest `limit` messages sorted chronologically ascending, with cursor-based pagination (`nextCursor`) for older history.
3. **Monotonic `lastSeen` Pointer:**
   - `POST /chat/:chatId/lastseen` executes inside a Firestore transaction and guarantees `lastSeen` only advances forward (out-of-order requests for older messages cannot regress the pointer).
4. **Membership Enforcement on Every Operation:**
   - Sending messages, marking read receipts, updating `lastSeen`, editing, and deleting all verify chat existence (`404`) and active membership (`403`) against PostgreSQL before touching Firestore.
5. **Read Receipt Storage Trade-off:**
   - Stored as a `readBy: Record<string, Timestamp>` map on each message document updated atomically inside a Firestore transaction. This eliminates N+1 queries on `GET /messages` for 1:1 and typical group chats; the repository interface (`MessageRepository`) isolates this decision if future ultra-large groups require a dedicated subcollection.
6. **Zero `any` Policy:**
   - Enforced via `tsconfig.json` (`strict`, `noImplicitAny`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, `noPropertyAccessFromIndexSignature`) and ESLint (`strict-type-checked`, `no-explicit-any: error`, `no-unsafe-*: error`).

---

## Setup & Running Locally

### 1. Environment Configuration
```bash
cp .env.example .env
```

### 2. Start PostgreSQL & Firestore Emulator (Docker)
```bash
docker compose up -d
```

### 3. Install Dependencies, Generate Prisma Client, Run Migrations & Seed
```bash
npm install
npm run prisma:generate
npm run prisma:migrate:dev -- --name init
npm run prisma:seed
```

### 4. Start the Server
```bash
npm run start:dev
```
- API Base URL: `http://localhost:3000`
- Swagger Docs: `http://localhost:3000/api/docs`
- Health Check: `GET http://localhost:3000/health`

---

## API Endpoints

### Core Endpoints
| Method | Path | Description |
| :--- | :--- | :--- |
| `POST` | `/chat/create` | Create or idempotently retrieve a 1:1 chat (`{ userAId, userBId }`) |
| `POST` | `/chat/:chatId/message/send` | Send a message to Firestore (`{ senderId, text }`) |
| `GET` | `/chat/:chatId/messages?limit=50` | Retrieve messages ordered by timestamp (`limit`, optional `cursor`) |
| `POST` | `/chat/:chatId/message/:messageId/read` | Mark message as read (`{ userId }`) |
| `POST` | `/chat/:chatId/lastseen` | Update monotonic last-seen message (`{ userId, messageId }`) |
| `GET` | `/user/:userId/chats` | List all chats and member IDs for a user |

### Bonus & Supporting Endpoints
| Method | Path | Description |
| :--- | :--- | :--- |
| `POST` | `/chat/group` | Create a group chat (`{ name, creatorId, memberIds }`) |
| `POST` | `/chat/:chatId/members` | Add member to a group (`{ actorId, userId }`) |
| `DELETE` | `/chat/:chatId/members/:userId` | Remove member or leave group (`{ actorId }`) |
| `PATCH` | `/chat/:chatId/message/:messageId` | Edit sender's message (`{ senderId, text }`) |
| `DELETE` | `/chat/:chatId/message/:messageId` | Soft-delete sender's message (`{ senderId }`) |
| `POST` | `/users` | Create a user (`{ email, displayName }`) |
| `GET` | `/users/:userId` | Fetch a user by UUID |
| `GET` | `/health` | PostgreSQL + Firestore health probe |

---

## Verification Commands

```bash
npm run typecheck   # Strict TypeScript compiler check (0 errors)
npm run lint        # ESLint strict-type-checked + zero-any check (0 warnings)
npm run build       # Production NestJS build
npm test            # Unit test suite
npm run test:e2e    # End-to-end API flow suite
```
