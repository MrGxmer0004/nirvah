/** Opens the phone's messages app with the text filled in. The user still presses send. */
export function buildSmsLink(phone: string, text: string): string {
  const number = phone.replace(/[^\d+]/g, "");
  return `sms:${number}?body=${encodeURIComponent(text)}`;
}
