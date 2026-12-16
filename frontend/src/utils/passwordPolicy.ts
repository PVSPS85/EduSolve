export type PasswordStrengthLevel = 'weak' | 'medium' | 'strong';

export interface PasswordRuleResult {
  id: 'minLength' | 'uppercase' | 'lowercase' | 'number' | 'special';
  label: string;
  met: boolean;
}

export interface PasswordPolicyEvaluation {
  rules: PasswordRuleResult[];
  metCount: number;
  strength: PasswordStrengthLevel;
  isValid: boolean;
}

export function evaluatePasswordPolicy(password: string): PasswordPolicyEvaluation {
  const rules: PasswordRuleResult[] = [
    {
      id: 'minLength',
      label: 'Minimum 8 characters',
      met: password.length >= 8,
    },
    {
      id: 'uppercase',
      label: 'At least one uppercase letter',
      met: /[A-Z]/.test(password),
    },
    {
      id: 'lowercase',
      label: 'At least one lowercase letter',
      met: /[a-z]/.test(password),
    },
    {
      id: 'number',
      label: 'At least one number',
      met: /[0-9]/.test(password),
    },
    {
      id: 'special',
      label: 'At least one special character',
      met: /[^A-Za-z0-9]/.test(password),
    },
  ];

  const metCount = rules.filter((r) => r.met).length;
  const isValid = metCount === rules.length;

  let strength: PasswordStrengthLevel = 'weak';
  if (isValid) {
    strength = 'strong';
  } else if (password.length >= 8 && metCount >= 3) {
    strength = 'medium';
  }

  return {
    rules,
    metCount,
    strength,
    isValid,
  };
}

export function getPasswordValidationError(password: string): string | undefined {
  if (!password) {
    return 'Please create a password';
  }
  const evaluation = evaluatePasswordPolicy(password);
  if (evaluation.isValid) {
    return undefined;
  }
  const missing = evaluation.rules.filter((r) => !r.met).map((r) => r.label.toLowerCase());
  return `Password missing: ${missing.join(', ')}`;
}
