import React from 'react';
import { CheckCircle2 } from "../ui/icons";
import { evaluatePasswordPolicy, PasswordStrengthLevel } from '../../utils/passwordPolicy';

export interface PasswordStrengthIndicatorProps {
  password: string;
  confirmPassword?: string;
}

const STRENGTH_META: Record<
  PasswordStrengthLevel,
  { label: string; textClass: string; barClass: string; activeBars: number }
> = {
  weak: {
    label: 'Weak',
    textClass: 'text-[#DC2626]',
    barClass: 'bg-[#EA4335]',
    activeBars: 1,
  },
  medium: {
    label: 'Medium',
    textClass: 'text-[#B45309]',
    barClass: 'bg-[#F59E0B]',
    activeBars: 2,
  },
  strong: {
    label: 'Strong',
    textClass: 'text-[#15803D]',
    barClass: 'bg-[#22C55E]',
    activeBars: 3,
  },
};

export default function PasswordStrengthIndicator({
  password,
  confirmPassword,
}: PasswordStrengthIndicatorProps) {
  const evaluation = evaluatePasswordPolicy(password);
  const meta = STRENGTH_META[evaluation.strength];
  const hasTyped = password.length > 0;
  const showConfirmCheck = typeof confirmPassword === 'string' && confirmPassword.length > 0;
  const passwordsMatch = hasTyped && password === confirmPassword;

  return (
    <div
      className="bg-[#FAF9F6] border border-[#E5E7EB] rounded-xl p-3 space-y-2.5 text-left"
      aria-live="polite"
    >
      {/* Strength Header & 3-Step Meter */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-xs">
          <span className="font-semibold text-[#14334A]">Password strength</span>
          <span className={`font-bold ${hasTyped ? meta.textClass : 'text-[#64748B]'}`}>
            {hasTyped ? meta.label : 'Not entered'}
          </span>
        </div>

        <div className="grid grid-cols-3 gap-1.5" role="progressbar" aria-valuenow={hasTyped ? meta.activeBars : 0} aria-valuemin={0} aria-valuemax={3} aria-label="Password strength">
          {[1, 2, 3].map((step) => {
            const isFilled = hasTyped && step <= meta.activeBars;
            return (
              <div
                key={step}
                className={`h-1.5 rounded-full transition-colors duration-200 ${
                  isFilled ? meta.barClass : 'bg-[#E2E8F0]'
                }`}
              />
            );
          })}
        </div>
      </div>

      {/* Live 5-Rule Checklist */}
      <ul className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-[11px]">
        {evaluation.rules.map((rule) => (
          <li
            key={rule.id}
            className={`flex items-center gap-1.5 transition-colors ${
              rule.met ? 'text-[#15803D] font-medium' : 'text-[#64748B]'
            }`}
          >
            {rule.met ? (
              <CheckCircle2 size={13} className="text-[#16A34A] shrink-0" />
            ) : (
              <span
                className="w-3 h-3 rounded-full border border-[#CBD5E1] bg-white shrink-0 inline-block"
                aria-hidden="true"
              />
            )}
            <span>{rule.label}</span>
          </li>
        ))}
      </ul>

      {/* Live Confirmation Match Feedback */}
      {showConfirmCheck && (
        <div
          className={`pt-1.5 border-t border-[#E5E7EB] text-[11px] font-medium flex items-center gap-1.5 ${
            passwordsMatch ? 'text-[#15803D]' : 'text-[#DC2626]'
          }`}
        >
          {passwordsMatch ? (
            <>
              <CheckCircle2 size={13} className="text-[#16A34A] shrink-0" />
              <span>Passwords match</span>
            </>
          ) : (
            <span>• Passwords do not match</span>
          )}
        </div>
      )}
    </div>
  );
}
