/** The reply as an MP3 file, for the phone's share sheet. The name says when the voice is an AI copy of the user's own. */
export function voiceNote(audioBase64: string, ownVoice = false): File {
  const bytes = Uint8Array.from(atob(audioBase64), (char) => char.charCodeAt(0));
  return new File([bytes], ownVoice ? "nirvah-ai-voice.mp3" : "voice-note.mp3", { type: "audio/mpeg" });
}

/** Many computers and some browsers can share a link but not a file. */
export const canShareFile = (file: File) => typeof navigator.canShare === "function" && navigator.canShare({ files: [file] });
