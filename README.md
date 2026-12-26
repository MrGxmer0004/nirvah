# Nirvah

Nirvah helps you finish what family and friends ask you to do. You say it once, it writes the messages that get it done, and the person who asked hears back in a spoken reply.

Built for the Sarvam Year End Hackathon, track: Stop Procrastinating.

**Live app:** https://nirvah-eight.vercel.app

## Why it matters

Tools for getting things done are mostly made for work. Requests from family and friends come up in a phone call, with no deadline and nobody to follow up. We say yes, put it off and forget, and the person who asked feels awkward asking again.

Nirvah is an agent for only those requests. Two things make it different from a reminder or a to do list:

* **It finds what is in the way.** If something blocks the task, such as someone being away, it writes a message to clear that too.
* **It closes the loop.** A task is finished only when the person who asked has been told, in a voice reply they can listen to.

## How it works

1. **Say it.** Hold the button and speak, or type, in Hindi, English or a mix.
2. **Check it.** Nirvah shows who asked, what they need, by when, and what is in the way.
3. **Approve it.** It writes a message to each person who can help. Nothing goes out until you approve it and press send in your own messages app.
4. **Mark the answer.** Tap "They said yes" or "They can't" when you hear back.
5. **Close it.** Nirvah makes a voice reply in Hindi or English. The task closes once you have told the person who asked.

## Sarvam models used

| Model | What it does here | Code |
|---|---|---|
| Saaras v4 | Turns your speech into text | `src/app/api/transcribe` |
| Sarvam 105B | Works out the task, writes the messages and the reply | `src/lib/understand.ts`, `src/lib/reply.ts` |
| Bulbul v4 Flash | Speaks the reply | `src/lib/speak.ts` |

Speak a task and all three do their part: speech in, understanding, speech out. If you type instead, only the first step is skipped. Mixed Hindi and English works because Saaras and Sarvam 105B handle it directly, with no translation step in between.

## Run it yourself

You need Node.js 20.9 or newer and a Sarvam API key.

```bash
git clone https://github.com/MrGxmer0004/nirvah.git
cd nirvah
npm install
cp .env.example .env.local
```

Open `.env.local` and put your key after `SARVAM_API_KEY=`. Then start the app:

```bash
npm run dev
```

Open http://localhost:3000 and allow the microphone when the browser asks. You can also type.

Our 15 test recaps currently score 14 out of 15 (`evals/last-run.json`); run them with `npx tsx --env-file=.env.local evals/run.ts`, which uses Sarvam credits.

To put it online, import the repo in Vercel and add `SARVAM_API_KEY` as an environment variable.

## Your data

Tasks are saved only in your browser. What you say or type goes to Sarvam to be processed. The API key stays on the server.

## Not done yet

* You mark every "yes" by hand.
* Tasks do not sync between devices.
* The spoken reply is in Hindi or English only.
