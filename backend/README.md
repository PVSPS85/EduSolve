# EduSolve Backend Module

Welcome to the EduSolve Backend module documentation and testing scaffolding.

## Architecture Model

EduSolve employs a **Supabase-Native Hybrid Architecture**:
1. **Primary Database & Storage**: Supabase PostgreSQL with Row Level Security (RLS) on all tables and Supabase Storage for private workspace files and message attachments.
2. **Transactional State Transitions**: 9 PostgreSQL RPCs implemented in PostgreSQL with pessimistic row-locking (`SELECT ... FOR UPDATE`).
3. **Application Workflows & API Gateway**: Supabase Edge Functions (Deno / TypeScript) located under `supabase/functions/` (per Supabase CLI convention).
4. **AI Intelligence Engine**: Standalone private Python/FastAPI service (`ai-service/`), invoked exclusively by authorized Edge Functions using service-to-service secrets.

## Module Directory Structure

```
backend/
├── README.md                          # Architecture overview, directory map & guidelines
├── docs/
│   ├── BACKEND_ARCHITECTURE.md        # Detailed architectural guide & security models
│   └── IMPLEMENTATION_STATUS.md       # Implementation tracking matrix
├── contracts/                         # Reference API contracts & JSON schemas
└── tests/                             # Edge Function unit & integration test scripts

supabase/functions/                    # Actual executable Edge Functions (Supabase CLI standard)
├── _shared/                           # Reusable core utilities (auth, errors, cors, clients, validation, aiClient)
├── project-create/                    # BE-2
├── project-update/                    # BE-2
├── project-publish/                   # BE-2
├── project-close/                     # BE-2
├── application-decision/              # BE-2
├── workspace-task-create/             # BE-2
├── workspace-task-update/             # BE-2
├── workspace-file-finalize/           # BE-2
├── conversation-create/               # BE-3
├── conversation-list/                 # BE-3
├── message-send/                      # BE-3
├── message-list/                      # BE-3
├── message-mark-read/                 # BE-3
├── message-attachment-finalize/       # BE-3
├── notification-list/                 # BE-3
├── notification-mark-read/            # BE-3
├── user-block/                        # BE-3
├── user-unblock/                      # BE-3
├── safety-report-create/              # BE-3
├── ai-chat-summary/                   # BE-4.2: Context-aware chat summarization gateway
├── ai-student-profile-summary/        # BE-4.2: Student competencies & portfolio summary gateway
├── ai-ngo-profile-summary/            # BE-4.2: NGO public mission & impact summary gateway
├── ai-project-recommendations/        # BE-4.3: Personalized student project recommendations gateway
└── ai-problem-structure/              # BE-4.4: Multi-agent problem structuring gateway
```

## Related Modules
- Database Migrations & Schemas: [database/](../database/README.md) & [supabase/migrations/](../supabase/migrations/)
- AI Service: `ai-service/`
- Frontend: `frontend/`
