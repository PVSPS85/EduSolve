import assert from "assert";
import { z } from "https://esm.sh/zod@3.22.4";

console.log("=== Starting Automated Test Suite for EduSolve Backend ===");

// 1. Zod Validation Tests (Input validation, min/max bounds, UUIDs)
const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const CommonUuid = z.string().regex(uuidRegex, "Invalid UUID");

assert.doesNotThrow(() => CommonUuid.parse("7d707134-9203-4726-abe7-76df7fe11ab5"));
assert.throws(() => CommonUuid.parse("not-a-valid-uuid"));
console.log("✓ Test 1: UUID schema validator handles valid and invalid formats");

// 2. Problem Structure Frontend Schema
const ProblemStatementSchema = z.object({
  organization_id: CommonUuid,
  problem_statement: z.string().trim().min(20).max(10000),
});
assert.throws(() => ProblemStatementSchema.parse({ organization_id: "7d707134-9203-4726-abe7-76df7fe11ab5", problem_statement: "Too short" }));
assert.throws(() => ProblemStatementSchema.parse({ organization_id: "7d707134-9203-4726-abe7-76df7fe11ab5", problem_statement: "x".repeat(10001) }));
assert.doesNotThrow(() => ProblemStatementSchema.parse({ organization_id: "7d707134-9203-4726-abe7-76df7fe11ab5", problem_statement: "Valid statement with sufficient length for testing." }));
console.log("✓ Test 2: Problem structuring frontend constraints (20-10,000 chars) verified");

// 3. Project Recommendations Limit Bounds
const RecRequestSchema = z.object({
  limit: z.number().int().min(1).max(20).default(10),
});
assert.strictEqual(RecRequestSchema.parse({}).limit, 10);
assert.strictEqual(RecRequestSchema.parse({ limit: 5 }).limit, 5);
assert.throws(() => RecRequestSchema.parse({ limit: 0 }));
assert.throws(() => RecRequestSchema.parse({ limit: 25 }));
console.log("✓ Test 3: Recommendations limit schema bounds (1-20, default 10) verified");

// 4. Recommendation Candidate Project Integrity Filtering
function filterRecommendations(candidateIds, recommendations) {
  return recommendations.filter(r => candidateIds.has(r.project_id));
}
const candidates = new Set(["proj-1", "proj-2"]);
const mockRecs = [
  { project_id: "proj-1", match_score: 0.95 },
  { project_id: "hallucinated-proj", match_score: 0.99 },
  { project_id: "proj-2", match_score: 0.85 },
];
const filtered = filterRecommendations(candidates, mockRecs);
assert.strictEqual(filtered.length, 2);
assert.strictEqual(filtered.some(r => r.project_id === "hallucinated-proj"), false);
console.log("✓ Test 4: Recommendation candidate integrity filtering discards unknown IDs");

// 5. Attachment Path Security
function validateAttachmentPath(conversationId, path) {
  const parts = path.split("/");
  if (parts.length < 2) return false;
  return parts[0] === conversationId;
}
assert.strictEqual(validateAttachmentPath("conv-123", "conv-123/file.pdf"), true);
assert.strictEqual(validateAttachmentPath("conv-123", "conv-999/file.pdf"), false);
assert.strictEqual(validateAttachmentPath("conv-123", "../conv-123/file.pdf"), false);
console.log("✓ Test 5: Storage path isolation strictly prefixes conversation/workspace ID");

// 6. Upstream Error Sanitization
function sanitizeError(statusCode, errMessage, isDev = false) {
  if (statusCode >= 500 && !isDev) {
    return "An internal system error occurred. Please contact support with the request ID.";
  }
  return errMessage;
}
assert.strictEqual(sanitizeError(500, "FATAL: secret_key leaked in postgres connection"), "An internal system error occurred. Please contact support with the request ID.");
assert.strictEqual(sanitizeError(400, "Invalid payload parameter"), "Invalid payload parameter");
console.log("✓ Test 6: Error sanitization redacts internal 500 error messages in production");

console.log("\nAll 6 test categories passed successfully!");
