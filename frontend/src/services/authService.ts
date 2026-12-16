import { Session, User } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase';
import { NgoRegistrationData, StudentRegistrationData } from '../types';

export type ResolvedUserRole = 'student' | 'ngo' | 'admin' | null;

export interface ResolvedProfileState {
  role: ResolvedUserRole;
  displayName: string;
  profileCompleted: boolean;
  studentProfile: {
    user_id: string;
    institution_name: string | null;
    degree: string | null;
    study_year: number | null;
    preferred_work_mode: string | null;
    availability: string | null;
    availability_hours_per_week: number | null;
    city: string | null;
    country: string | null;
  } | null;
  organization: {
    id: string;
    display_name: string;
    verification_status: string;
    project_posting_enabled: boolean;
    member_role: string;
  } | null;
}

type DbRegistrationType = 'ngo_darpan' | 'section_8_company' | 'trust' | 'society' | 'other';

function mapRegistrationType(uiValue: string): DbRegistrationType {
  switch (uiValue) {
    case 'ngo-darpan':
      return 'ngo_darpan';
    case 'section-8':
      return 'section_8_company';
    case 'registered-trust':
      return 'trust';
    case 'registered-society':
      return 'society';
    default:
      return 'other';
  }
}

function mapStudyYear(uiValue: string): number {
  switch (uiValue) {
    case '1st-year':
      return 1;
    case '2nd-year':
      return 2;
    case '3rd-year':
      return 3;
    case '4th-year':
      return 4;
    case 'graduate':
      return 5;
    default:
      return 1;
  }
}

