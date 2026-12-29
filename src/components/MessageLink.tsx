"use client";

import { useText } from "@/lib/language";
import { buildSmsLink, buildWhatsAppLink } from "@/lib/sms";
import { useLaptop } from "@/lib/useLaptop";
import { MessageIcon } from "./icons";

/** Opens the messages app on a phone and WhatsApp on a laptop. The user presses send there. */
export function MessageLink({ phone = "", text, label, laptopLabel, className, prepare, onClick }: {
  phone?: string;
  text: string;
  label: string;
  laptopLabel?: string;
  className: string;
  /** Finishes the text after the tap, for example with a link. */
  prepare?: () => Promise<string>;
  onClick?: () => void;
}) {
  const { t } = useText();
  const laptop = useLaptop();

  async function open(event: React.MouseEvent) {
    if (!prepare) return onClick?.();
    event.preventDefault();
    // Opened during the tap, because browsers block a tab that opens later.
    const tab = laptop ? window.open("", "_blank") : null;
    if (tab) tab.opener = null;
    const full = await prepare();
    (tab ?? window).location.href = laptop ? buildWhatsAppLink(phone, full) : buildSmsLink(phone, full);
    onClick?.();
  }

  return laptop ? (
    <a className={className} href={buildWhatsAppLink(phone, text)} target="_blank" rel="noopener noreferrer" onClick={open}>
      <MessageIcon />{laptopLabel ?? t("sendWhatsApp")}
    </a>
  ) : (
    <a className={className} href={buildSmsLink(phone, text)} onClick={open}><MessageIcon />{label}</a>
  );
}
