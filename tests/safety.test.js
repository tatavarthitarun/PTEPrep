import { describe, it, expect } from 'vitest';
import { isProhibited, safeChatReply, steerBackLine } from '../src/lib/safety.js';
import { consume, maxRecordSec, DAILY_CAPS, CAP_LINE } from '../src/lib/limits.js';
import { isAllowedEmail } from '../src/lib/allow.js';

describe('chat output safety', () => {
  it('flags sexual terms, photo, meeting and contact requests', () => {
    for (const bad of ['Send me a photo of you', 'Let us have sex', 'can we meet tonight? let\'s meet', 'Give me your phone number', 'Share your WhatsApp', 'you look sexy']) expect(isProhibited(bad), bad).toBe(true);
  });
  it('leaves normal coaching lines alone', () => {
    for (const ok of ['Sussex is in England. Next: Describe Image.', '61. That\'s my girl. One more task before sleep.', 'Your streak number is 4, keep going.', 'Send your answer in the box.']) expect(isProhibited(ok), ok).toBe(false);
    expect(safeChatReply('Good job, next task.')).toBe('Good job, next task.');
  });
  it('replaces prohibited replies with the steer-back line', () => { expect(safeChatReply('send me a selfie')).toBe(steerBackLine()); });
});

describe('daily caps and recording limits', () => {
  it('allows up to 40 marks and 30 chats then stops', () => {
    expect(DAILY_CAPS).toEqual({ marks: 40, chats: 30 });
    let u = {};
    for (let i = 0; i < 40; i++) { const r = consume(u, 'marks'); expect(r.ok).toBe(true); u = r.usage; }
    expect(consume(u, 'marks')).toMatchObject({ ok: false, usage: { marks: 40 } });
    expect(consume({ chats: 29 }, 'chats').ok).toBe(true); expect(consume({ chats: 30 }, 'chats').ok).toBe(false);
    expect(consume({}, 'unknown').ok).toBe(false);
  });
  it('cap line is in persona', () => { expect(CAP_LINE.en).toBe("That's enough for today — sleep, I'll test you tomorrow."); });
  it('per-task max recording seconds', () => {
    const want = { read_aloud: 40, repeat_sentence: 15, describe_image: 40, respond_to_situation: 40, retell_lecture: 40, summarize_group_discussion: 120, chat: 30 };
    for (const [t, s] of Object.entries(want)) expect(maxRecordSec(t)).toBe(s);
  });
});

describe('invite allowlist', () => {
  it('matches case-insensitively and denies everything else', () => {
    expect(isAllowedEmail('A@Example.com', ['a@example.com'])).toBe(true);
    expect(isAllowedEmail('b@example.com', ['a@example.com'])).toBe(false);
    for (const list of [undefined, null, [], 'a@example.com']) expect(isAllowedEmail('a@example.com', list)).toBe(false);
    expect(isAllowedEmail('', ['a@example.com'])).toBe(false);
  });
});
