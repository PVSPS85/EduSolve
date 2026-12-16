import React, { useState } from 'react';
import AuthLayout from './AuthLayout';
import Input from "../ui/Input";
import PasswordInput from "../ui/PasswordInput";
import Checkbox from "../ui/Checkbox";
import AlertBanner from "../ui/AlertBanner";
import TurnstileWidget, { isTurnstileConfigured } from './TurnstileWidget';
import Button from '../ui/Button';
import { Mail, ArrowRight } from "../ui/icons";
import { useAuth } from '../../contexts/AuthContext';

export interface StudentLoginProps {
  onNavigateHome: () => void;
  onNavigateRegister: () => void;
  onNavigateNgoLogin: () => void;
  onNavigateForgotPassword: () => void;
  onLoginSuccess: (studentName: string) => void;
}

export default function StudentLogin({
  onNavigateHome,
  onNavigateRegister,
  onNavigateNgoLogin,
  onNavigateForgotPassword,
  onLoginSuccess,
}: StudentLoginProps) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(false);

  // States for errors and loading
  const [errors, setErrors] = useState<{ email?: string; password?: string }>({});
  const [authError, setAuthError] = useState<string | null>(null);
  const [networkError, setNetworkError] = useState<boolean>(false);
  const [isLoading, setIsLoading] = useState(false);
  const [captchaToken, setCaptchaToken] = useState<string | null>(null);
  const [captchaError, setCaptchaError] = useState<string | undefined>();
  const [captchaResetSignal, setCaptchaResetSignal] = useState(0);

  const { loginWithPassword } = useAuth();

  const validate = () => {
    const newErrors: { email?: string; password?: string } = {};

    if (!email.trim()) {
      newErrors.email = 'Please enter your university or student email';
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      newErrors.email = 'Please enter a valid email address';
    }

    if (!password) {
      newErrors.password = 'Please enter your password';
    } else if (password.length < 6) {
      newErrors.password = 'Password must be at least 6 characters';
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setNetworkError(false);

    if (!validate()) return;

    if (isTurnstileConfigured && !captchaToken) {
      setCaptchaError('Please complete the security verification challenge.');
      return;
    }

    setIsLoading(true);

    try {
      const resolved = await loginWithPassword(
        email,
        password,
        'student',
        captchaToken || undefined,
      );
      onLoginSuccess(resolved.displayName || email.split('@')[0]);
    } catch (err) {
      setCaptchaResetSignal((prev) => prev + 1);
      const msg = err instanceof Error ? err.message : 'Authentication failed.';
      if (msg.toLowerCase().includes('fetch') || msg.toLowerCase().includes('network')) {
        setNetworkError(true);
      } else {
        setAuthError(msg);
      }
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <AuthLayout
      role="student"
      title="Welcome Back"
      subtitle="Continue your journey towards meaningful impact."
      onNavigateHome={onNavigateHome}
      onSwitchRole={onNavigateNgoLogin}
      switchRoleLabel="NPO Partner Portal"
    >
      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        {/* Inline Auth Error Banner */}
        {authError && (
          <AlertBanner
            type="error"
            title="Authentication Failed"
            message={authError}
            onDismiss={() => setAuthError(null)}
          />
        )}

        {/* Network Error Simulated Banner */}
        {networkError && (
          <AlertBanner
            type="warning"
            title="Connection Timeout"
            message="Unable to reach the authentication gateway. Please check your network and retry."
            onDismiss={() => setNetworkError(false)}
          />
        )}

        {/* Email Address */}
        <Input
          label="Professional Email Address"
          type="email"
          name="email"
          required
          autoComplete="email"
          placeholder="e.g., student@university.edu"
          value={email}
          onChange={(e) => {
            setEmail(e.target.value);
            if (errors.email) setErrors((prev) => ({ ...prev, email: undefined }));
          }}
          leftIcon={<Mail size={16} />}
          error={errors.email}
        />

        {/* Password */}
        <div>
          <PasswordInput
            label="Password"
            name="password"
            required
            autoComplete="current-password"
            placeholder="••••••••••••"
            value={password}
            onChange={(e) => {
              setPassword(e.target.value);
              if (errors.password) setErrors((prev) => ({ ...prev, password: undefined }));
            }}
            error={errors.password}
          />

          <div className="flex items-center justify-between mt-2">
            <Checkbox
              label="Remember me on this device"
              checked={rememberMe}
              onChange={(e) => setRememberMe(e.target.checked)}
            />

            <button
              type="button"
              onClick={onNavigateForgotPassword}
              className="text-xs font-semibold text-[#14334A] hover:text-[#70A1A8] hover:underline cursor-pointer"
            >
              Forgot password?
            </button>
          </div>
        </div>

        {/* Cloudflare Turnstile CAPTCHA */}
        <TurnstileWidget
          onTokenChange={(token) => {
            setCaptchaToken(token);
            if (token) setCaptchaError(undefined);
          }}
          resetSignal={captchaResetSignal}
          error={captchaError}
        />

        {/* Primary Sign In Button */}
        <div className="pt-2">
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
            {isLoading ? 'Verifying Account...' : 'Sign In'}
          </Button>
        </div>

        {/* Footer Navigation Links */}
        <div className="pt-4 border-t border-[#F1F5F9] space-y-2 text-center text-xs">
          <p className="text-[#64748B]">
            Don't have a professional account?{' '}
            <button
              type="button"
              onClick={onNavigateRegister}
              className="font-bold text-[#14334A] hover:text-[#70A1A8] hover:underline cursor-pointer"
            >
              Create a Professional Account
            </button>
          </p>

          <p className="text-[#94A3B8]">
            Represent a community organization?{' '}
            <button
              type="button"
              onClick={onNavigateNgoLogin}
              className="font-semibold text-[#836527] hover:underline cursor-pointer"
            >
              Go to NPO Partner Sign In
            </button>
          </p>
        </div>
      </form>
    </AuthLayout>
  );
}
