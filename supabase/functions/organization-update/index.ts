/**
 * Edge Function: organization-update
 *
 * Updates permitted public profile fields for an organization owned or managed by the caller.
 * Security validations:
 * 1. Authenticates caller JWT via requireAuth().
 * 2. Verifies active organization_members row with role 'owner' or 'manager' for the target organization.
 * 3. Rejects unallowlisted/restricted fields (verification_status, project_posting_enabled, id, slug, created_by) via Zod .strict().
 * 4. Validates URL, email, array, and length constraints matching public.organizations.
 * 5. Uses service-role client strictly after server-side authorization succeeds.
 */

import { handleCorsPreflight } from '../_shared/cors.ts';
import { createErrorResponse, createSuccessResponse, AppError } from '../_shared/errors.ts';
import { requireAuth } from '../_shared/auth.ts';
import { createUserClient, createServiceRoleClient } from '../_shared/supabaseClient.ts';
import { validateRequestBody, z, CommonSchemas } from '../_shared/validation.ts';

const safeWebsiteUrl = z
  .string()
  .trim()
  .max(500, { message: 'Website URL must be 500 characters or fewer.' })
  .refine(
    (val) => {
      try {
        const parsed = new URL(val);
        return parsed.protocol === 'https:' || parsed.protocol === 'http:';
      } catch {
        return false;
      }
    },
    { message: 'Website URL must be a valid http:// or https:// URL.' },
  )
  .nullable()
  .optional();

const OrganizationUpdateSchema = z
  .object({
    organization_id: CommonSchemas.uuid,
    changes: z
      .object({
        display_name: z
          .string()
          .trim()
          .min(2, { message: 'Organization name must be at least 2 characters.' })
          .max(200, { message: 'Organization name must be 200 characters or fewer.' })
          .optional(),
        description: z
          .string()
          .trim()
          .max(4000, { message: 'Description must be 4000 characters or fewer.' })
          .nullable()
          .optional(),
        mission: z
          .string()
          .trim()
          .max(2000, { message: 'Mission statement must be 2000 characters or fewer.' })
          .nullable()
          .optional(),
        focus_areas: z
          .array(z.string().trim().min(1).max(80))
          .max(20, { message: 'Maximum of 20 focus areas permitted.' })
          .optional(),
        city: z.string().trim().max(120).nullable().optional(),
        region: z.string().trim().max(120).nullable().optional(),
        country: z.string().trim().min(2).max(120).optional(),
        website_url: safeWebsiteUrl,
        public_contact_email: z
          .string()
          .trim()
          .email({ message: 'Must be a valid email address.' })
          .max(254)
          .nullable()
          .optional(),
      })
      .strict(),
  })
  .strict();

Deno.serve(async (req: Request) => {
  const preflight = handleCorsPreflight(req);
  if (preflight) return preflight;

  try {
    if (req.method !== 'POST') {
      throw new AppError(405, 'METHOD_NOT_ALLOWED', 'Only POST requests are accepted.');
    }

    const caller = await requireAuth(req);
    const body = await validateRequestBody(req, OrganizationUpdateSchema);

    if (Object.keys(body.changes).length === 0) {
      throw new AppError(400, 'BAD_REQUEST', 'At least one editable organization field must be provided.');
    }

    const supabase = createUserClient(req);

    // 1. Verify active owner/manager membership for the target organization
    const { data: membership, error: memErr } = await supabase
      .from('organization_members')
      .select('role, status')
      .eq('organization_id', body.organization_id)
      .eq('user_id', caller.id)
      .maybeSingle();

    if (memErr) {
      throw new AppError(500, 'DATABASE_ERROR', memErr.message);
    }

    if (
      !membership ||
      membership.status !== 'active' ||
      !['owner', 'manager'].includes(membership.role)
    ) {
      throw new AppError(
        403,
        'FORBIDDEN',
        'Only active organization owners or managers may update organization profile details.',
      );
    }

    // 2. Build explicit allowlisted update payload
    const updatePayload: Record<string, unknown> = {
      updated_at: new Date().toISOString(),
    };
    if (body.changes.display_name !== undefined) updatePayload.display_name = body.changes.display_name;
    if (body.changes.description !== undefined) updatePayload.description = body.changes.description;
    if (body.changes.mission !== undefined) updatePayload.mission = body.changes.mission;
    if (body.changes.focus_areas !== undefined) updatePayload.focus_areas = body.changes.focus_areas;
    if (body.changes.city !== undefined) updatePayload.city = body.changes.city;
    if (body.changes.region !== undefined) updatePayload.region = body.changes.region;
    if (body.changes.country !== undefined) updatePayload.country = body.changes.country;
    if (body.changes.website_url !== undefined) updatePayload.website_url = body.changes.website_url;
    if (body.changes.public_contact_email !== undefined) {
      updatePayload.public_contact_email = body.changes.public_contact_email;
    }

    // 3. Apply update with service-role client strictly after authorization
    const adminClient = createServiceRoleClient();
    const { data: updated, error: updateErr } = await adminClient
      .from('organizations')
      .update(updatePayload)
      .eq('id', body.organization_id)
      .select(
        'id, display_name, description, mission, focus_areas, city, region, country, website_url, public_contact_email, logo_path, cover_image_path, verification_status, project_posting_enabled, updated_at',
      )
      .maybeSingle();

    if (updateErr) {
      throw new AppError(500, 'DATABASE_ERROR', updateErr.message);
    }
    if (!updated) {
      throw new AppError(404, 'NOT_FOUND', 'Organization not found.');
    }

    return createSuccessResponse(req, { organization: updated });
  } catch (err) {
    return createErrorResponse(req, err);
  }
});
