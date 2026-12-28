/** Opens the phone's messages app with the text filled in. The user still presses send. */
export function buildSmsLink(phone: string, text: string): string {
  const number = phone.replace(/[^\d+]/g, "");
  return `sms:${number}?body=${encodeURIComponent(text)}`;
}

/** Opens WhatsApp with the text filled in, for a laptop that has no messages app. The user still presses send. */
export function buildWhatsAppLink(phone: string, text: string): string {
  return `https://wa.me/${whatsAppNumber(phone)}?text=${encodeURIComponent(text)}`;
}

/** WhatsApp needs the country code. For any other number it is left out, and the user picks the person in WhatsApp. */
function whatsAppNumber(phone: string): string {
  const number = phone.replace(/[^\d+]/g, "");
  const indian = number.match(/^(?:\+?91|0)?([6-9]\d{9})$/);
  if (indian) return `91${indian[1]}`;
  return /^\+\d{8,15}$/.test(number) ? number.slice(1) : "";
}
