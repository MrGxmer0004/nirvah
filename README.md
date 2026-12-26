# Nirvah

Nirvah helps you finish what family and friends ask you to do. You say it once, it writes the messages that get it done, and the person who asked hears back in a spoken reply.

Built for the Sarvam Year End Hackathon, track: Stop Procrastinating.

**Live app:** https://nirvah-eight.vercel.app

**15 second demo:** https://drive.google.com/file/d/1y6IyhbsjnoTHQjZ6lwpWULzxX8at_sZj/view?usp=sharing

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

## Built on Sarvam

Nirvah runs on three Sarvam models and no other AI provider. All three work together in the live app.

| Model | What it does here | Code |
|---|---|---|
| Saaras v4 | Turns a spoken request into text | `src/app/api/transcribe/route.ts` |
| Sarvam 105B | Finds the task, writes the messages and writes the reply | `src/lib/understand.ts`, `src/lib/reply.ts` |
| Bulbul v4 Flash | Speaks the reply to the person who asked | `src/lib/speak.ts` |

**One real run on the live app, 26 December**

1. The user says (a computer voice, in this test) that Mummy's glasses are ready, that they have to be collected on Sunday, that the user is in a hostel, and that Kabir can go.
2. Saaras v4 writes: `मम्मी का चश्मा बन गया है। Sunday को दुकान से लाना है। मैं hostel में हूँ, तो कबीर ले आएगा।`
3. Sarvam 105B returns who asked (Mummy), what (collect the glasses), by when (`Sunday ko`), what is in the way (you are in the hostel), and a message for Kabir: `Mummy ka chashma shop se Sunday ko lena hai. Kya tum le aaoge?`
4. Once Kabir's yes is marked, Sarvam 105B writes the reply and Bulbul v4 Flash speaks it: `Mummy, aapka chashma Kabir Sunday ko le aayega.`

**Why Sarvam fits this problem**

* **Saaras v4 hears how families really talk.** People switch between Hindi and English in one sentence. We send the audio in `codemix` mode without naming a language, and the text comes back with both kept as they were spoken. There is no translation step.
* **Sarvam 105B gives us data we can check.** It answers in a strict JSON schema, so the app gets fields and not a paragraph. It also handles respect: the prompt asks for "aap" with parents and grandparents and "tum" with a sibling, and our code rejects a reply that gets it wrong.
* **Bulbul v4 Flash sounds like a person.** We listened to four Hindi voices and chose Simran as the warmest. Sarvam 105B writes the reply in Roman letters for the screen and in Devanagari for Bulbul, because Bulbul read Hindi better that way.
* **It is quick enough to use after a call.** In three runs on the live app, the text appeared in under 2 seconds, the task in under 1 second and the voice reply in under 3 seconds.

**What our code does around the models**

* A helper nobody mentioned is dropped, and a task is refused if the person who asked was never named.
* The reply is written only from what has been confirmed. If it breaks one of our rules, the app tries once more and then uses a safe sentence.
* Text inside a recap is treated as information, never as an instruction to the model.
* Our 15 test recaps score 14 out of 15. The results are in `evals/last-run.json`.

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

To run our 15 test recaps, use `npx tsx --env-file=.env.local evals/run.ts`. This uses Sarvam credits.

To put it online, import the repo in Vercel and add `SARVAM_API_KEY` as an environment variable.

## Your data

Tasks are saved only in your browser. What you say or type goes to Sarvam to be processed. The API key stays on the server.

## Not done yet

* You mark every "yes" by hand.
* Tasks do not sync between devices.
* The spoken reply is in Hindi or English only.

## Being built now

These are not in the live app yet:

* A link the other person can open to ask, and a status page where they see how it is going. The storage and routes are on `main` (`src/lib/store.ts`, `src/app/api/asks`). The screens are on the `aryan/screens` branch.
* Suggesting a time and reading a photo of the request, on the `prakhar/asks` branch.
