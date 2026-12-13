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

  async signInWithPassword(email: string, password: string, expectedRole?: 'student' | 'ngo') {
    const { data, error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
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
          : 'This account is registered as a Student. Please sign in through the Student Portal.',
      );
    }

    return {
      user: data.user,
      session: data.session,
      resolved,
    };
  },

  async studentRegister(data: StudentRegistrationData): Promise<{
    needsEmailVerification: boolean;
    session: Session | null;
  }> {
    const { data: signUpData, error } = await supabase.auth.signUp({
      email: data.email.trim(),
      password: data.password,
      options: {
        data: {
          display_name: data.fullName.trim(),
        },
      },
    });

    if (error) {
      throw new Error(error.message);
    }

    if (signUpData.user && signUpData.session) {
      await supabase.from('student_profiles').upsert(
        {
          user_id: signUpData.user.id,
          institution_name: data.institution.trim(),
          degree: data.degree,
          study_year: mapStudyYear(data.studyYear),
        },
        { onConflict: 'user_id' },
      );
      return { needsEmailVerification: false, session: signUpData.session };
    }

    return { needsEmailVerification: true, session: null };
  },

  async ngoRegister(data: NgoRegistrationData): Promise<{
    needsEmailVerification: boolean;
    session: Session | null;
  }> {
    const { data: signUpData, error } = await supabase.auth.signUp({
      email: data.email.trim(),
      password: data.password,
      options: {
        data: {
          display_name: data.representativeName.trim(),
        },
      },
    });

    if (error) {
      throw new Error(error.message);
    }

    if (signUpData.user && signUpData.session) {
      const { error: orgErr } = await supabase.rpc('create_organization', {
        p_display_name: data.organizationName.trim(),
        p_legal_name: data.organizationName.trim(),
        p_registration_type: mapRegistrationType(data.registrationType),
        p_registration_identifier: data.registrationNumber.trim(),
        p_official_email: data.email.trim(),
      });
      if (orgErr) {
        throw new Error(orgErr.message);
      }
      return { needsEmailVerification: false, session: signUpData.session };
    }

    return { needsEmailVerification: true, session: null };
  },

  async verifyEmailOtp(email: string, token: string) {
    const { data, error } = await supabase.auth.verifyOtp({
      email: email.trim(),
      token: token.trim(),
      type: 'signup',
    });
    if (error) {
      throw new Error(error.message);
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

  async requestPasswordReset(email: string) {
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim());
    if (error) {
      throw new Error(error.message);
    }
  },

  async logout() {
    localStorage.removeItem('edusolve_token');
    const { error } = await supabase.auth.signOut();
    if (error) {
      throw new Error(error.message);
    }
  },
};
