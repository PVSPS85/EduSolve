import React from 'react';
import AuthLayout from './AuthLayout';
import Button from '../ui/Button';
import { Mail, ArrowLeft } from "../ui/icons";

export interface PasswordResetSentScreenProps {
  email: string;
  role: 'student' | 'ngo';
  onNavigateHome: () => void;
  onNavigateLogin: (role: 'student' | 'ngo') => void;
}

export default function PasswordResetSentScreen({
  email,
  role,
  onNavigateHome,
  onNavigateLogin,
}: PasswordResetSentScreenProps) {
  return (
    <AuthLayout
      role={role}
      title="Check Your Inbox"
      subtitle={`We have dispatched password recovery instructions to ${email || 'your email'}.`}
      onNavigateHome={onNavigateHome}
    >
      <div className="space-y-6 text-left">
        {/* Sent Confirmation Card */}
        <div className="bg-[#FAF9F6] border border-[#E5E7EB] rounded-2xl p-5 flex items-start gap-4">
          <div className="w-10 h-10 rounded-xl bg-[#EBF4F5] text-[#14334A] flex items-center justify-center shrink-0">
            <Mail size={20} />
          </div>
          <div>
            <h4 className="text-sm font-bold text-[#14334A]">
              Recovery Email Dispatched
            </h4>
            <p className="text-xs text-[#64748B] mt-1 leading-relaxed">
              Please open the link inside the email to choose a new password. The link will expire in 60 minutes for security.
            </p>
          </div>
        </div>

        {/* Return to login */}
        <div className="pt-2">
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
      </div>
    </AuthLayout>
  );
}
