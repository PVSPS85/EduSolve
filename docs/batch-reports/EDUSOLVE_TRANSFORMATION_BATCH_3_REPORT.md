# EduSolve Transformation — Batch 3 Report
## Cloudflare Turnstile CAPTCHA Integration (Phase 1)

**Date:** December 16, 2026  
**Scope:** Local development environment (`backend` branch, no remote mutations, no database resets, no commits/pushes).

---

## 1. Files Modified & Created

| File | Change Type | Summary |
|---|---|---|
| `frontend/src/vite-env.d.ts` | Modified | Added `readonly VITE_TURNSTILE_SITE_KEY?: string` TypeScript env declaration. |
| `frontend/src/components/auth/TurnstileWidget.tsx` | Created | Lightweight Cloudflare Turnstile explicit-render widget (`challenges.cloudflare.com/turnstile/v0/api.js?render=explicit`) with controlled `onTokenChange`, `resetSignal` reset on error, expiry handling, and honest unconfigured-environment notice when `VITE_TURNSTILE_SITE_KEY` is unset. |
| `frontend/src/services/authService.ts` | Modified | Added optional `captchaToken` parameter passed to `supabase.auth.signInWithPassword`, `signUp`, and `resetPasswordForEmail`. |
| `frontend/src/contexts/AuthContext.tsx` | Modified | Forwarded `captchaToken` through `loginWithPassword`. |
| `frontend/src/components/auth/StudentLogin.tsx` | Modified | Integrated `TurnstileWidget`, token validation when configured, and `resetSignal` increment on login failure. |
| `frontend/src/components/auth/NgoLogin.tsx` | Modified | Integrated `TurnstileWidget`, token validation when configured, and `resetSignal` increment on login failure. |
| `frontend/src/components/auth/StudentRegister.tsx` | Modified | Integrated `TurnstileWidget`, token validation when configured, and `resetSignal` increment on signup failure. |
| `frontend/src/components/auth/NgoRegister.tsx` | Modified | Integrated `TurnstileWidget`, token validation when configured, and `resetSignal` increment on signup failure. |
| `frontend/src/components/auth/ForgotPasswordScreen.tsx` | Modified | Integrated `TurnstileWidget`, token validation when configured, and `resetSignal` increment on recovery request failure. |
| `supabase/config.toml` | Modified | Added `[auth.captcha]` block (`provider = "turnstile"`, `secret = "env(TURNSTILE_SECRET_KEY)"`, currently `enabled = false` pending real Cloudflare credentials). |

---

## 2. CAPTCHA Provider, Credentials & Blockers

- **Provider:** Cloudflare Turnstile (native Supabase Auth `[auth.captcha]` integration; `@supabase/supabase-js` `^2.120.0`, `gotrue:v2.199.0`).
- **Credential Status:** **BLOCKED on real Cloudflare Turnstile credentials.** Neither `VITE_TURNSTILE_SITE_KEY` nor `TURNSTILE_SECRET_KEY` is present in `frontend/.env.local` or `supabase/.env.local`.
- **How to Enable Locally with Real Keys:**
  1. Add `VITE_TURNSTILE_SITE_KEY=<your-turnstile-site-key>` to `frontend/.env.local` (never place the secret key in `frontend/.env*`).
  2. Export `TURNSTILE_SECRET_KEY=<your-turnstile-secret-key>` in your shell (or `.env`) and set `enabled = true` under `[auth.captcha]` in `supabase/config.toml`.
  3. Restart local Supabase (`supabase stop && supabase start`).

> **Note:** Until real Cloudflare Turnstile keys are configured and `enabled = true` is active, **production/real-secret CAPTCHA enforcement remains `BLOCKED`**.

---

## 3. Isolated Server-Side Enforcement Test (Official Provider Test Keys)

To verify GoTrue's Turnstile enforcement works end-to-end without waiting on real credentials, an isolated test was executed with `enabled = true` and Cloudflare's official dummy test secret (`1x0000000000000000000000000000000AA`) exported in-memory (and removed immediately afterward):

| Test Case | Endpoint | Result |
|---|---|---|
| Login without `captcha_token` | `POST /auth/v1/token?grant_type=password` | **PASS (Rejected):** `400 captcha_failed` (`no captcha_token found`) |
| Signup without `captcha_token` | `POST /auth/v1/signup` | **PASS (Rejected):** `400 captcha_failed` (`no captcha_token found`) |
| Recovery without `captcha_token` | `POST /auth/v1/recover` | **PASS (Rejected):** `400 captcha_failed` (`no captcha_token found`) |
| Login with valid Cloudflare test token (`XXXX.DUMMY.TOKEN.XXXX`) | `POST /auth/v1/token?grant_type=password` | **PASS (Accepted):** `200` with `access_token` |

After the isolated test, `[auth.captcha]` was set back to `enabled = false` in `supabase/config.toml` so local demo accounts continue working cleanly until real keys are provided.

---

## 4. Browser & Build Regression Results

| Check | Result | Evidence |
|---|---|---|
| `npx tsc --noEmit` (in `frontend/`) | **PASS** | `0` TypeScript errors. |
| `npm run build` (in `frontend/`) | **PASS** | Vite production bundle built (`✓ built in 151ms`). |
| Browser `/login/student` Turnstile state | **PASS** | Displays honest `VITE_TURNSTILE_SITE_KEY unset` status without faking a checkbox. |
| Browser demo login (`demo.student@edusolve.test`) | **PASS** | Signed in cleanly to `/student/dashboard`. |
| Batch 1 password complexity & Batch 2 email OTP | **PASS** | Preserved intact in `config.toml`, `authService.ts`, and registration/verification screens. |
