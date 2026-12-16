import React, { useState } from 'react';
import AuthLayout from './AuthLayout';
import Input from "../ui/Input";
import PasswordInput from "../ui/PasswordInput";
import PasswordStrengthIndicator from './PasswordStrengthIndicator';
import Select from "../ui/Select";
import Checkbox from "../ui/Checkbox";
import AlertBanner from "../ui/AlertBanner";
import TurnstileWidget, { isTurnstileConfigured } from './TurnstileWidget';
import Button from '../ui/Button';
import { User, Mail, School, ArrowRight } from "../ui/icons";
import { StudentRegistrationData } from '../../types';
import { authService } from '../../services/authService';
import { getPasswordValidationError } from '../../utils/passwordPolicy';

export interface StudentRegisterProps {
  onNavigateHome: () => void;
  onNavigateLogin: () => void;
  onNavigateNgoRegister: () => void;
  onRegistrationSuccess: (data: StudentRegistrationData) => void;
}

export default function StudentRegister({
  onNavigateHome,
  onNavigateLogin,
  onNavigateNgoRegister,
  onRegistrationSuccess,
}: StudentRegisterProps) {
  const [formData, setFormData] = useState<StudentRegistrationData>({
    fullName: '',
    email: '',
    institution: '',
    degree: 'computer-science',
    studyYear: '3rd-year',
    password: '',
    confirmPassword: '',
    acceptTerms: false,
  });

  const [errors, setErrors] = useState<Partial<Record<keyof StudentRegistrationData, string>>>({});
  const [existingAccountError, setExistingAccountError] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [captchaToken, setCaptchaToken] = useState<string | null>(null);
  const [captchaError, setCaptchaError] = useState<string | undefined>();
  const [captchaResetSignal, setCaptchaResetSignal] = useState(0);

  const degreeOptions = [
    { value: 'computer-science', label: 'B.Tech / B.S. in Computer Science or Engineering' },
    { value: 'design', label: 'B.Des / Interaction & Visual Design' },
    { value: 'education', label: 'B.Ed / Education & Pedagogical Studies' },
    { value: 'social-sciences', label: 'B.A. / B.S. Social Sciences & Humanities' },
    { value: 'business', label: 'B.B.A. / M.B.A. Non-Profit & Management' },
    { value: 'data-science', label: 'Data Science & Information Systems' },
    { value: 'other', label: 'Other Interdisciplinary Degree' },
  ];

  const yearOptions = [
    { value: '1st-year', label: '1st Year (Freshman)' },
    { value: '2nd-year', label: '2nd Year (Sophomore)' },
    { value: '3rd-year', label: '3rd Year (Junior)' },
    { value: '4th-year', label: '4th Year (Senior)' },
    { value: 'graduate', label: 'Graduate / Master’s Degree' },
  ];

  const validate = () => {
    const newErrors: Partial<Record<keyof StudentRegistrationData, string>> = {};

    if (!formData.fullName.trim()) {
      newErrors.fullName = 'Please enter your full name';
    }

    if (!formData.email.trim()) {
      newErrors.email = 'Please enter your professional email';
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.email)) {
      newErrors.email = 'Please provide a valid email format';
    }

    if (!formData.institution.trim()) {
      newErrors.institution = 'Please enter your college or institution name';
    }

    const passwordError = getPasswordValidationError(formData.password);
    if (passwordError) {
      newErrors.password = passwordError;
    }

    if (!formData.confirmPassword) {
      newErrors.confirmPassword = 'Confirm your password';
    } else if (formData.password !== formData.confirmPassword) {
      newErrors.confirmPassword = 'Passwords do not match';
    }

    if (!formData.acceptTerms) {
      newErrors.acceptTerms = 'You must accept the Terms & Conditions and Privacy Policy';
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setExistingAccountError(false);

    if (!validate()) return;

    if (isTurnstileConfigured && !captchaToken) {
      setCaptchaError('Please complete the security verification challenge.');
      return;
    }

    setIsLoading(true);

    try {
      await authService.studentRegister(formData, captchaToken || undefined);
      onRegistrationSuccess(formData);
    } catch (err) {
      setCaptchaResetSignal((prev) => prev + 1);
      const msg = err instanceof Error ? err.message : '';
      if (msg.toLowerCase().includes('already') || msg.toLowerCase().includes('registered')) {
        setExistingAccountError(true);
      } else {
        setErrors((prev) => ({ ...prev, email: msg || 'Registration failed.' }));
      }
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <AuthLayout
      role="student"
      title="Join EduSolve"
      subtitle="Use your skills to create meaningful change."
      onNavigateHome={onNavigateHome}
      onSwitchRole={onNavigateNgoRegister}
      switchRoleLabel="Register as NPO Partner"
    >
      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        {/* Existing Account Banner */}
        {existingAccountError && (
          <AlertBanner
            type="error"
            title="Account Already Registered"
            message={
              <span>
                An account with this email already exists. Please{' '}
                <button
                  type="button"
                  onClick={onNavigateLogin}
                  className="font-bold underline text-[#14334A]"
                >
                  sign in to your existing account
                </button>
                .
              </span>
            }
            onDismiss={() => setExistingAccountError(false)}
          />
        )}

        {/* Full Name */}
        <Input
          label="Full Name"
          type="text"
          required
          autoComplete="name"
          placeholder="e.g., Ananya Sharma"
          value={formData.fullName}
          onChange={(e) => {
            setFormData({ ...formData, fullName: e.target.value });
            if (errors.fullName) setErrors({ ...errors, fullName: undefined });
          }}
          leftIcon={<User size={16} />}
          error={errors.fullName}
        />

        {/* Email Address */}
        <Input
          label="Email Address"
          type="email"
          required
          autoComplete="email"
          placeholder="e.g., ananya@university.edu"
          value={formData.email}
          onChange={(e) => {
            setFormData({ ...formData, email: e.target.value });
            if (errors.email) setErrors({ ...errors, email: undefined });
          }}
          leftIcon={<Mail size={16} />}
          helperText="We recommend using your university email for academic verification"
          error={errors.email}
        />

        {/* College / Institution */}
        <Input
          label="College or University"
          type="text"
          required
          placeholder="e.g., Stanford University / IIT Delhi"
          value={formData.institution}
          onChange={(e) => {
            setFormData({ ...formData, institution: e.target.value });
            if (errors.institution) setErrors({ ...errors, institution: undefined });
          }}
          leftIcon={<School size={16} />}
          error={errors.institution}
        />

        {/* Degree & Year Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Select
            label="Degree / Major"
            required
            options={degreeOptions}
            value={formData.degree}
            onChange={(e) => setFormData({ ...formData, degree: e.target.value })}
          />

          <Select
            label="Study Year"
            required
            options={yearOptions}
            value={formData.studyYear}
            onChange={(e) => setFormData({ ...formData, studyYear: e.target.value })}
          />
        </div>

        {/* Password & Confirm Password */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <PasswordInput
            label="Password"
            required
            autoComplete="new-password"
            placeholder="Min. 8 characters"
            value={formData.password}
            onChange={(e) => {
              setFormData({ ...formData, password: e.target.value });
              if (errors.password) setErrors({ ...errors, password: undefined });
            }}
            error={errors.password}
          />

          <PasswordInput
            label="Confirm Password"
            required
            autoComplete="new-password"
            placeholder="Re-enter password"
            value={formData.confirmPassword}
            onChange={(e) => {
              setFormData({ ...formData, confirmPassword: e.target.value });
              if (errors.confirmPassword) setErrors({ ...errors, confirmPassword: undefined });
            }}
            error={errors.confirmPassword}
          />
        </div>

        {/* Real-time Password Strength & Checklist */}
        <PasswordStrengthIndicator
          password={formData.password}
          confirmPassword={formData.confirmPassword}
        />

        {/* Acceptance of Terms & Privacy */}
        <div className="pt-1">
          <Checkbox
            label={
              <span>
                I agree to the{' '}
                <a
                  href="/terms"
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={(e) => e.stopPropagation()}
                  className="font-semibold text-[#14334A] underline hover:text-[#1E4663]"
                >
                  Terms &amp; Conditions
                </a>{' '}
                and acknowledge the{' '}
                <a
                  href="/privacy"
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={(e) => e.stopPropagation()}
                  className="font-semibold text-[#14334A] underline hover:text-[#1E4663]"
                >
                  Privacy Policy
                </a>
                .
              </span>
            }
            checked={formData.acceptTerms}
            onChange={(e) => {
              setFormData({ ...formData, acceptTerms: e.target.checked });
              if (errors.acceptTerms) setErrors({ ...errors, acceptTerms: undefined });
            }}
            error={errors.acceptTerms}
          />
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

        {/* Submit Button */}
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
            {isLoading ? 'Creating Account...' : 'Create Professional Account'}
          </Button>
        </div>

        {/* Footer Navigation Links */}
        <div className="pt-3 border-t border-[#F1F5F9] space-y-1.5 text-center text-xs">
          <p className="text-[#64748B]">
            Already have an account?{' '}
            <button
              type="button"
              onClick={onNavigateLogin}
              className="font-bold text-[#14334A] hover:text-[#70A1A8] hover:underline cursor-pointer"
            >
              Sign In Here
            </button>
          </p>

          <p className="text-[#94A3B8]">
            Represent a non-profit?{' '}
            <button
              type="button"
              onClick={onNavigateNgoRegister}
              className="font-semibold text-[#836527] hover:underline cursor-pointer"
            >
              Register Your Organization Instead
            </button>
          </p>
        </div>
      </form>
    </AuthLayout>
  );
}
