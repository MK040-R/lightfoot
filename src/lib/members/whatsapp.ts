/**
 * One-tap WhatsApp links. Until a gym's own WhatsApp number is connected (wave 4), messages
 * open WhatsApp on the trainer's own phone with the text filled in; the trainer presses send.
 */
export function waLink(e164: string, text: string): string {
  return `https://wa.me/${e164.replace(/^\+/, "")}?text=${encodeURIComponent(text)}`;
}

export function firstName(name: string): string {
  return name.trim().split(/\s+/)[0] ?? name;
}

/** Suggested text for a follow-up, by kind. The trainer can edit it in WhatsApp before sending. */
export function followUpText(kind: string, member: { name: string }, gymName: string): string {
  const hi = `Hi ${firstName(member.name)}`;
  switch (kind) {
    case "lead_day_1":
      return `${hi}, thanks for asking about ${gymName}. Would you like to come in for a free trial? We start with a 10-minute movement test that shows how well your body moves. Which day suits you?`;
    case "lead_day_3":
      return `${hi}, just checking in from ${gymName}. Your free trial and movement test are still open. Shall I book a time for you?`;
    case "lead_day_7":
      return `${hi}, last reminder from ${gymName}: your free trial is waiting. Reply with a day and time and we'll keep a trainer free for you.`;
    case "trial_day":
      return `${hi}, see you at ${gymName} for your trial. Wear comfortable clothes; the movement test takes about 10 minutes.`;
    case "trial_end":
      return `${hi}, your trial at ${gymName} ends soon. Want to continue? I can walk you through the membership options.`;
    default:
      return `${hi}, this is ${gymName}.`;
  }
}

export function loginText(member: { name: string; phone: string }, password: string, gymName: string, appUrl?: string): string {
  return [
    `Hi ${firstName(member.name)}, your ${gymName} app login:`,
    `Phone: ${member.phone.replace(/^\+91/, "")}`,
    `Password: ${password}`,
    appUrl ? `Open: ${appUrl}/login` : null,
  ].filter(Boolean).join("\n");
}
