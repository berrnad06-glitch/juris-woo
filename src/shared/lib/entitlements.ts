// Phase 11: single source of truth for "what can this client actually pick"
// — used by the wizard (to filter dropdowns) and the account page's
// jurisdiction picker (to compute what's left to choose from). Kept here,
// not copy-pasted into each caller, per that phase's explicit instruction.

// Mirrors the spec's `effectiveJurisdictions(profile, plan)` helper, taking
// the three relevant fields directly rather than the whole profile/plan
// objects so callers don't need to import those types just to call this.
export function effectiveJurisdictions(
  selectedJurisdictions: string[],
  jurisdictionOverride: string[] | null,
  fixedJurisdictions: string[],
): string[] {
  if (jurisdictionOverride) return jurisdictionOverride;
  return Array.from(new Set([...fixedJurisdictions, ...selectedJurisdictions]));
}
