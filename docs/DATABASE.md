# RecallX — Database Design

Managed via **Prisma ORM** targeting **PostgreSQL 16**. Schema source: [apps/api/prisma/schema.prisma](../apps/api/prisma/schema.prisma).

## Entity Inventory (15 Models)

| Model | Purpose | Ownership / Key Constraints |
| --- | --- | --- |
| `User` | Private workspace account | `email` unique; stores `passwordHash` (`argon2id`) & `themePreference` |
| `Session` | Server-side auth sessions | `tokenHash` (SHA-256) unique; cascades on `User` delete |
| `Document` | Uploaded PDF metadata & lifecycle | Scoped by `userId`; `storageKey` unique; soft-delete `deletedAt` |
| `DocumentProcessingJob` | Tracks BullMQ + Sarvam Doc AI jobs | Linked to `Document`; stores `externalJobId`, `stage`, `attemptCount` |
| `DocumentPage` | Extracted page-indexed Markdown | Unique `(documentId, pageNumber)`; enables grounded page citations |
| `Chapter` | Extracted/edited document chapters | Ordered by `orderIndex`; `isApproved` flag |
| `Topic` | Topics & optional nested subtopics | Self-relation `parentTopicId`; `sourcePages Int[]` |
| `TopicContent` | Versioned AI lesson outputs | Unique `(topicId, version)`; never touches user notes |
| `Note` | Learner-authored definitions/notes | Scoped by `userId`, `topicId`, `kind` (`DEFINITION`, `EXPLANATION`, `EXAMPLE`, `GENERAL`) |
| `Diagram` | User or AI diagrams (Mermaid/SVG/Image) | Linked to `userId` and `topicId` |
| `LearningProgress` | Per-topic status & timestamps | Unique `(userId, topicId)`; powers dashboard & calendar |
| `Revision` | Versioned Quick/Detailed revisions | Unique `(documentId, scope, scopeId, mode, version)`; `exportStorageKey` |
| `RevisionItem` | Snapshot of topics included in revision | Tracks `includedUserNote` |
| `RevisionSchedule` | Scheduled/completed revision sessions | Indexed `(userId, scheduledFor)` |
| `AIInteraction` | Metadata & latency audit log | Stores model, prompt version, latency, token usage — no raw secrets |

## Deletion Policy
- `User` deletion cascades to all owned records.
- `Document` deletion supports soft-delete (`deletedAt`) for safe confirmation flows; hard deletion cascades child DB records and triggers S3 object cleanup (implemented in Phase 2).
