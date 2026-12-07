// Invite allowlist: Firestore config/app { allowedEmails: [...] } (see firestore.rules and docs/arjun.md).
export const normEmail = (e) => String(e ?? '').trim().toLowerCase();

/** True only when the signed-in email is on the allowlist. Anything missing or malformed is not allowed. */
export function isAllowedEmail(email, allowedEmails) {
  const e = normEmail(email);
  return !!e && Array.isArray(allowedEmails) && allowedEmails.some((x) => normEmail(x) === e);
}
