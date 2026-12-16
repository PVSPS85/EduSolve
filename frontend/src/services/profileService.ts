import { supabase } from '../lib/supabase';
import { invokeEdgeFunction } from './api';
import { StudentProfileData } from '../types';

export interface StudentSkillRecord {
  id: string;
  skill_name: string;
  proficiency: string | null;
}

export interface StudentPortfolioRecord {
  id: string;
  title: string;
  description: string | null;
  url: string;
  technologies: string[];
}

export interface StudentExperienceRecord {
  id: string;
  organization_or_project: string;
  role_title: string;
  description: string | null;
  start_date: string | null;
  end_date: string | null;
  is_current: boolean;
}

export interface StudentCertificationRecord {
  id: string;
  title: string;
  issuer: string | null;
  issue_date: string | null;
  credential_url: string | null;
}

export interface LoadedStudentProfile {
  profile: StudentProfileData;
  skills: StudentSkillRecord[];
  portfolioItems: StudentPortfolioRecord[];
  experiences: StudentExperienceRecord[];
  certifications: StudentCertificationRecord[];
  availabilityHoursPerWeek: number | null;
  rawStudyYear: number | null;
}

export interface LoadedNgoOrganization {
  id: string;
  display_name: string;
  description: string | null;
  mission: string | null;
  focus_areas: string[];
  city: string | null;
  region: string | null;
  country: string;
  website_url: string | null;
  public_contact_email: string | null;
  logo_path: string | null;
  cover_image_path: string | null;
  verification_status: string;
  project_posting_enabled: boolean;
  memberRole: string | null;
  canEdit: boolean;
}

function formatStudyYear(year: number | null | undefined): string {
  if (!year) return 'Undergraduate';
  if (year === 1) return '1st Year';
  if (year === 2) return '2nd Year';
  if (year === 3) return '3rd Year';
  if (year === 4) return '4th Year';
  return 'Graduate Developer';
}

function mapDbWorkModeToUi(mode: string | null | undefined): 'Remote' | 'Hybrid' | 'In-Person' | 'Flexible' {
  switch (mode) {
    case 'remote':
      return 'Remote';
    case 'hybrid':
      return 'Hybrid';
    case 'onsite':
      return 'In-Person';
    default:
      return 'Flexible';
  }
}

export function mapUiWorkModeToDb(mode: string): 'remote' | 'onsite' | 'hybrid' {
  switch (mode) {
    case 'In-Person':
      return 'onsite';
    case 'Hybrid':
      return 'hybrid';
    default:
      return 'remote';
  }
}

function inferPlatform(url: string): 'github' | 'portfolio' | 'linkedin' | 'demo' {
  const lower = url.toLowerCase();
  if (lower.includes('github.com')) return 'github';
  if (lower.includes('linkedin.com')) return 'linkedin';
  return 'portfolio';
}

function formatPeriod(start: string | null, end: string | null, isCurrent: boolean): string {
  const s = start ? start.slice(0, 7) : '';
  const e = isCurrent ? 'Present' : end ? end.slice(0, 7) : '';
  if (s && e) return `${s} – ${e}`;
  if (s) return s;
  return isCurrent ? 'Present' : 'Past';
}

