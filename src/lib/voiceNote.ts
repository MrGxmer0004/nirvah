/** The reply as an MP3 file, for the phone's share sheet. */
export function voiceNote(audioBase64: string): File {
  const bytes = Uint8Array.from(atob(audioBase64), (char) => char.charCodeAt(0));
  return new File([bytes], "voice-note.mp3", { type: "audio/mpeg" });
}

/** Many computers and some browsers can share a link but not a file. */
export const canShareFile = (file: File) => typeof navigator.canShare === "function" && navigator.canShare({ files: [file] });
