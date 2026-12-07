// Invite allowlist check shared by the reminder function (the app has the same rule in src/lib/allow.js and firestore.rules).
export const normEmail = (e) => String(e ?? '').trim().toLowerCase();
export const isAllowedEmail = (email, allowedEmails) => {
  const e = normEmail(email);
  return !!e && Array.isArray(allowedEmails) && allowedEmails.some((x) => normEmail(x) === e);
};
