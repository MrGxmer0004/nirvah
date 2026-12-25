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
  return (
    <div role="status" className="flex flex-col gap-3">
      <p className="text-xl font-semibold">{copied ? "Copied. Sent?" : "Sent?"}</p>
      <div className="grid grid-cols-2 gap-3">
        <Button onClick={onNotYet}>Not yet</Button>
        <Button look="main" onClick={onYes}>Yes</Button>
      </div>
    </div>
  );
}
