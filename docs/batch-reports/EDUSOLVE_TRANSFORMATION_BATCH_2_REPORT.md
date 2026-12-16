# EduSolve Transformation — Batch 2 Report
## Native Email Verification, OTP & Protected Route Security (Phase 1)

**Date:** December 16, 2026  
**Scope:** Local development environment (`backend` branch, no remote mutations, no database resets, no commits/pushes).

---

## 1. Files Modified & Created

| File | Change Type | Summary |
|---|---|---|
| `supabase/config.toml` | Modified | Enabled `[auth.email]` confirmations (`enabled = true`, `enable_confirmations = true`, `double_confirm_changes = true`, `otp_length = 6`, `otp_expiry = 600`, `max_frequency = "45s"`), added confirmation email template, and added local Vite redirect URLs for `/reset-password`. |
| `supabase/templates/confirmation.html` | Created | Custom confirmation email template rendering the 6-digit `{{ .Token }}` OTP (with 10-minute expiry notice) and `{{ .ConfirmationURL }}`. |
| `frontend/src/services/authService.ts` | Modified | Stored pending onboarding metadata during `signUp`, added `completePendingOnboarding` executed after `verifyEmailOtp`, improved invalid/expired OTP error messages, added `redirectTo: ${window.location.origin}/reset-password` to `requestPasswordReset`, and added `updatePassword`. |
| `frontend/src/components/auth/EmailVerificationScreen.tsx` | Modified | Removed `"Simulate Instant Verification"` and prototype tip; added numeric-only 6-digit OTP inputs with paste support, `45s` resend cooldown, clear invalid/expired OTP error handling, loading state, and verified success state. |
| `frontend/src/components/auth/ResetPasswordScreen.tsx` | Created | Real password recovery completion screen at `/reset-password` using Batch 1 `PasswordStrengthIndicator` + `getPasswordValidationError` + `supabase.auth.updateUser`. |
| `frontend/src/contexts/AuthContext.tsx` | Modified | Added `isPasswordRecovery` state driven by Supabase `PASSWORD_RECOVERY` auth event and `clearPasswordRecovery`. |
| `frontend/src/types.ts` | Modified | Added `'reset-password'` to `AppScreen`. |
| `frontend/src/App.tsx` | Modified | Protected `/explore`, `/projects/*`, `/profile/*`, `/post-problem`, `/student/dashboard`, `/ngo/dashboard`, `/messages`, `/workspaces`, `/workspace` against both unauthenticated (`!session`) and unverified (`!authUser?.email_confirmed_at`) access; prevented flashing protected UI while loading/verifying; persisted pending verification email in `sessionStorage`; wired `/reset-password`. |

---

## 2. Supabase Auth Configuration

Verified live in `supabase_auth_edusolve` (`gotrue:v2.199.0`) after restarting local Supabase:
- `GOTRUE_MAILER_AUTOCONFIRM=false`
- `GOTRUE_MAILER_OTP_LENGTH=6`
- `GOTRUE_MAILER_OTP_EXP=600` (10 minutes)
- `GOTRUE_SMTP_MAX_FREQUENCY=45s` (45-second server-side resend cooldown)
- `GOTRUE_PASSWORD_MIN_LENGTH=8` & `GOTRUE_PASSWORD_REQUIRED_CHARACTERS` (from Batch 1)

---

## 3. Email Verification Workflow, Expiry & Resend Behavior

1. User registers on `/register/student` or `/register/ngo` with a policy-compliant password.
2. `supabase.auth.signUp` creates the unconfirmed user (`session: null`) and dispatches a 6-digit OTP email via local SMTP (`supabase_inbucket_edusolve` / Mailpit `http://127.0.0.1:54324`).
3. App navigates to `/verify-email/student` or `/verify-email/ngo`.
4. User enters or pastes the 6-digit OTP -> `authService.verifyEmailOtp` calls `supabase.auth.verifyOtp({ email, token, type: 'signup' })`.
5. Upon server confirmation, `completePendingOnboarding` creates the `student_profiles` row or calls `create_organization` RPC using the authenticated session, shows `"Verification Complete"`, refreshes `AuthContext`, and proceeds to onboarding.
6. Resending is gated by a 45-second frontend timer matching GoTrue's `GOTRUE_SMTP_MAX_FREQUENCY=45s` (`429 over_email_send_rate_limit` if triggered earlier).
7. Expired or invalid OTPs return `403 otp_expired` and display clear error feedback without granting a session.

---

## 4. Protected Route & Password Recovery Testing

### API & Mailpit Evidence (Temporary User `batch2.verify@edusolve.test`, cleaned up after test)
| Test | Result | Evidence |
|---|---|---|
| Signup with confirmation enabled | **PASS** | `POST /auth/v1/signup` -> `200`, `has_session: False` |
| Unconfirmed login rejection | **PASS** | `POST /auth/v1/token?grant_type=password` -> `400 email_not_confirmed` |
| Mailpit 6-digit OTP receipt | **PASS** | Subject `"Verify your EduSolve email address"`, 6-digit `{{ .Token }}` found in HTML |
| Invalid OTP (`000000`) rejection | **PASS** | `POST /auth/v1/verify` -> `403 otp_expired` |
| Immediate resend within 45s | **PASS** | `POST /auth/v1/resend` -> `429 over_email_send_rate_limit` |
| Valid 6-digit OTP verification | **PASS** | `POST /auth/v1/verify` -> `200`, `has_access_token: True`, `confirmed: True` |
| Reused OTP rejection | **PASS** | Re-submitting same OTP -> `403 otp_expired` |
| Password recovery email dispatch | **PASS** | `POST /auth/v1/recover` -> `200`, Mailpit received `"Reset your password"` link with `/reset-password` redirect |
| Existing demo logins | **PASS** | `demo.student@edusolve.test` (`200`) and `demo.ngo@edusolve.test` (`200`) |

### Browser Verification (Playwright MCP on `http://localhost:5174`)
- Unauthenticated direct navigation to `/explore` -> redirected to `/login/student`.
- Unauthenticated direct navigation to `/post-problem` -> redirected to `/login/ngo`.
- `/verify-email/student` -> `"Simulate Instant Verification"` removed; 6 numeric OTP boxes, 10-minute expiry note, `"Verify Email & Continue"`, and live `"Resend in 44s"` countdown verified.

### Build & TypeScript Results
- `npx tsc --noEmit` (in `frontend/`): **PASS** (`0` errors).
- `npm run build` (in `frontend/`): **PASS** (`✓ built in 157ms`).

---

## 5. Remaining Phase 1 Issues

1. **CAPTCHA Protection (`P1-04`):** Not started in Batch 2 per scope; requires Turnstile or reCAPTCHA site/secret keys.
2. **Auth Route Redirects on `/register/*`:** Authenticated users visiting `/register/student` or `/register/ngo` are not yet redirected to their dashboard (can be added in the next UX/navigation batch).
