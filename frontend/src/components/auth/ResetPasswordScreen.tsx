import React, { useState } from 'react';
import AuthLayout from './AuthLayout';
import PasswordInput from "../ui/PasswordInput";
import PasswordStrengthIndicator from './PasswordStrengthIndicator';
import AlertBanner from "../ui/AlertBanner";
import Button from '../ui/Button';
import { ArrowRight, ArrowLeft, CheckCircle2 } from "../ui/icons";
import { authService } from '../../services/authService';
import { getPasswordValidationError } from '../../utils/passwordPolicy';

export interface ResetPasswordScreenProps {
  role: 'student' | 'ngo';
  hasRecoverySession: boolean;
  onNavigateHome: () => void;
  onNavigateLogin: (role: 'student' | 'ngo') => void;
  onPasswordUpdated: () => void;
}

export default function ResetPasswordScreen({
  role,
  hasRecoverySession,
  onNavigateHome,
  onNavigateLogin,
  onPasswordUpdated,
}: ResetPasswordScreenProps) {
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [errors, setErrors] = useState<{ password?: string; confirmPassword?: string }>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);

    const nextErrors: { password?: string; confirmPassword?: string } = {};
    const passwordErr = getPasswordValidationError(newPassword);
    if (passwordErr) nextErrors.password = passwordErr;
    if (!confirmPassword) {
      nextErrors.confirmPassword = 'Confirm your new password';
    } else if (newPassword !== confirmPassword) {
      nextErrors.confirmPassword = 'Passwords do not match';
    }

    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    setIsLoading(true);
    try {
      await authService.updatePassword(newPassword);
      setIsSuccess(true);
      onPasswordUpdated();
    } catch (err) {
      setSubmitError(
        err instanceof Error
          ? err.message
          : 'Unable to update password. Your recovery link may have expired.',
      );
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <AuthLayout
      role={role}
      title={isSuccess ? 'Password Updated' : 'Set a New Password'}
      subtitle={
        isSuccess
          ? 'Your password has been updated. You can now sign in with your new credentials.'
          : 'Choose a strong password that meets all EduSolve security requirements.'
      }
      onNavigateHome={onNavigateHome}
    >
      <div className="space-y-5 text-left">
        {submitError && (
          <AlertBanner
            type="error"
            title="Password Update Failed"
            message={submitError}
            onDismiss={() => setSubmitError(null)}
          />
        )}

        {!isSuccess && !hasRecoverySession && (
          <div className="space-y-4">
            <AlertBanner
              type="warning"
              title="Recovery Link Required"
              message="Please open the password recovery link sent to your email address. Recovery links expire after 60 minutes."
            />
            <Button
              type="button"
              variant="outline-subtle"
              size="md"
              fullWidth
              onClick={() => onNavigateLogin(role)}
              leftIcon={<ArrowLeft size={16} />}
              className="justify-center py-3"
            >
              Return to Sign In
            </Button>
          </div>
        )}

        {!isSuccess && hasRecoverySession && (
          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            <PasswordInput
              label="New Password"
              required
              autoComplete="new-password"
              placeholder="Min. 8 characters"
              value={newPassword}
              onChange={(e) => {
                setNewPassword(e.target.value);
                if (errors.password) setErrors((prev) => ({ ...prev, password: undefined }));
              }}
              error={errors.password}
            />

            <PasswordInput
              label="Confirm New Password"
              required
              autoComplete="new-password"
              placeholder="Re-enter new password"
              value={confirmPassword}
              onChange={(e) => {
                setConfirmPassword(e.target.value);
                if (errors.confirmPassword)
                  setErrors((prev) => ({ ...prev, confirmPassword: undefined }));
              }}
              error={errors.confirmPassword}
            />

            <PasswordStrengthIndicator
              password={newPassword}
              confirmPassword={confirmPassword}
            />

            <Button
              type="submit"
              variant="primary"
              size="lg"
              fullWidth
              disabled={isLoading}
              rightIcon={
                !isLoading ? (
                  <ArrowRight size={16} />
                ) : (
                  <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                )
              }
              className="justify-center shadow-md py-3"
            >
              {isLoading ? 'Updating Password...' : 'Update Password'}
            </Button>
          </form>
        )}

        {isSuccess && (
          <div className="space-y-4">
            <div className="bg-[#ECFDF5] border border-[#A7F3D0] rounded-2xl p-4 flex items-center gap-3 text-[#065F46] text-sm font-medium">
              <CheckCircle2 size={20} className="shrink-0" />
              <span>Your new password is active.</span>
            </div>

            <Button
              type="button"
              variant="primary"
              size="lg"
              fullWidth
              onClick={() => onNavigateLogin(role)}
              rightIcon={<ArrowRight size={16} />}
              className="justify-center shadow-md py-3"
            >
              Continue to Sign In
            </Button>
          </div>
        )}
      </div>
    </AuthLayout>
  );
}
