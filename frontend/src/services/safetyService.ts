import { supabase } from '../lib/supabase';
import { invokeEdgeFunction } from './api';

export type SafetyReportCategory =
  | 'suspicious_request'
  | 'personal_information'
  | 'harassment'
  | 'misleading_project'
  | 'impersonation'
  | 'inappropriate_content'
  | 'other';

export interface CreateSafetyReportInput {
  category: SafetyReportCategory;
  description: string;
  target_user_id?: string | null;
  conversation_id?: string | null;
  message_id?: string | null;
  project_id?: string | null;
  review_id?: string | null;
}

export interface SafetyReportRecord {
  id: string;
  reporter_id: string;
  category: SafetyReportCategory;
  description: string;
  target_user_id: string | null;
  conversation_id: string | null;
  message_id: string | null;
  project_id: string | null;
  review_id: string | null;
  status: string;
  created_at: string;
}

export interface UserBlockRecord {
  id: string;
  blocker_id: string;
  blocked_user_id: string;
  reason: string | null;
  created_at: string;
}

export const safetyService = {
  async createReport(input: CreateSafetyReportInput): Promise<SafetyReportRecord> {
    const res = await invokeEdgeFunction<
      { report: SafetyReportRecord },
      CreateSafetyReportInput
    >('safety-report-create', input);
    return res.report;
  },

  async blockUser(blockedUserId: string, reason?: string | null): Promise<UserBlockRecord> {
    const res = await invokeEdgeFunction<
      { block: UserBlockRecord },
      { blocked_user_id: string; reason?: string | null }
    >('user-block', {
      blocked_user_id: blockedUserId,
      reason: reason?.trim() || null,
    });
    return res.block;
  },

  async unblockUser(blockedUserId: string): Promise<{ message: string }> {
    return invokeEdgeFunction<{ message: string }, { blocked_user_id: string }>(
      'user-unblock',
      { blocked_user_id: blockedUserId },
    );
  },

  async fetchBlockedUserIds(): Promise<string[]> {
    const { data, error } = await supabase
      .from('user_blocks')
      .select('blocked_user_id');
    if (error) throw new Error(error.message);
    return (data ?? []).map((row) => row.blocked_user_id as string);
  },

  async fetchOtherConversationParticipant(
    conversationId: string,
    currentUserId: string,
  ): Promise<string | null> {
    const { data, error } = await supabase
      .from('conversation_members')
      .select('user_id')
      .eq('conversation_id', conversationId);
    if (error) throw new Error(error.message);
    const other = (data ?? []).find((row) => row.user_id !== currentUserId);
    return (other?.user_id as string) ?? null;
  },
};
