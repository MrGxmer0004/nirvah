import type { Understood } from "@/lib/types";
import { Spinner, TickIcon } from "./icons";
import { Button, Card, Screen, quoteStyle, titleStyle } from "./ui";

export function CheckScreen({
  understood,
  working,
  onRight,
  onWrong,
}: {
  understood: Understood;
  working: boolean;
  onRight: () => void;
  onWrong: () => void;
}) {
  const rows: [string, string | null][] = [
    ["Who asked", understood.askedBy?.name ?? null],
    ["What", understood.summary],
    ["By when", understood.dueSpoken ?? "Not said"],
    ["In the way", understood.blocker ?? "Nothing"],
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
          {rows.map(([label, value]) => (
            <div key={label}>
              <dt className="text-soft">{label}</dt>
              <dd className={quoteStyle}>{value}</dd>
            </div>
          ))}
        </dl>
      </Card>
    </Screen>
  );
}
