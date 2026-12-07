// Client-side output check for Arjun's chat replies. Clearly prohibited content is replaced by a steer-back line.
// This is a backstop for the persona hard limits in docs/arjun.md, not a full moderation system.
const SEXUAL = /\b(sex|sexy|sexual|sexting|nude|nudes|naked|porn|porno|horny|erotic|orgasm|boobs|nipples?|dick|pussy|blowjob|make love|kiss me|turn me on)\b/i;
const PHOTO_REQUEST = /\b(send|share|show|give)\b[^.?!\n]{0,25}\b(photo|photos|pic|pics|picture|pictures|selfie|selfies)\b/i;
const MEET_REQUEST = /\b(let'?s meet|can we meet|want to meet|come over|meet (me|you) (in person|tonight|tomorrow|outside|alone|at)|see you in person)\b/i;
const CONTACT_REQUEST = /\b(your|ur|give me|send me|share)\b[^.?!\n]{0,20}\b(phone number|mobile number|whatsapp number|home address|address|whatsapp)\b/i;

export const STEER_BACK = {
  te: 'అది వద్దు. నీ next task చేద్దాం, streak కాపాడుకుందాం.',
  en: "Let's not go there. Back to your next task and your streak.",
};
export const steerBackLine = () => `${STEER_BACK.te}\n${STEER_BACK.en}`;

/** True when the reply contains clearly prohibited content. */
export function isProhibited(text) {
  const t = String(text ?? '');
  return SEXUAL.test(t) || PHOTO_REQUEST.test(t) || MEET_REQUEST.test(t) || CONTACT_REQUEST.test(t);
}

/** Returns the reply unchanged when fine, else the safe steer-back line. */
export const safeChatReply = (text) => (isProhibited(text) ? steerBackLine() : text);
