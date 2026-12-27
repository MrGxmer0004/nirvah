/**
 * In this order. Chrome and an iPhone from iOS 18.4 record WebM, an older iPhone records MP4 with AAC.
 * WebM comes first because iOS 26.0 and 26.1 lose the end of an MP4 recording (WebKit bug 299164).
 */
const FORMATS = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg;codecs=opus"];

export const bestFormat = (canRecord: (format: string) => boolean) => FORMATS.find(canRecord);

/** Saaras goes by the name and the type of a file, so both come from what is really in it. */
export async function namedByContent(file: File): Promise<File> {
  const start = String.fromCharCode(...new Uint8Array(await file.slice(0, 12).arrayBuffer()));
  const kind = start.startsWith("\x1a\x45\xdf\xa3") ? "webm" : start.slice(4, 8) === "ftyp" ? "mp4" : start.startsWith("OggS") ? "ogg" : null;
  return kind ? new File([file], `recap.${kind}`, { type: `audio/${kind}` }) : file;
}

/** New words go after the ones that are already in the box, and never replace them. */
export function addWords(typed: string, spoken: string, max: number): string {
  return (typed.trim() ? `${typed.trim()} ${spoken}` : spoken).slice(0, max);
}