export const profileService = {
  async fetchStudentProfile(userId: string): Promise<LoadedStudentProfile> {
    const [
      { data: baseProfile, error: baseErr },
      { data: studentRow, error: studentErr },
      { data: skillsRows, error: skillsErr },
      { data: portfolioRows, error: portfolioErr },
      { data: expRows, error: expErr },
      { data: certRows, error: certErr },
    ] = await Promise.all([
      supabase
        .from('profiles')
        .select('id, display_name, avatar_path, bio')
        .eq('id', userId)
        .maybeSingle(),
      supabase
        .from('student_profiles')
        .select(
          'user_id, institution_name, degree, study_year, preferred_work_mode, availability, availability_hours_per_week, city, country, portfolio_url, github_url',
        )
        .eq('user_id', userId)
        .maybeSingle(),
      supabase
        .from('student_skills')
        .select('id, skill_name, proficiency')
        .eq('student_id', userId)
        .order('created_at', { ascending: true }),
      supabase
        .from('student_portfolio_items')
        .select('id, title, description, url, technologies')
        .eq('student_id', userId)
        .order('sort_order', { ascending: true }),
      supabase
        .from('student_experiences')
        .select('id, organization_or_project, role_title, description, start_date, end_date, is_current')
        .eq('student_id', userId)
        .order('created_at', { ascending: false }),
      supabase
        .from('student_certifications')
        .select('id, title, issuer, issue_date, credential_url')
        .eq('student_id', userId)
        .order('created_at', { ascending: false }),
    ]);

    const firstError = baseErr || studentErr || skillsErr || portfolioErr || expErr || certErr;
    if (firstError) {
      throw new Error(firstError.message);
    }

    const skills = (skillsRows ?? []) as StudentSkillRecord[];
    const portfolioItems = (portfolioRows ?? []) as StudentPortfolioRecord[];
    const experiences = (expRows ?? []) as StudentExperienceRecord[];
    const certifications = (certRows ?? []) as StudentCertificationRecord[];

    const hours = studentRow?.availability_hours_per_week ?? null;
    const availabilityLabel = hours
      ? `${hours} hrs/week`
      : studentRow?.availability === 'available'
        ? 'Available'
        : studentRow?.availability === 'unavailable'
          ? 'Unavailable'
          : 'Limited availability';

    const profile: StudentProfileData = {
      id: userId,
      name: baseProfile?.display_name || 'Developer Volunteer',
      avatar:
        baseProfile?.avatar_path ||
        'https://images.unsplash.com/photo-1534528741775-53994a69daeb?crop=entropy&cs=tinysrgb&fit=crop&w=240&h=240',
      institution: studentRow?.institution_name || 'University not specified',
      degree: studentRow?.degree || 'Degree not specified',
      studyYear: formatStudyYear(studentRow?.study_year),
      bio: baseProfile?.bio || 'No biography added yet.',
      skills: skills.map((s) => s.skill_name),
      portfolioLinks: portfolioItems.map((item) => ({
        label: item.title,
        url: item.url,
        platform: inferPlatform(item.url),
      })),
      experience: experiences.map((exp) => ({
        role: exp.role_title,
        organization: exp.organization_or_project,
        period: formatPeriod(exp.start_date, exp.end_date, exp.is_current),
        description: exp.description || '',
      })),
      education: studentRow?.institution_name
        ? [
            {
              degree: studentRow.degree || 'Undergraduate Program',
              institution: studentRow.institution_name,
              period: formatStudyYear(studentRow.study_year),
            },
          ]
        : [],
      certifications: certifications.map((cert) => ({
        title: cert.title,
        issuer: cert.issuer || 'Verified Issuer',
        year: cert.issue_date ? cert.issue_date.slice(0, 4) : 'Issued',
      })),
      preferredCategories: [],
      availability: availabilityLabel,
      preferredWorkMode: mapDbWorkModeToUi(studentRow?.preferred_work_mode),
      completedEduSolveContributions: [],
    };

    return {
      profile,
      skills,
      portfolioItems,
      experiences,
      certifications,
      availabilityHoursPerWeek: hours,
      rawStudyYear: studentRow?.study_year ?? null,
    };
  },

  async updateStudentProfile(
    userId: string,
    updates: {
      displayName?: string;
      bio?: string;
      institutionName?: string;
      degree?: string;
      studyYear?: number | null;
      preferredWorkMode?: 'remote' | 'onsite' | 'hybrid';
      availabilityHoursPerWeek?: number | null;
      availability?: 'available' | 'limited' | 'unavailable';
    },
  ) {
    if (updates.displayName !== undefined || updates.bio !== undefined) {
      const profilePatch: Record<string, unknown> = {};
      if (updates.displayName !== undefined) profilePatch.display_name = updates.displayName.trim();
      if (updates.bio !== undefined) profilePatch.bio = updates.bio.trim();

      const { error } = await supabase.from('profiles').update(profilePatch).eq('id', userId);
      if (error) throw new Error(error.message);
    }

    const studentPatch: Record<string, unknown> = {};
    if (updates.institutionName !== undefined)
      studentPatch.institution_name = updates.institutionName.trim() || null;
    if (updates.degree !== undefined) studentPatch.degree = updates.degree.trim() || null;
    if (updates.studyYear !== undefined) studentPatch.study_year = updates.studyYear;
    if (updates.preferredWorkMode !== undefined)
      studentPatch.preferred_work_mode = updates.preferredWorkMode;
    if (updates.availabilityHoursPerWeek !== undefined)
      studentPatch.availability_hours_per_week = updates.availabilityHoursPerWeek;
    if (updates.availability !== undefined) studentPatch.availability = updates.availability;

    if (Object.keys(studentPatch).length > 0) {
      const { error } = await supabase
        .from('student_profiles')
        .upsert({ user_id: userId, ...studentPatch }, { onConflict: 'user_id' });
      if (error) throw new Error(error.message);
    }
  },

  async addStudentSkill(userId: string, skillName: string) {
    const trimmed = skillName.trim();
    if (!trimmed) throw new Error('Skill name cannot be empty.');
    const { error } = await supabase.from('student_skills').insert({
      student_id: userId,
      skill_name: trimmed,
    });
    if (error) throw new Error(error.message);
  },

  async deleteStudentSkill(skillId: string) {
    const { error } = await supabase.from('student_skills').delete().eq('id', skillId);
    if (error) throw new Error(error.message);
  },

  async addPortfolioItem(
    userId: string,
    item: { title: string; url: string; description?: string },
  ) {
    const { error } = await supabase.from('student_portfolio_items').insert({
      student_id: userId,
      title: item.title.trim(),
      url: item.url.trim(),
      description: item.description?.trim() || null,
    });
    if (error) throw new Error(error.message);
  },

  async updatePortfolioItem(
    itemId: string,
    item: { title: string; url: string; description?: string },
  ) {
    const { error } = await supabase
      .from('student_portfolio_items')
      .update({
        title: item.title.trim(),
        url: item.url.trim(),
        description: item.description?.trim() || null,
      })
      .eq('id', itemId);
    if (error) throw new Error(error.message);
  },

  async deletePortfolioItem(itemId: string) {
    const { error } = await supabase.from('student_portfolio_items').delete().eq('id', itemId);
    if (error) throw new Error(error.message);
  },

  async addExperience(
    userId: string,
    exp: {
      role_title: string;
      organization_or_project: string;
      description?: string;
      start_date?: string | null;
      end_date?: string | null;
      is_current?: boolean;
    },
  ) {
    const { error } = await supabase.from('student_experiences').insert({
      student_id: userId,
      role_title: exp.role_title.trim(),
      organization_or_project: exp.organization_or_project.trim(),
      description: exp.description?.trim() || null,
      start_date: exp.start_date || null,
      end_date: exp.is_current ? null : exp.end_date || null,
      is_current: Boolean(exp.is_current),
    });
    if (error) throw new Error(error.message);
  },

  async deleteExperience(expId: string) {
    const { error } = await supabase.from('student_experiences').delete().eq('id', expId);
    if (error) throw new Error(error.message);
  },

  async addCertification(
    userId: string,
    cert: { title: string; issuer?: string; issue_date?: string | null; credential_url?: string },
  ) {
    const { error } = await supabase.from('student_certifications').insert({
      student_id: userId,
      title: cert.title.trim(),
      issuer: cert.issuer?.trim() || null,
      issue_date: cert.issue_date || null,
      credential_url: cert.credential_url?.trim() || null,
    });
    if (error) throw new Error(error.message);
  },

  async deleteCertification(certId: string) {
    const { error } = await supabase.from('student_certifications').delete().eq('id', certId);
    if (error) throw new Error(error.message);
  },

  async fetchNgoOrganization(
    userId: string | null,
    organizationId?: string,
  ): Promise<LoadedNgoOrganization | null> {
    if (organizationId) {
      const { data: org, error } = await supabase
        .from('organizations')
        .select(
          'id, display_name, description, mission, focus_areas, city, region, country, website_url, public_contact_email, logo_path, cover_image_path, verification_status, project_posting_enabled',
        )
        .eq('id', organizationId)
        .maybeSingle();
      if (error) throw new Error(error.message);
      if (!org) return null;

      let memberRole: string | null = null;
      if (userId) {
        const { data: mem } = await supabase
          .from('organization_members')
          .select('role, status')
          .eq('organization_id', organizationId)
          .eq('user_id', userId)
          .eq('status', 'active')
          .maybeSingle();
        memberRole = mem?.role ?? null;
      }

      return {
        ...(org as Omit<LoadedNgoOrganization, 'memberRole' | 'canEdit'>),
        focus_areas: org.focus_areas ?? [],
        memberRole,
        canEdit: memberRole === 'owner' || memberRole === 'manager',
      };
    }

    if (!userId) return null;

    const { data: membership, error } = await supabase
      .from('organization_members')
      .select(
        'role, status, organizations(id, display_name, description, mission, focus_areas, city, region, country, website_url, public_contact_email, logo_path, cover_image_path, verification_status, project_posting_enabled)',
      )
      .eq('user_id', userId)
      .eq('status', 'active')
      .limit(1)
      .maybeSingle();

    if (error) throw new Error(error.message);
    if (!membership || !membership.organizations) return null;

    const org = membership.organizations as unknown as Omit<
      LoadedNgoOrganization,
      'memberRole' | 'canEdit'
    >;

    return {
      ...org,
      focus_areas: org.focus_areas ?? [],
      memberRole: membership.role,
      canEdit: membership.role === 'owner' || membership.role === 'manager',
    };
  },

  async updateNgoOrganization(
    organizationId: string,
    updates: {
      display_name?: string;
      description?: string | null;
      mission?: string | null;
      focus_areas?: string[];
      city?: string | null;
      region?: string | null;
      country?: string;
      website_url?: string | null;
      public_contact_email?: string | null;
    },
  ) {
    const res = await invokeEdgeFunction<
      { organization: Omit<LoadedNgoOrganization, 'memberRole' | 'canEdit'> },
      { organization_id: string; changes: typeof updates }
    >('organization-update', {
      organization_id: organizationId,
      changes: updates,
    });
    return res.organization;
  },
};
