import type { Understood } from "@/lib/types";
import { Button, Card } from "./ui";

export function CheckScreen({
  understood,
  onRight,
  onWrong,
}: {
  understood: Understood;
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
    <div className="flex flex-col gap-4">
      <h1 className="text-3xl leading-tight font-bold">Is this right?</h1>
      <Card>
        <dl className="flex flex-col gap-4">
          {rows.map(([label, value]) => (
            <div key={label}>
              <dt className="text-soft">{label}</dt>
              <dd className="text-xl font-semibold">{value}</dd>
            </div>
          ))}
        </dl>
      </Card>
      <Button look="main" onClick={onRight}>{understood.steps.length ? "Yes, show the messages" : "Yes, that's right"}</Button>
      <Button look="quiet" onClick={onWrong}>No, change what I said</Button>
    </div>
  );
}
