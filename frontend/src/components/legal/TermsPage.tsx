import React from 'react';
import { ArrowLeft, FileText, ShieldCheck } from '../ui/icons';

interface TermsPageProps {
  onBack: () => void;
  onNavigatePrivacy: () => void;
}

const SECTIONS = [
  {
    title: '1. Scope & Covered Users',
    body: [
      'These Terms & Conditions govern access to and use of the EduSolve platform by both Professionals (skilled contributors and volunteers) and Non-Profit Organizations (NPOs) and their authorized representatives.',
      'By creating an account or checking the acceptance box during registration, you agree to be bound by these Terms & Conditions and acknowledge our Privacy Policy.',
    ],
  },
  {
    title: '2. Account Responsibilities & Verification',
    body: [
      'You are responsible for providing accurate registration details, maintaining the confidentiality of your password, and completing email OTP verification.',
      'NPO accounts must represent legitimate organizations and provide accurate registration details (such as registration type and identifier) for verification review before publishing problem briefs.',
      'You are responsible for all activity occurring under your account and must notify EduSolve support promptly if you suspect unauthorized access.',
    ],
  },
  {
    title: '3. Acceptable Use & Community Standards',
    body: [
      'EduSolve is designed for good-faith collaboration on educational, digital literacy, and community-impact projects.',
      'All users must communicate respectfully, honor agreed timelines where feasible, and use platform tools solely for legitimate project discovery, scoping, and collaboration.',
    ],
  },
  {
    title: '4. Collaboration, Project Participation & Non-Employment',
    body: [
      'NPOs publish community problem briefs describing real-world challenges. Professionals may browse published briefs and submit applications.',
      'Participation on EduSolve does not by itself create an employment, agency, partnership, or fiduciary relationship between EduSolve and any Professional or NPO, nor between an NPO and a Professional unless separately agreed in writing by those parties.',
      'In accordance with EduSolve collaboration principles, Professionals should not be required to pay fees or incur out-of-pocket expenses to participate in a listed project.',
    ],
  },
  {
    title: '5. Messaging, Safety & Reporting',
    body: [
      'Direct and project-team messaging is provided to coordinate applications and workspace deliverables. Users may block other users or submit safety reports for inappropriate conduct.',
      'EduSolve may review safety reports and take moderation actions, including restricting messaging or suspending accounts.',
    ],
  },
  {
    title: '6. File Uploads & Deliverables',
    body: [
      'Workspace members may upload deliverables and conversation attachments within supported file type and size limits.',
      'You represent that you have the right to upload any files you submit and that your uploads do not contain malware, illegal material, or unauthorized third-party confidential data.',
    ],
  },
  {
    title: '7. Intellectual Property',
    body: [
      'Users retain ownership of pre-existing materials and portfolio work they bring to the platform.',
      'Ownership, licensing, or open-source release terms for newly created project deliverables should be agreed directly between the collaborating NPO and Professionals in the project brief or workspace.',
      'By submitting content (such as problem briefs, profile entries, and messages), you grant EduSolve a limited license to host, display, and process that content as needed to operate the platform.',
    ],
  },
  {
    title: '8. Prohibited Activities',
    body: [
      'Users must not: (a) impersonate another person or organization; (b) bypass authentication, CAPTCHA, or access controls; (c) scrape, spam, or harvest user data; (d) upload malicious code; or (e) use the platform for commercial solicitation unrelated to community projects.',
    ],
  },
  {
    title: '9. Account Suspension & Termination',
    body: [
      'EduSolve may suspend or terminate access if an account violates these Terms, fails verification, poses a safety risk, or remains inactive or compromised.',
      'You may stop using the platform at any time. For account closure requests, please contact platform support.',
    ],
  },
  {
    title: '10. Liability Limitations',
    body: [
      'To the maximum extent permitted by applicable law, EduSolve is provided on an "as is" and "as available" basis without warranties of uninterrupted availability, project outcomes, or user conduct.',
      'EduSolve is not liable for indirect, incidental, or consequential damages arising from project collaborations, user-submitted content, or third-party service interruptions.',
    ],
  },
  {
    title: '11. Changes to Terms & Legal Confirmation Notice',
    body: [
      'EduSolve may update these Terms & Conditions from time to time. Material changes will be reflected by an updated effective date on this page.',
      'Operational & Legal Confirmation Note: Specific governing law jurisdiction, formal legal entity name, and designated legal contact address must be confirmed by the EduSolve project operators prior to public production launch.',
    ],
  },
];

export default function TermsPage({
  onBack,
  onNavigatePrivacy,
}: TermsPageProps) {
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
              onClick={onNavigatePrivacy}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1E4663] hover:underline cursor-pointer"
            >
              <ShieldCheck size={14} />
              <span>Read Privacy Policy</span>
            </button>
          </div>

          <div className="bg-white rounded-3xl border border-[#E5E7EB] p-6 sm:p-10 shadow-xs space-y-8">
            <header className="pb-6 border-b border-[#E5E7EB] space-y-3">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#EBF4F5] text-[#14334A] text-xs font-bold">
                <FileText size={14} className="text-[#70A1A8]" />
                <span>Platform Governance</span>
              </div>
              <h1 className="text-2xl sm:text-3xl font-extrabold text-[#14334A] tracking-tight">
                Terms &amp; Conditions
              </h1>
              <p className="text-sm text-[#526575] leading-relaxed">
                Effective Date: December 16, 2026 · Applies to all Professionals, NPOs, and visitors using EduSolve.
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
