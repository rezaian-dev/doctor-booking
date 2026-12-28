// Prefix a doctor's name with the honorific "Dr". Single source of truth so
//    every patient-facing surface (cards, profile, bio) stays consistent.

// Already titled? Matches both Persian kaf (U+06A9) and Arabic kaf (U+0643), so no double title.
const HAS_DR_PREFIX = /^د[کك]تر\s/;

/** Returns the name prefixed with the honorific. Empty-safe and idempotent. */
export function formatDoctorName(name?: string | null): string {
  const trimmed = (name ?? "").trim();
  if (!trimmed) return "";                                   // 🛟 nothing to title
  return HAS_DR_PREFIX.test(trimmed) ? trimmed : `دکتر ${trimmed}`;
}