export const authService = {
  /**
   * Resolve authoritative role and profile from PostgreSQL tables under RLS.
   * Never trusts user-editable metadata alone for authorization roles.
   */
  async resolveUserRoleAndProfile(user: User): Promise<ResolvedProfileState> {
    const [{ data: baseProfile }, { data: adminRow }, { data: orgMember }, { data: studentRow }] =
      await Promise.all([
        supabase
          .from('profiles')
          .select('id, display_name')
          .eq('id', user.id)
          .maybeSingle(),
        supabase
          .from('platform_admins')
          .select('user_id')
          .eq('user_id', user.id)
          .maybeSingle(),
        supabase
          .from('organization_members')
          .select(
            'organization_id, role, status, organizations(id, display_name, verification_status, project_posting_enabled)',
          )
          .eq('user_id', user.id)
          .eq('status', 'active')
          .limit(1)
          .maybeSingle(),
        supabase
          .from('student_profiles')
          .select(
            'user_id, institution_name, degree, study_year, preferred_work_mode, availability, availability_hours_per_week, city, country',
          )
          .eq('user_id', user.id)
          .maybeSingle(),
      ]);

    const fallbackName =
      baseProfile?.display_name ||
      (typeof user.user_metadata?.display_name === 'string' && user.user_metadata.display_name) ||
      user.email?.split('@')[0] ||
      'EduSolve Member';

    if (adminRow) {
      return {
        role: 'admin',
        displayName: fallbackName,
        profileCompleted: true,
        studentProfile: null,
        organization: null,
      };
    }

    if (orgMember) {
      const orgRaw = orgMember.organizations as unknown as {
        id: string;
        display_name: string;
        verification_status: string;
        project_posting_enabled: boolean;
      } | null;

      return {
        role: 'ngo',
        displayName: orgRaw?.display_name || fallbackName,
        profileCompleted: Boolean(orgRaw),
        studentProfile: null,
        organization: orgRaw
          ? {
              id: orgRaw.id,
              display_name: orgRaw.display_name,
              verification_status: orgRaw.verification_status,
              project_posting_enabled: orgRaw.project_posting_enabled,
              member_role: orgMember.role,
            }
          : null,
      };
    }

    if (studentRow) {
      return {
        role: 'student',
        displayName: fallbackName,
        profileCompleted: Boolean(studentRow.institution_name && studentRow.degree),
        studentProfile: studentRow,
        organization: null,
      };
    }

    return {
      role: null,
      displayName: fallbackName,
      profileCompleted: false,
      studentProfile: null,
      organization: null,
    };
  },

  async signInWithPassword(
    email: string,
    password: string,
    expectedRole?: 'student' | 'ngo',
    captchaToken?: string,
  ) {
    const { data, error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
      options: captchaToken ? { captchaToken } : undefined,
    });

    if (error || !data.user || !data.session) {
      throw new Error(error?.message || 'Invalid credentials. Please verify your email and password.');
    }

    const resolved = await this.resolveUserRoleAndProfile(data.user);

    if (expectedRole && resolved.role && resolved.role !== expectedRole && resolved.role !== 'admin') {
      await supabase.auth.signOut();
      throw new Error(
        expectedRole === 'student'
          ? 'This account is registered as an NGO Partner. Please sign in through the NGO Partner Portal.'
          : 'This account is registered as a Developer. Please sign in through the Developer Portal.',
      );
    }

    return {
      user: data.user,
      session: data.session,
      resolved,
    };
  },

  async studentRegister(
    data: StudentRegistrationData,
    captchaToken?: string,
  ): Promise<{
    needsEmailVerification: boolean;
    session: Session | null;
  }> {
    const acceptedAt = new Date().toISOString();
    const { data: signUpData, error } = await supabase.auth.signUp({
      email: data.email.trim(),
      password: data.password,
      options: {
        data: {
          display_name: data.fullName.trim(),
          pending_role: 'student',
          institution_name: data.institution.trim(),
          degree: data.degree,
          study_year: mapStudyYear(data.studyYear),
          ...(data.acceptTerms
            ? {
                terms_accepted: true,
                terms_accepted_at: acceptedAt,
                terms_version: '2026-12-16',
                privacy_accepted: true,
                privacy_accepted_at: acceptedAt,
              }
            : {}),
        },
        ...(captchaToken ? { captchaToken } : {}),
      },
    });

    if (error) {
      throw new Error(error.message);
    }

    if (signUpData.user && signUpData.session) {
      await this.completePendingOnboarding(signUpData.user, { student: data });
      return { needsEmailVerification: false, session: signUpData.session };
    }

    return { needsEmailVerification: true, session: null };
  },

  async ngoRegister(
    data: NgoRegistrationData,
    captchaToken?: string,
  ): Promise<{
    needsEmailVerification: boolean;
    session: Session | null;
  }> {
    const acceptedAt = new Date().toISOString();
    const { data: signUpData, error } = await supabase.auth.signUp({
      email: data.email.trim(),
      password: data.password,
      options: {
        data: {
          display_name: data.representativeName.trim(),
          pending_role: 'ngo',
          organization_name: data.organizationName.trim(),
          registration_type: mapRegistrationType(data.registrationType),
          registration_identifier: data.registrationNumber.trim(),
          official_email: data.email.trim(),
          ...(data.acceptTerms
            ? {
                terms_accepted: true,
                terms_accepted_at: acceptedAt,
                terms_version: '2026-12-16',
                privacy_accepted: true,
                privacy_accepted_at: acceptedAt,
              }
            : {}),
        },
        ...(captchaToken ? { captchaToken } : {}),
      },
    });

    if (error) {
      throw new Error(error.message);
    }

    if (signUpData.user && signUpData.session) {
      await this.completePendingOnboarding(signUpData.user, { ngo: data });
      return { needsEmailVerification: false, session: signUpData.session };
    }

    return { needsEmailVerification: true, session: null };
  },

  async completePendingOnboarding(
    user: User,
    fallback?: { student?: StudentRegistrationData | null; ngo?: NgoRegistrationData | null },
  ) {
    const meta = (user.user_metadata || {}) as Record<string, unknown>;
    const pendingRole = meta.pending_role as string | undefined;

    if (pendingRole === 'student' || fallback?.student) {
      const institution =
        (meta.institution_name as string | undefined) || fallback?.student?.institution?.trim();
      const degree = (meta.degree as string | undefined) || fallback?.student?.degree;
      const studyYear =
        (meta.study_year as number | undefined) ??
        (fallback?.student ? mapStudyYear(fallback.student.studyYear) : undefined);

      if (institution) {
        await supabase.from('student_profiles').upsert(
          {
            user_id: user.id,
            institution_name: institution,
            degree: degree || null,
            study_year: studyYear ?? null,
          },
          { onConflict: 'user_id' },
        );
      }
      return;
    }

    if (pendingRole === 'ngo' || fallback?.ngo) {
      const { data: existingMembership } = await supabase
        .from('organization_members')
        .select('id')
        .eq('user_id', user.id)
        .limit(1)
        .maybeSingle();

      if (existingMembership?.id) return;

      const orgName =
        (meta.organization_name as string | undefined) || fallback?.ngo?.organizationName?.trim();
      const regType =
        (meta.registration_type as string | undefined) ||
        (fallback?.ngo ? mapRegistrationType(fallback.ngo.registrationType) : 'other');
      const regId =
        (meta.registration_identifier as string | undefined) ||
        fallback?.ngo?.registrationNumber?.trim();
      const officialEmail =
        (meta.official_email as string | undefined) || fallback?.ngo?.email?.trim() || user.email;

      if (orgName && regId && officialEmail) {
        const { error: orgErr } = await supabase.rpc('create_organization', {
          p_display_name: orgName,
          p_legal_name: orgName,
          p_registration_type: regType,
          p_registration_identifier: regId,
          p_official_email: officialEmail,
        });
        if (orgErr) {
          throw new Error(orgErr.message);
        }
      }
    }
  },

  async verifyEmailOtp(
    email: string,
    token: string,
    fallback?: { student?: StudentRegistrationData | null; ngo?: NgoRegistrationData | null },
  ) {
    const { data, error } = await supabase.auth.verifyOtp({
      email: email.trim(),
      token: token.trim(),
      type: 'signup',
    });
    if (error) {
      const msg = error.message.toLowerCase();
      if (msg.includes('expired')) {
        throw new Error('This verification code has expired. Please request a new code.');
      }
      if (msg.includes('invalid') || msg.includes('token')) {
        throw new Error('Invalid or expired 6-digit verification code. Please check your inbox and try again.');
      }
      throw new Error(error.message);
    }

    if (data.user) {
      await this.completePendingOnboarding(data.user, fallback);
    }

    return data;
  },

  async resendVerificationEmail(email: string) {
    const { error } = await supabase.auth.resend({
      type: 'signup',
      email: email.trim(),
    });
    if (error) {
      throw new Error(error.message);
    }
  },

  async requestPasswordReset(email: string, captchaToken?: string) {
    const redirectTo =
      typeof window !== 'undefined' ? `${window.location.origin}/reset-password` : undefined;
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo,
      ...(captchaToken ? { captchaToken } : {}),
    });
    if (error) {
      throw new Error(error.message);
    }
  },

  async updatePassword(newPassword: string) {
    const { data, error } = await supabase.auth.updateUser({
      password: newPassword,
    });
    if (error) {
      throw new Error(error.message);
    }
    return data;
  },

  async logout() {
    localStorage.removeItem('edusolve_token');
    const { error } = await supabase.auth.signOut();
    if (error) {
      throw new Error(error.message);
    }
  },
};
