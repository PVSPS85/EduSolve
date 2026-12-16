import React, { useState, useEffect } from 'react';
import AuthLayout from './AuthLayout';
import Button from '../ui/Button';
import AlertBanner from "../ui/AlertBanner";
import { Mail, CheckCircle2, ArrowRight, RefreshCw } from "../ui/icons";
import { authService } from '../../services/authService';
import { StudentRegistrationData, NgoRegistrationData } from '../../types';

export interface EmailVerificationScreenProps {
  role: 'student' | 'ngo';
  email: string;
  pendingStudent?: StudentRegistrationData | null;
  pendingNgo?: NgoRegistrationData | null;
  onNavigateHome: () => void;
  onVerified: () => void | Promise<void>;
}

export default function EmailVerificationScreen({
  role,
  email,
  pendingStudent,
  pendingNgo,
  onNavigateHome,
  onVerified,
}: EmailVerificationScreenProps) {
  const [code, setCode] = useState(['', '', '', '', '', '']);
  const [resendTimer, setResendTimer] = useState(45);
  const [canResend, setCanResend] = useState(false);
  const [isVerifying, setIsVerifying] = useState(false);
  const [isVerified, setIsVerified] = useState(false);
  const [isResending, setIsResending] = useState(false);
  const [resendSuccess, setResendSuccess] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (resendTimer > 0) {
      const timer = setTimeout(() => setResendTimer((prev) => prev - 1), 1000);
      return () => clearTimeout(timer);
    } else {
      setCanResend(true);
    }
  }, [resendTimer]);

  const handleCodeChange = (index: number, rawVal: string) => {
    const digitsOnly = rawVal.replace(/\D/g, '');
    const val = digitsOnly.length > 1 ? digitsOnly.slice(-1) : digitsOnly;
    const newCode = [...code];
    newCode[index] = val;
    setCode(newCode);
    setError(null);

    if (val && index < 5) {
      const nextInput = document.getElementById(`code-input-${index + 1}`);
      nextInput?.focus();
    }
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    const pasted = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6);
    if (!pasted) return;
    e.preventDefault();
    const nextCode = ['', '', '', '', '', ''];
    for (let i = 0; i < pasted.length; i++) {
      nextCode[i] = pasted[i];
    }
    setCode(nextCode);
    setError(null);
    const focusIndex = Math.min(pasted.length, 5);
    document.getElementById(`code-input-${focusIndex}`)?.focus();
  };

  const handleKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace' && !code[index] && index > 0) {
      const prevInput = document.getElementById(`code-input-${index - 1}`);
      prevInput?.focus();
    }
  };

  const handleVerify = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();

    if (!email.trim()) {
      setError('No email address is associated with this verification session. Please register or sign in again.');
      return;
    }

    const fullCode = code.join('');
    if (fullCode.length < 6) {
      setError('Please enter the full 6-digit verification code.');
      return;
    }

    setIsVerifying(true);
    setError(null);
    try {
      await authService.verifyEmailOtp(email, fullCode, {
        student: pendingStudent,
        ngo: pendingNgo,
      });
      setIsVerified(true);
      await onVerified();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid or expired verification code.');
    } finally {
      setIsVerifying(false);
    }
  };

  const handleResend = async () => {
    if (!canResend || isResending) return;
    if (!email.trim()) {
      setError('No email address is available to resend the verification code.');
      return;
    }

    setIsResending(true);
    setError(null);
    try {
      await authService.resendVerificationEmail(email);
      setResendTimer(45);
      setCanResend(false);
      setResendSuccess(true);
      setTimeout(() => setResendSuccess(false), 4000);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to resend verification email.');
    } finally {
      setIsResending(false);
    }
  };

  return (
    <AuthLayout
      role={role}
      title={isVerified ? 'Email Verified' : 'Verify Your Email Address'}
      subtitle={
        isVerified
          ? 'Your email address has been confirmed. Continuing to your account...'
          : `We have dispatched a 6-digit confirmation code to ${email || 'your registered email'}.`
      }
      onNavigateHome={onNavigateHome}
    >
      <form onSubmit={handleVerify} className="space-y-6 text-left">
        {/* Email Highlight Card */}
        <div className="bg-[#FAF9F6] border border-[#E5E7EB] rounded-2xl p-4 flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-white border border-[#E5E7EB] flex items-center justify-center shrink-0 text-[#14334A]">
            <Mail size={18} />
          </div>
          <div className="overflow-hidden">
            <span className="text-[11px] font-semibold text-[#64748B] uppercase tracking-wider block">
              Confirmation Sent To
            </span>
            <span className="text-sm font-bold text-[#14334A] truncate block">
              {email || 'No email address provided'}
            </span>
          </div>
        </div>

        {/* Verified Success Banner */}
        {isVerified && (
          <AlertBanner
            type="success"
            title="Verification Complete"
            message="Your email has been verified successfully."
          />
        )}

        {/* Resend success notice */}
        {resendSuccess && !isVerified && (
          <AlertBanner
            type="success"
            title="Code Dispatched"
            message="A fresh 6-digit verification code has been dispatched to your inbox."
            onDismiss={() => setResendSuccess(false)}
          />
        )}

        {/* Error banner */}
        {error && (
          <AlertBanner
            type="error"
            title="Verification Incomplete"
            message={error}
            onDismiss={() => setError(null)}
          />
        )}

        {!isVerified && (
          <>
            {/* 6-Digit Code Inputs */}
            <div>
              <label
                htmlFor="code-input-0"
                className="block text-xs font-semibold text-[#14334A] mb-2"
              >
                Enter 6-Digit Verification Code
              </label>
              <div className="grid grid-cols-6 gap-2 sm:gap-3">
                {code.map((digit, idx) => (
                  <input
                    key={idx}
                    id={`code-input-${idx}`}
                    type="text"
                    inputMode="numeric"
                    autoComplete={idx === 0 ? 'one-time-code' : 'off'}
                    aria-label={`Verification code digit ${idx + 1}`}
                    maxLength={1}
                    value={digit}
                    onChange={(e) => handleCodeChange(idx, e.target.value)}
                    onPaste={handlePaste}
                    onKeyDown={(e) => handleKeyDown(idx, e)}
                    disabled={isVerifying}
                    className="w-full h-12 sm:h-14 text-center text-lg sm:text-xl font-bold bg-white rounded-xl border border-[#E5E7EB] focus:border-[#70A1A8] focus:ring-2 focus:ring-[#70A1A8]/20 outline-none transition-all disabled:opacity-60"
                  />
                ))}
              </div>
              <p className="text-[11px] text-[#64748B] mt-2">
                Codes expire after 10 minutes. You can paste the 6-digit code directly into the first box.
              </p>
            </div>

            {/* Action Button */}
            <div className="pt-2">
              <Button
                type="submit"
                variant="primary"
                size="lg"
                fullWidth
                disabled={isVerifying}
                rightIcon={
                  !isVerifying ? (
                    <ArrowRight size={16} />
                  ) : (
                    <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                  )
                }
                className="justify-center shadow-md py-3"
              >
                {isVerifying ? 'Confirming Code...' : 'Verify Email & Continue'}
              </Button>
            </div>

            {/* Resend Timer & Guidance */}
            <div className="pt-4 border-t border-[#F1F5F9] flex flex-col sm:flex-row items-center justify-between text-xs text-[#64748B] gap-2">
              <span>Didn't receive the email? Check spam folder.</span>
              <button
                type="button"
                onClick={handleResend}
                disabled={!canResend || isResending}
                className={`font-semibold flex items-center gap-1.5 transition-colors ${
                  canResend && !isResending
                    ? 'text-[#14334A] hover:text-[#70A1A8] underline cursor-pointer'
                    : 'text-[#94A3B8] cursor-not-allowed'
                }`}
              >
                <RefreshCw size={13} className={isResending ? 'animate-spin' : ''} />
                {isResending
                  ? 'Sending...'
                  : canResend
                    ? 'Resend code'
                    : `Resend in ${resendTimer}s`}
              </button>
            </div>
          </>
        )}

        {isVerified && (
          <div className="flex items-center justify-center py-2 text-[#15803D] text-sm font-semibold gap-2">
            <CheckCircle2 size={18} />
            <span>Redirecting to your verified workspace...</span>
          </div>
        )}
      </form>
    </AuthLayout>
  );
}
