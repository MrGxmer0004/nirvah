"use client";

import { buildSmsLink, buildWhatsAppLink } from "@/lib/sms";
import { useLaptop } from "@/lib/useLaptop";
import { MessageIcon } from "./icons";

/** Opens the messages app on a phone and WhatsApp on a laptop. The user presses send there. */
export function MessageLink({ phone = "", text, label, laptopLabel = "Send on WhatsApp", className, onClick }: {
  phone?: string;
  text: string;
  label: string;
  laptopLabel?: string;
  className: string;
  onClick?: () => void;
}) {
  const laptop = useLaptop();
  return laptop ? (
    <a className={className} href={buildWhatsAppLink(phone, text)} target="_blank" rel="noopener noreferrer" onClick={onClick}>
      <MessageIcon />{laptopLabel}
    </a>
  ) : (
    <a className={className} href={buildSmsLink(phone, text)} onClick={onClick}><MessageIcon />{label}</a>
  );
}
