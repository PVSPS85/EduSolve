import React from 'react';
import { ArrowLeft, FileText, ShieldCheck } from '../ui/icons';

interface PrivacyPolicyPageProps {
  onBack: () => void;
  onNavigateTerms: () => void;
}

const SECTIONS = [
  {
    title: '1. Information Collected During Registration',
    body: [
      'When you register for an EduSolve account, we collect your email address, password (managed by Supabase Auth), display name, and account role (Professional or NPO).',
      'For Professionals, registration also collects institution name, degree, and study year. For NPOs, registration collects organization name, registration type, registration identifier, and official organization email.',
      'We also record your Terms & Conditions and Privacy Policy acceptance flags and timestamps in your authentication metadata, and use Cloudflare Turnstile CAPTCHA tokens to help prevent automated abuse.',
    ],
  },
  {
    title: '2. Profile & Account Information',
    body: [
      'Professionals can maintain profile details including skills, portfolio items, experience entries, and certifications.',
      'NPO representatives maintain organization profile information such as organization summary, mission, location, and verification status.',
    ],
  },
  {
    title: '3. Project, Team & Messaging Data',
    body: [
      'We store project problem briefs, applications, application decisions, workspace memberships, team invitations, tasks, daily progress updates, and activity logs.',
      'Direct and project-team messages, read states, notifications, user blocks, and safety reports are stored in our PostgreSQL database to support collaboration and platform safety.',
    ],
  },
  {
    title: '4. Uploaded Files & Attachments',
    body: [
      'Files uploaded to project workspaces and attachments sent in messages are stored in private Supabase Storage buckets (workspace-files and message-attachments) with metadata records in PostgreSQL.',
      'Access to stored files is mediated through authenticated requests and time-limited signed URLs restricted to authorized workspace or conversation participants.',
    ],
  },
  {
    title: '5. How Information Is Stored & Used',
    body: [
      'Account authentication is handled by Supabase Auth, structured application data is stored in Supabase PostgreSQL, and files are stored in Supabase Storage.',
      'We use this data to authenticate users, verify emails via 6-digit OTP codes, match Professionals with NPO projects, operate workspaces and messaging, and enforce safety controls.',
      'When you invoke optional AI assistance features (such as problem structuring, project recommendations, profile summaries, or chat summaries), relevant authorized context is sent to EduSolve’s AI service to generate the requested output.',
    ],
  },
  {
    title: '6. Who Can Access Information',
    body: [
      'Published project briefs and associated NPO organization details are visible on the project feed.',
      'Database Row-Level Security (RLS) policies and server-side Edge Functions restrict private records—such as applications, workspaces, tasks, files, and messages—to authorized owners, NPO representatives, workspace teammates, and conversation participants.',
    ],
  },
  {
    title: '7. Data Security & Retention',
    body: [
      'EduSolve uses authenticated JWT sessions, PostgreSQL Row-Level Security policies, and server-side authorization checks in Supabase Edge Functions.',
      'We do not claim third-party security certifications or custom end-to-end message encryption beyond standard transport and infrastructure protections.',
      'Operational Confirmation Note: Specific data retention schedules, automated backup lifecycles, and archival policies should be formally confirmed by the EduSolve operators before production deployment.',
    ],
  },
  {
    title: '8. User Rights & Account Deletion',
    body: [
      'You can view and update your profile, skills, and organization details directly within your Profile settings.',
      'Operational Confirmation Note: Automated self-service account deletion is not currently implemented in the user interface; requests to export or delete account data must be handled by platform administrators/support until self-service deletion is added.',
    ],
  },
  {
    title: '9. Contact & Privacy-Related Queries',
    body: [
      'If you have questions about how your data is handled or wish to request data correction or deletion, please contact the EduSolve team through the Contact Support option in the footer.',
      'Legal Confirmation Note: A dedicated privacy officer email address and jurisdiction-specific statutory notices (if applicable) should be confirmed prior to public production release.',
    ],
  },
];

export default function PrivacyPolicyPage({
  onBack,
  onNavigateTerms,
}: PrivacyPolicyPageProps) {
  return (
    <div className="pt-24 pb-16 px-4 sm:px-6 lg:px-8">
        <div className="max-w-4xl mx-auto space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-2 text-xs font-semibold text-[#526575] hover:text-[#14334A] transition-colors cursor-pointer"
            >
              <ArrowLeft size={14} />
              <span>Back to EduSolve</span>
            </button>

            <button
              type="button"
              onClick={onNavigateTerms}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1E4663] hover:underline cursor-pointer"
            >
              <FileText size={14} />
              <span>Read Terms &amp; Conditions</span>
            </button>
          </div>

          <div className="bg-white rounded-3xl border border-[#E5E7EB] p-6 sm:p-10 shadow-xs space-y-8">
            <header className="pb-6 border-b border-[#E5E7EB] space-y-3">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#EBF4F5] text-[#14334A] text-xs font-bold">
                <ShieldCheck size={14} className="text-[#70A1A8]" />
                <span>Data &amp; Privacy</span>
              </div>
              <h1 className="text-2xl sm:text-3xl font-extrabold text-[#14334A] tracking-tight">
                Privacy Policy
              </h1>
              <p className="text-sm text-[#526575] leading-relaxed">
                Effective Date: December 16, 2026 · Describes how EduSolve collects, uses, stores, and protects account and project data.
              </p>
            </header>

            <div className="space-y-6">
              {SECTIONS.map((section) => (
                <section key={section.title} className="space-y-2">
                  <h2 className="text-base sm:text-lg font-bold text-[#14334A]">{section.title}</h2>
                  {section.body.map((paragraph, idx) => (
                    <p key={idx} className="text-sm text-[#4A6278] leading-relaxed">
                      {paragraph}
                    </p>
                  ))}
                </section>
              ))}
            </div>
          </div>
        </div>
    </div>
  );
}
