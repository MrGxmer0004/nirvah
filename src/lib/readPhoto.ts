import { SarvamError, callSarvam, withOneRetry } from "./sarvam";

const MAX_BYTES = 5 * 1024 * 1024;
const GIVE_UP_MS = 25_000;
const ASK_AGAIN_MS = 1_500;
const JOB = "/doc-ai/v1/job";

interface JobStatus { job_id: string; status: string }
interface Block { text?: string; reading_order?: number }
interface ParseResults {
  documents?: { pages?: { page_num?: number; blocks?: Block[] }[] }[];
}

const unreadable = () => new SarvamError("Couldn't read this photo. Type it instead.");
const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));

/** Tables arrive as HTML. Each row becomes a line. */
function plainText(text: string): string {
  return text
    .replace(/<\/tr>|<br\s*\/?>/gi, "\n")
    .replace(/<\/t[dh]>/gi, " ")
    .replace(/<\/?[a-z][^>]*>/gi, "")
    .replace(/&nbsp;/g, " ").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&")
    .replace(/[ \t]+/g, " ").replace(/ ?\n ?/g, "\n")
    .trim();
}

async function parse(file: File, deadline: number): Promise<string> {
  const upload = new FormData();
  upload.append("file", file, file.type === "image/png" ? "photo.png" : "photo.jpg");
  upload.append("content_type", "mixed"); // printed notices and handwritten lists
  upload.append("output_format", "json");
  // Not retried: a second try could start, and charge for, a second job.
  let job = await callSarvam<JobStatus>(`${JOB}/parse`, upload);
  const path = `${JOB}/${encodeURIComponent(job.job_id)}`;

  while (!["completed", "partially_completed"].includes(job.status)) {
    if (job.status === "failed" || job.status === "rejected") throw unreadable();
    await wait(ASK_AGAIN_MS);
    if (Date.now() >= deadline) throw unreadable();
    job = await withOneRetry(() => callSarvam<JobStatus>(`${path}/status`));
  }

  const results = await withOneRetry(() => callSarvam<ParseResults>(`${path}/results`));
  const pages = (results.documents ?? []).flatMap((document) => document.pages ?? []);
  const text = pages
    .sort((a, b) => (a.page_num ?? 0) - (b.page_num ?? 0))
    .flatMap((page) => [...(page.blocks ?? [])].sort((a, b) => (a.reading_order ?? 0) - (b.reading_order ?? 0)))
    .map((block) => plainText(block.text ?? ""))
    .filter(Boolean)
    .join("\n");
  if (!text) throw unreadable();
  return text;
}

/** The text in a JPG or PNG, for the user to check and fix. Nirvah keeps no copy of the photo. */
export async function readPhoto(file: File): Promise<string> {
  if (file.type !== "image/jpeg" && file.type !== "image/png") throw new SarvamError("Use a JPG or PNG photo.");
  if (file.size === 0) throw unreadable();
  if (file.size > MAX_BYTES) throw new SarvamError("That photo is too big. Keep it under 5 MB.");

  let timer: ReturnType<typeof setTimeout> | undefined;
  const giveUp = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(unreadable()), GIVE_UP_MS);
  });
  try {
    return await Promise.race([parse(file, Date.now() + GIVE_UP_MS), giveUp]);
  } finally {
    clearTimeout(timer);
  }
}
