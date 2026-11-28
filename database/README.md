# EduSolve Database Module

This directory contains the complete database module for the EduSolve platform: PostgreSQL migrations, security policies (Row Level Security), transactional stored procedures (RPCs), triggers, test seeds, and technical architecture documentation.

---

## 1. Directory Structure

```text
database/
├── README.md                                          # Database architecture and operational documentation
├── migrations/                                        # Versioned, sequential SQL schema migrations
│   ├── 202610290001_initial_schema.sql                # Baseline schema (35 tables, 23 enums, RLS, Storage)
│   ├── 202611280001_security_hardening.sql            # Additive hardening (AI evidence levels, shared visibility, team caps)
│   └── 202611280002_invitation_capacity_enforcement.sql # Invitation approval team capacity enforcement & locking
├── seeds/                                             # Reproducible development and test fixtures
│   ├── 01_users_and_profiles.sql                      # Demo student and NGO member profiles
│   ├── 02_organizations.sql                           # Verified NGO and private registration records
│   ├── 03_projects.sql                                # Published community project and student applications
│   └── 04_workspace_demo.sql                          # Provisioned workspace, tasks, progress updates, and invites
├── functions/                                         # Procedural reference definitions
│   ├── rpcs/                                          # Transactional client RPCs (assign, submit, review, etc.)
│   └── triggers/                                      # System trigger functions (handle_new_auth_user, set_updated_at)
├── tests/                                             # Target directory for pgTAP automated RLS test suites (Phase DB-3)
└── docs/                                              # Technical specifications and mapping guides
    ├── DATABASE_SCHEMA.md                             # Architecture overview, ER diagram, and migration sequence
    ├── ENTITY_DICTIONARY.md                           # Column definitions, constraints, and keys for all 35 tables
    ├── RLS_SECURITY_GUIDELINES.md                     # Row Level Security isolation rules, team capacity & storage
    └── API_CONTRACT_MAPPING.md                        # Frontend & AI schema mapping reference
```

---

## 2. Migration Execution Order

Migrations must be executed in timestamp sequence against a local Supabase PostgreSQL instance:

```bash
# Using Supabase CLI locally:
supabase migration up
```

Or via direct SQL execution in sequence:
1. `database/migrations/202610290001_initial_schema.sql`
2. `database/migrations/202611280001_security_hardening.sql`
3. `database/migrations/202611280002_invitation_capacity_enforcement.sql`

---

## 3. Seed Data & Local Development

The scripts in `database/seeds/` populate realistic, sanitized mock data for local testing.

> **Prerequisite:** In Supabase, foreign keys in `profiles.id` require corresponding rows in `auth.users`. When using `supabase start` or a local GoTrue instance, create test users before running the seeds, or run the scripts inside the provided `DO $$ ... $$` wrappers which safely detect whether auth users exist.

Execution order for seeds:
```bash
01_users_and_profiles.sql
02_organizations.sql
03_projects.sql
04_workspace_demo.sql
```

---

## 4. Security & Architecture Rules

- **Row Level Security (RLS)** is enabled on all 35 tables.
- **Private Schema**: Internal helper functions reside in schema `private`, which is not exposed over the PostgREST Data API.
- **SECURITY DEFINER Functions**: Procedural functions run with `SET search_path = ''` to protect against search path hijacking (CVE-2018-1058), requiring all object references and types to be fully schema-qualified (`public.*`, `private.*`, `auth.*`).
- **Transactional Team Capacity**: Both initial assignment (`assign_project_to_student`) and invitation approval (`review_workspace_invitation`) lock the parent `projects` row (`FOR UPDATE`) to serialize active student headcount against `projects.team_size_max`.
- **No Secrets in Database**: OAuth tokens (e.g. GitHub integrations) and provider keys (Resend) are stored in server-side secret vaults, never in relational tables.
