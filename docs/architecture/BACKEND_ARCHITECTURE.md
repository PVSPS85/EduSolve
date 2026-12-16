# EduSolve Backend Architecture Guide

## 1. Hybrid Architecture Overview

EduSolve rejects the pattern of building an unnecessary Node.js/Express monolith on top of Supabase. Instead, it utilizes Supabase as the authoritative backend platform:

```
[Browser / React App]
       │
       ├─► Supabase Auth (JWT session management)
       ├─► Supabase Data API (Direct RLS-filtered queries for reads)
       ├─► Supabase RPCs (Atomic state transitions: create_organization, assign_project, etc.)
       └─► Supabase Edge Functions (Privileged orchestration & business workflows)
                 │
                 ▼ (X-Internal-Secret)
       [Private FastAPI AI Service]
```

## 2. Security Boundaries & Authorization

1. **Authentication**: All user-facing Edge Functions validate the incoming Bearer token using `requireAuth(req)`.
2. **Row-Level Security (RLS)**: Edge Functions use `createUserClient(req)` by default to forward the caller's JWT. The database enforces ownership and role restrictions at the query level.
3. **Service Role Key Isolation**: `createServiceRoleClient()` is reserved for trusted operations (e.g. system auditing or webhook processing) and is NEVER exposed to the frontend.
4. **Storage Security**: Private storage objects under `workspace-files` must strictly match the workspace path prefix (`{workspace_id}/...`) and verify caller workspace membership before metadata persistence.

## 3. Transactional Database RPCs (Do Not Duplicate)

The following 9 core workflows are atomic PostgreSQL functions:
- `create_organization`
- `submit_project_application`
- `assign_project_to_student`
- `invite_workspace_student`
- `respond_workspace_invitation`
- `review_workspace_invitation`
- `submit_progress_update`
- `complete_project`
- `submit_project_review`
