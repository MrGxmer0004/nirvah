import { useText } from "@/lib/language";
import { Button } from "./ui";

/** A web page can't see whether a message went out, so the user tells us. */
export function SentQuestion({
  copied,
  onYes,
  onNotYet,
}: {
  copied: boolean;
  onYes: () => void;
  onNotYet: () => void;
}) {
  const { t } = useText();
  return (
    <div role="status" className="flex flex-col gap-3">
      <p className="text-xl font-medium">{t(copied ? "copiedSent" : "sentQuestion")}</p>
      <div className="grid grid-cols-2 gap-3">
        <Button onClick={onNotYet}>{t("notYet")}</Button>
        <Button look="main" onClick={onYes}>{t("yes")}</Button>
      </div>
    </div>
  );
}
