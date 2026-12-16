# EduSolve Backend Implementation Status

| Function / Workflow | Type | Path / Implementation | Status |
|---|---|---|---|
| **CORS Utility** | Shared | `supabase/functions/_shared/cors.ts` | Completed (BE-1) |
| **Error Handling (ErrorEnvelope)** | Shared | `supabase/functions/_shared/errors.ts` | Completed (BE-1) |
| **Supabase Client Factories** | Shared | `supabase/functions/_shared/supabaseClient.ts` | Completed (BE-1) |
| **JWT Authentication** | Shared | `supabase/functions/_shared/auth.ts` | Completed (BE-1) |
| **Request Validation (Zod)** | Shared | `supabase/functions/_shared/validation.ts` | Completed (BE-1) |
| **Shared AI HTTP Client** | Shared | `supabase/functions/_shared/aiClient.ts` | Completed (BE-4.1) |
| **project-create** | Edge Function | `supabase/functions/project-create/index.ts` | Completed (BE-2) |
| **project-update** | Edge Function | `supabase/functions/project-update/index.ts` | Completed (BE-2) |
| **project-publish** | Edge Function | `supabase/functions/project-publish/index.ts` | Completed (BE-2) |
| **project-close** | Edge Function | `supabase/functions/project-close/index.ts` | Completed (BE-2) |
| **application-decision** | Edge Function | `supabase/functions/application-decision/index.ts` | Completed (BE-2) |
| **workspace-task-create** | Edge Function | `supabase/functions/workspace-task-create/index.ts` | Completed (BE-2) |
| **workspace-task-update** | Edge Function | `supabase/functions/workspace-task-update/index.ts` | Completed (BE-2) |
| **workspace-file-finalize** | Edge Function | `supabase/functions/workspace-file-finalize/index.ts` | Completed (BE-2) |
| **conversation-create** | Edge Function | `supabase/functions/conversation-create/index.ts` | Completed (BE-3) |
| **conversation-list** | Edge Function | `supabase/functions/conversation-list/index.ts` | Completed (BE-3) |
| **message-send** | Edge Function | `supabase/functions/message-send/index.ts` | Completed (BE-3) |
| **message-list** | Edge Function | `supabase/functions/message-list/index.ts` | Completed (BE-3) |
| **message-mark-read** | Edge Function | `supabase/functions/message-mark-read/index.ts` | Completed (BE-3) |
| **message-attachment-finalize** | Edge Function | `supabase/functions/message-attachment-finalize/index.ts` | Completed (BE-3) |
| **notification-list** | Edge Function | `supabase/functions/notification-list/index.ts` | Completed (BE-3) |
| **notification-mark-read** | Edge Function | `supabase/functions/notification-mark-read/index.ts` | Completed (BE-3) |
| **user-block** | Edge Function | `supabase/functions/user-block/index.ts` | Completed (BE-3) |
| **user-unblock** | Edge Function | `supabase/functions/user-unblock/index.ts` | Completed (BE-3) |
| **safety-report-create** | Edge Function | `supabase/functions/safety-report-create/index.ts` | Completed (BE-3) |
| **ai-chat-summary** | Edge Function | `supabase/functions/ai-chat-summary/index.ts` | Completed (BE-4.2) |
| **ai-student-profile-summary** | Edge Function | `supabase/functions/ai-student-profile-summary/index.ts` | Completed (BE-4.2) |
| **ai-ngo-profile-summary** | Edge Function | `supabase/functions/ai-ngo-profile-summary/index.ts` | Completed (BE-4.2) |
| **ai-project-recommendations** | Edge Function | `supabase/functions/ai-project-recommendations/index.ts` | Completed (BE-4.3) |
| **ai-problem-structure** | Edge Function | `supabase/functions/ai-problem-structure/index.ts` | Completed (BE-4.4) |
| **resend-webhook** | Edge Function | `supabase/functions/resend-webhook/index.ts` | Scheduled (BE-5) |
| **github-webhook** | Edge Function | `supabase/functions/github-webhook/index.ts` | Scheduled (BE-5) |
