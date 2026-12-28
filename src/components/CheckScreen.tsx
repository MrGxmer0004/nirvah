import { useText } from "@/lib/language";
import { fullText, splitDate } from "@/lib/shownTask";
import type { SavedTask } from "@/lib/tasks";
import { Spinner, TickIcon } from "./icons";
import { Button, Card, Screen, quoteStyle, titleStyle } from "./ui";

export function CheckScreen({
  task,
  working,
  onRight,
  onWrong,
}: {
  task: SavedTask;
  working: boolean;
  onRight: () => void;
  onWrong: () => void;
}) {
  const { t } = useText();
  const { askedBy, summary, dueSpoken, blocker } = task.understood;
  const parts = splitDate(summary);
  const words = fullText(task);
  const rows: [label: string, value: string | null, style?: string][] = [
    [t("whoAsked"), askedBy?.name ?? null],
    [t("what"), parts?.what ?? summary],
    ...(words ? [[t("fullText"), words, "break-words whitespace-pre-wrap"] as [string, string, string]] : []),
    [t("byWhen"), parts?.when ?? dueSpoken ?? t("notSaid")],
    ...(blocker ? [[t("inTheWay"), blocker] as [string, string]] : []),
  ];
  return (
    <Screen
      buttons={
        <>
          <Button look="main" disabled={working} onClick={onRight}>
            {working ? <><Spinner />{t("findingTime")}</> : <><TickIcon />{t("yesRight")}</>}
          </Button>
          <Button look="quiet" disabled={working} onClick={onWrong}>{t("noChange")}</Button>
        </>
      }
    >
      <h1 className={titleStyle}>{t("isThisRight")}</h1>
      <Card>
        <dl className="flex flex-col gap-4">
          {rows.map(([label, value, style = quoteStyle]) => (
            <div key={label}>
              <dt className="text-soft">{label}</dt>
              <dd className={style}>{value}</dd>
            </div>
          ))}
        </dl>
      </Card>
    </Screen>
  );
}
