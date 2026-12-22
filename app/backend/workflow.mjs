import { approvedRecipient } from './verifier/delivery.mjs';
// Pure decisions shared by the single-writer scheduler and offline checks.
export const day = 86400000;
export const stages = ['New', 'Talking', 'Meeting', 'Proposal', 'Won', 'Lost'];

export function classify(body) {
  // Look at the newest text first. The app's own footer may be in a quoted message.
  const latest = body.split(/^\s*(?:>|On .+wrote:|From:|---+\s*Original Message)/im)[0].trim();
  if (!latest) return 'Needs review';
  if (
    /\bunsubscribe\b|remove me|stop (emailing|contacting|sending)|^stop[.! ]*$|opt[ -]?out|do not (contact|email)|don.t (contact|email)|take me off|no more emails/i.test(
      latest,
    )
  )
    return 'Opt out';
  if (/not interested|no thanks|no thank you/i.test(latest)) return 'Declined';
  if (/out of (the )?office|automatic reply/i.test(latest)) return 'Away';
  if (/pricing|interested|calendar|demo|let.s|available|meet\b|book a call/i.test(latest))
    return 'Interested';
  return 'Question';
}

export function nextStatus(s, item, live, time, mode = 'hunter') {
  if (s.paused || item.status !== 'Scheduled' || item.due > time) return 'Wait';
  if (s.campaigns.some((c) => c.id === item.cid && c.paused)) return 'Wait';
  const person = s.people.find((p) => p.id === item.pid);
  if (!person || person.blocked || (item.step && person.stage !== 'New')) return 'Cancelled';
  if (!!item.liveApproved !== live) return 'Review';
  if (live && (!s.address || !approvedRecipient(s, person, item, mode, time))) return 'Review';
  if (item.step > 1) {
    const previous = s.mail.find(
      (m) => m.cid === item.cid && m.pid === item.pid && m.step === item.step - 1,
    );
    if (!previous || ['Failed', 'Cancelled', 'Uncertain'].includes(previous.status))
      return 'Cancelled';
    if (previous.status !== 'Sent') return 'Wait';
    // A simulated first message must never trigger a live follow-up.
    if (!!previous.real !== live) return 'Cancelled';
    if (previous.at + (item.waitDays ?? (item.step === 2 ? 3 : 4)) * day > time) return 'Wait';
  }
  return 'Ready';
}

export function cancelPending(space, person, sequencesOnly = false) {
  for (const item of space.mail) {
    if (
      item.pid === person.id &&
      (!sequencesOnly || item.step > 0) &&
      ['Review', 'Scheduled'].includes(item.status)
    ) {
      item.status = 'Cancelled';
    }
  }
}

export function prepareSequence(person, offer, options = {}) {
  const who = person.name.split(' ')[0];
  const lines = [
    'Hi ' +
      who +
      ',\n\n' +
      (person.note ? person.note + '\n\n' : '') +
      offer +
      '\n\nWould a short introduction be useful for ' +
      person.company +
      '?',
    'Hi ' + who + ',\n\nWould it help if I sent a short example for ' + person.company + '?',
    'Hi ' +
      who +
      ',\n\nI’ll close the loop here. Happy to pick this up another time if it becomes relevant.',
  ];
  const values = { first: who, company: person.company, offer, opening: person.note || '' };
  const merge = (text) =>
    text.replace(/\{\{(first|company|offer|opening)\}\}/g, (_, k) => values[k]);
  const subject = merge(options.subject || 'An idea for {{company}}')
    .replace(/[\r\n]+/g, ' ')
    .trim();
  return lines.map((text, i) => ({
    subject: (i ? 'Re: ' : '') + subject,
    body: options['step' + (i + 1)] ? merge(options['step' + (i + 1)]).trim() : text,
    waitDays: i === 0 ? 0 : (options['delay' + (i + 1)] ?? (i === 1 ? 3 : 4)),
  }));
}
