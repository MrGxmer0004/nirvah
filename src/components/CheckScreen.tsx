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
  const { askedBy, summary, dueSpoken, blocker } = task.understood;
  const parts = splitDate(summary);
  const words = fullText(task);
  const rows: [label: string, value: string | null, style?: string][] = [
    ["Who asked", askedBy?.name ?? null],
    ["What", parts?.what ?? summary],
    ...(words ? [["Full text", words, "break-words whitespace-pre-wrap"] as [string, string, string]] : []),
    ["By when", parts?.when ?? dueSpoken ?? "Not said"],
    ...(blocker ? [["In the way", blocker] as [string, string]] : []),
  ];
  return (
    <Screen
      buttons={
        <>
          <Button look="main" disabled={working} onClick={onRight}>
            {working ? <><Spinner />Finding a time…</> : <><TickIcon />Yes, that&apos;s right</>}
          </Button>
          <Button look="quiet" disabled={working} onClick={onWrong}>No, change what I said</Button>
        </>
      }
    >
      <h1 className={titleStyle}>Is this right?</h1>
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
