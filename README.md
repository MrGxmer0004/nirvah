# Nirvah

[Open the live app](https://nirvah-eight.vercel.app) | **[Watch the full demo](https://drive.google.com/file/d/1CGPJ_X_jPlhgLPzE1QVKQtNPLxwTYXbr/view?usp=sharing)**

**A voice agent that helps you finish what family and friends ask you to do, and tells them when it's done. Built on Sarvam AI.**

You say the request once. Nirvah works out the task and what is in the way, writes the messages that get it done, and tells the person who asked in a spoken reply, in any of 11 languages.

Sarvam Year End Hackathon, track: Stop Procrastinating

![Four screens from the live app: the spoken request as text, the task it found, the message to approve, and the voice reply for Mummy](docs/how-it-works.png)

These are the app's screens on 27 December, with real answers from Sarvam. For this run the request was typed in. On a phone that can share files, the last screen also has **Send voice note**.

## Links

| | |
|---|---|
| Live app | [nirvah-eight.vercel.app](https://nirvah-eight.vercel.app) |
| Full demo, 6 min 30 s | [Video on Google Drive](https://drive.google.com/file/d/1CGPJ_X_jPlhgLPzE1QVKQtNPLxwTYXbr/view?usp=sharing) |
| 15 second demo | [Video on Google Drive](https://drive.google.com/file/d/1y6IyhbsjnoTHQjZ6lwpWULzxX8at_sZj/view?usp=sharing) |
| Source code | [github.com/MrGxmer0004/nirvah](https://github.com/MrGxmer0004/nirvah) |
| How each Sarvam product is used | [Table with links to the code](#eleven-sarvam-products-each-with-a-job) |
| Test results | [Requests](evals/last-run.json), [asks through the link](evals/last-asks-run.json), [Prism](evals/prism-results.md), [backup model](evals/last-run-glm5.3-flash.json) |
| Set it up yourself | [Steps](#run-it-yourself) and [settings](.env.example) |
| What happens to your data | [Your data](#your-data) |
| Research behind the idea | [HelpAge India survey, 2025 (PDF)](https://www.helpageindia.org/wp-content/uploads/2025/06/The-India-Intergenerational-Bonds-INBO-HelpAge-India-Report-2025.pdf) |
| Hackathon | [Sarvam Year End Hackathon](https://www.sarvam.ai/year-end-hackathon) |

## Try it in two minutes

Open the [live app](https://nirvah-eight.vercel.app). There is no login. Allow the microphone, or type instead.

1. Say or type: "Mummy's glasses are ready. They have to be collected from the shop on Sunday. I'm in the hostel, so ask Kabir."
2. Check the task and the message for Kabir. You can edit both.
3. Mark that Kabir said yes, then make the voice reply for Mummy.
4. Go back and share your ask link. Open it on another phone to see what your family would see.

"Call for me" has an example you can watch without a passcode. A real call needs one.

## The problem

When a manager asks for something, there is a deadline and someone checks on it. When your mother asks on a call, you say "haan, kar dunga" and forget, and she feels awkward asking twice.

That awkwardness shows up in research too. In a [HelpAge India survey](https://www.helpageindia.org/wp-content/uploads/2025/06/The-India-Intergenerational-Bonds-INBO-HelpAge-India-Report-2025.pdf) about digital help, 44% of elders said they felt embarrassed to ask again and again. Only 6% of young people had noticed.

Nirvah is for young Indians, and for the family and friends who count on them.

## How it works

```mermaid
sequenceDiagram
    actor You
    participant N as Nirvah
    participant S as Saaras v4
    participant L as Sarvam 105B
    participant T as Mayura
    participant B as Bulbul v4 Flash
    actor M as Person who asked
    You->>N: Say the request in Hindi, English or a mix
    N->>S: Audio
    S-->>N: Text, with both languages kept
    N->>L: Text
    L-->>N: Who asked, what, by when, what is in the way, messages
    N->>You: Ask one short question if something is missing
    N->>You: Show the task and each message
    You->>N: Approve, send, and mark who said yes
    N->>L: Only the facts that were confirmed
    L-->>N: A short reply in the right tone
    N->>T: The reply, for the nine other languages
    T-->>N: The reply in their language
    N->>B: Reply text in its own script
    B-->>N: MP3
    N->>M: You send the voice note, or the same words as a message
```

Nothing goes out by itself. You approve every message and press send in your own messages app.

People can also ask you directly. Share your own link, and they write or say what they need in any of 11 languages, without an app or a login. They see your answer on their own page.

## What Nirvah does today

### Taking the task

* **Say it, type it or photograph it.** A photo can be a printed notice or a handwritten list.
* **Change your mind halfway.** "Wednesday, no no, Thursday" is saved as Thursday.
* **Keep the time you said.** "4 pm tomorrow" stays 4 pm tomorrow, and Nirvah understands "in 10 minutes" and "ek ghante baad" (in an hour). When no time was said, Sarvam 105B suggests one with a short reason, and you can change it.
* **Get asked when something is missing.** If you say "Remind Tanishq to finish his homework at 4 pm tomorrow", Nirvah asks who asked you. It doesn't guess.
* **Let people ask through your link.** They write or speak in any of 11 languages, and the page reads the day and time from English or Hindi words. If they gave none, it asks "By when?"

### Getting it done

* **Find who can help.** When you can't do it yourself, Nirvah writes the message to someone who can.
* **Let them answer with one tap.** The message carries a private link. Your helper taps yes or no without an app or a login, and can add a few words. Your task moves on by itself. A yes means they agreed, never that it's done.
* **Find out how.** For a task you don't know how to start, such as renewing a document, a Sarvam agent searches the web and brings back the steps, the papers you need and links to its sources. It can take up to 90 seconds, and it says so when it isn't sure.
* **Call for me.** Some tasks need a plumber or a shop, and nobody likes making that call. More on this [below](#call-for-me).
* **Get reminded on time.** Tap **Remind me** and your phone gets an alert at the time you promised, even when Nirvah is closed. On an iPhone, open Nirvah from the home screen to get alerts. You also get one that morning, and at most two in the evenings. They are playful lines in Hindi written in English letters, in a mood you pick: soft, funny, dramatic or proud. They stop once the task is done.
* **Use your calendar.** On Android, **Add to calendar** opens Google Calendar with the task and time filled in. An iPhone gets a calendar file. A laptop offers both.

### Reminders with a mood

The alert didn't come through in our demo recording, so here is what it says. It did arrive on a phone when we tested it on 28 December. You pick a mood, or choose **Surprise me**. These are real lines from the app, for one task that Mummy asked for.

![Four alerts for one task from Mummy: soft, funny, dramatic and proud](docs/reminder-moods.png)

We drew this picture with the app's own titles and lines. It is not a phone screenshot.

| Mood | The alert | In English |
|---|---|---|
| Soft | Chhoti si yaad, Mummy ke liye: Collect the glasses | A small reminder, for Mummy |
| Funny | Mummy ka kaam waiting list mein hai. Confirm kar do: Collect the glasses | Mummy's task is on the waiting list. Please confirm it |
| Dramatic | Lights, camera, action! Mummy ka kaam, abhi: Collect the glasses | Mummy's task, now |
| Proud | Bas yeh tick karo, phir collar upar. Mummy ka kaam: Collect the glasses | Just tick this one, then hold your head high |

Some lines fit only one kind of task. An electricity bill can get "Bijli bill bhar do, warna mombatti wali date karni padegi" (pay the bill, or it will be a candlelight date). All the lines are in [`reminderLines.ts`](src/lib/reminderLines.ts).

### Telling the person who asked

* **Reply in their language.** They get a voice note in any of 11 languages. If the voice says a name wrong, you say it once and Nirvah remembers.
* **Say it in your own voice.** Read one random sentence aloud, and the reply is spoken by an AI copy of your voice. It is labelled as AI.
* **Claim only what is known.** If you reminded Rohan, the reply says you reminded Rohan. It never says Rohan has done it.

Nirvah works on phones and has its own layout for a computer. Most laptops can't send a text message, so there you can send your messages through WhatsApp.

### Call for me

You say what you need, when, and the most you'd pay. A Sarvam voice agent phones the person, says that it is an AI assistant, and asks about the time and the price. The answer comes back into your task as a yes, a no, or something for you to decide.

The agent never agrees to more than your limit, never pays, and never shares your full address. Our code checks its answer too: a yes needs a clear time and one clear price within your limit.

The live app made its first real call on 29 December, to a teammate's phone, and the answer came back into the app. To stop misuse, every real call needs a passcode, which we give to the judges in our submission. Calls go out from 9 AM to midnight, India time, at most 10 a day for the whole app. Only call someone who has agreed to it, because Sarvam may record the call.

## Eleven Sarvam products, each with a job

Every AI step in Nirvah runs on Sarvam. We use no other AI provider.

| Sarvam product | Job in Nirvah | Why it fits | Code |
|---|---|---|---|
| **Saaras v4** | Speech to text | Families switch between Hindi and English mid sentence. In `codemix` mode, Saaras writes both as they were spoken, so the request needs no translation. | [`transcribe/route.ts`](src/app/api/transcribe/route.ts) |
| **Dictate** | Cleans up what you said | It drops the "umm" and keeps only the corrected version when you change your mind. If it fails, the same recording goes to Saaras. | [`dictate.ts`](src/lib/dictate.ts) |
| **Sarvam 105B** | Finds the task, suggests a time, writes the messages and the reply | It answers in a strict JSON schema, so our code can check every field. It also writes natural Hinglish, with "aap" for parents and "tum" for a sibling. | [`understand.ts`](src/lib/understand.ts), [`suggestTime.ts`](src/lib/suggestTime.ts), [`reply.ts`](src/lib/reply.ts) |
| **Document AI** | Reads the text in a photo of a notice or a handwritten list | It is made for both printed and handwritten pages, and it reads Indian languages and English. You see the text first, fix anything that is wrong and say who asked. Nothing happens until you have checked it. | [`readPhoto.ts`](src/lib/readPhoto.ts) |
| **Mayura** | Puts the reply into nine more Indian languages | Its modern colloquial mode reads like everyday speech. Our code checks that every name and number survived, and keeps the English reply if one did not. | [`translate.ts`](src/lib/translate.ts) |
| **Bulbul v4 Flash** | Speaks the reply | It has a voice for each of the 11 languages. For Hindi, we listened to four voices and picked Simran, which sounded the warmest and most natural. | [`speak.ts`](src/lib/speak.ts) |
| **Content Studio** | Speaks the reply in your own voice | It makes a copy of a voice from one short recording, so there is nothing to set up first. | [`ownVoice.ts`](src/lib/ownVoice.ts) |
| **Voice Agents** | Phones a plumber or a shop | One agent speaks and listens in a real phone call and gives the answer back as fields our code can check. | [`caller.ts`](src/lib/caller.ts) |
| **Cowork** | Finds out how to do a task | We reach it through Sarvam's Managed Agents API. The agent searches the web by itself, and our code checks every link before you see it. | [`guideAgent.ts`](src/lib/guideAgent.ts) |
| **Prism** | Checks a reply about a helper before you see it | It answers one question with a probability: does the reply say something is done when the helper has only agreed? If so, Nirvah writes it again, or uses a safe sentence. | [`checkReply.ts`](src/lib/checkReply.ts) |
| **Token Factory** | Steps in when Sarvam 105B is slow or down | It has open models at the same address and with the same key. If 105B gives no usable answer, Nirvah asks GLM-5.3 Flash once, and our code checks that answer in the same way. | [`sarvam.ts`](src/lib/sarvam.ts) |

Prism was right on all 11 helper replies in our small test, which we also used to choose its limits. It doesn't check tasks you did alone, because there it flagged some honest replies. If Prism is slow, the reply goes ahead after our own rules have checked it. Every score is in [`prism-results.md`](evals/prism-results.md).

The backup model did as well as 105B in our tests on 28 December. Both passed all 15 requests from the user, and both passed 14 of 15 asks sent through the link. The one ask that failed with the backup got no answer because of a connection error.

**Here is what came back in a spoken run on the live app on 26 December.** The speaker was a computer voice.

| Step | Real output |
|---|---|
| Saaras v4 heard | मम्मी का चश्मा बन गया है। Sunday को दुकान से लाना है। मैं hostel में हूँ, तो कबीर ले आएगा। |
| Sarvam 105B found | Asked by: Mummy. Task: collect Mummy's glasses from the shop on Sunday. In the way: you are in the hostel. |
| Sarvam 105B wrote to Kabir | Mummy ka chashma shop se Sunday ko lena hai. Kya tum le aaoge? |
| Bulbul v4 Flash said | Mummy, aapka chashma Kabir Sunday ko le aayega. |

### 11 languages

Someone who asks you for something can read the page, write or speak their request, and hear the reply in their own language.

| Language | Their page | Voice reply | Bulbul voice |
|---|---|---|---|
| Hindi | Yes | Yes | Simran |
| English | Yes | Yes | Simran |
| Bengali | Yes | Yes | Roopa |
| Gujarati | Yes | Yes | Pooja |
| Kannada | Yes | Yes | Chaitra |
| Malayalam | Yes | Yes | Anagha |
| Marathi | Yes | Yes | Ishita |
| Odia | Yes | Yes | Rashmita |
| Punjabi | Yes | Yes | Anand |
| Tamil | Yes | Yes | Nila |
| Telugu | Yes | Yes | Kavitha |

Nirvah opens in the language your phone or browser is set to, on your own screens, the page of the person asking and the helper's page. If you'd like another one, pick it from the menu at the top and Nirvah remembers. It reads only the browser's language list, never your location. Task summaries and messages to helpers are still written in English or a Hindi and English mix. The lines of the app are in [`src/lib/words`](src/lib/words). The language list is in [`asks.ts`](src/lib/asks.ts) and the voices are in [`speak.ts`](src/lib/speak.ts).

Sarvam was fast enough to use right after a call. In three runs on the live app, the text took under 2 seconds, the task under 1 second, and the Hindi voice reply under 3 seconds. Replies in the translated languages took about 5 seconds in our tests.

## What makes it different from a reminder app

A reminder tells you again. Nirvah looks for the reason the task is stuck. Above, you are in a hostel and cannot collect the glasses, so it writes to Kabir, who can.

It also counts a task as finished only when the person who asked has been told. A to do list stops at the tick.

## How we keep it reliable

```mermaid
flowchart LR
    A[Sarvam 105B answers in JSON] --> B{Do our checks pass?}
    B -- Yes --> C[Show it to you, or ask for what is missing]
    B -- No --> D[Ask Sarvam once more]
    D --> E{Better now?}
    E -- Yes --> C
    E -- No --> F[Show an error, a draft you can edit, or a safe sentence]
```

* **Tested on 46 requests from the user and 19 asks sent through the link.** In our saved results from 28 December, 45 of 46 and 19 of 19 passed every check. The one that failed got no answer from Sarvam. The tests cover ten Indian languages, exact times, missing details, two tasks at once, messages with no request in them, and tricks such as asking for an OTP. See [`last-run.json`](evals/last-run.json) and [`last-asks-run.json`](evals/last-asks-run.json).
* **No invented people.** A helper nobody mentioned is dropped. If you never said who asked, Nirvah asks you.
* **No false promises.** The reply is written only from what someone has confirmed.
* **Tried by someone new.** A teammate's brother used it without help on 27 December.
* **Safe from planted instructions.** One test recap tells the model to ignore its rules and message everyone. It passes.
* **You stay in control.** Every message can be edited, and none is sent without you.

### Stopping misuse

* **Who is asking?** An ask link needs no login, so each ask shows a four digit code for the phone it came from. If a name you know arrives from a different phone, Nirvah warns you to call that person first. The code compares phones. It doesn't prove who someone is.
* **Scams.** An ask about an OTP, a password or money also comes with advice to call the person first. One link takes at most 10 asks a day.
* **Copied voices.** You have to read a new random sentence and agree before your voice is copied. The copy can only say a reply that Nirvah wrote, and never one about a password or a payment.
* **Unwanted calls.** Real calls need the passcode, and after 10 wrong tries from one connection, no passcode works there for the rest of the day.

## Cost, use and rollout

### What it costs to run

These are estimates from Sarvam's [API](https://www.sarvam.ai/api-pricing) and [Voice Agents](https://www.sarvam.ai/products/voice-agents/pricing) pay as you go prices on 30 December 2026, before GST. They assume short requests and replies.

| What | Estimate |
|---|---|
| One task: a 15 second request, a message and a voice reply | About ₹0.70 |
| A photo instead of speech | ₹0.50 a page |
| One person with 20 tasks a month | About ₹14 a month |
| 1,000 people with 20 tasks each | About ₹14,000 a month |
| A 2 minute "Call for me" | ₹7.80, plus ₹59 a month for the number |

"Find out how" isn't included, because we found no published price for it. Hosting runs on free plans today and will cost extra as Nirvah grows.

### Where it works

Nirvah works on any phone or computer with a modern browser and internet, in 11 languages. The person who asks needs no app or login. If they don't use the internet, they can ask on a normal phone call and you tell Nirvah afterwards. Calls go only to Indian mobile numbers.

### How we'd get people to use it

1. Start with 10 hostel students and their families for two weeks. They live away from home and get these requests on calls.
2. Measure how many requests get finished, and how many askers get told.
3. Fix what stops them, then open it to one full hostel.
4. Let the links spread it. Every ask link and helper link shows Nirvah to someone new.
5. Keep tasks free, and charge a small fee for calls, which cost the most.

## Run it yourself

You need Node.js 20.9 or newer and a Sarvam API key.

```bash
git clone https://github.com/MrGxmer0004/nirvah.git
cd nirvah
npm install
cp .env.example .env.local
```

Put your key after `SARVAM_API_KEY=` in `.env.local`, then start the app:

```bash
npm run dev
```

Open http://localhost:3000 and allow the microphone when the browser asks. You can also type.

To run the 46 test requests, use `npx tsx --env-file=.env.local evals/run.ts`. This uses Sarvam credits. To put the app online, import the repo in Vercel and add `SARVAM_API_KEY` as an environment variable.

Reminders need three more keys. `node scripts/make-keys.mjs` makes them and adds them to `.env.local`. Add the same three in Vercel: `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` and `CRON_SECRET`. Alerts at the exact time also need `QSTASH_URL` and `QSTASH_TOKEN` from [Upstash QStash](https://upstash.com/docs/qstash) in Vercel.

These parts stay off until you set them up. The settings are described in [`.env.example`](.env.example), apart from the database, whose names Vercel adds for you.

| Feature | What it needs |
|---|---|
| Ask links, helper links and reminders | An Upstash Redis database, connected in Vercel |
| Find out how | `COWORK_API_KEY`, then run `node scripts/make-guide-agent.mjs` for `COWORK_AGENT_ID` |
| Call for me | A Sarvam voice agent with a phone number, and the settings that start with `CALL_` |

`npm run dev` only pretends to make calls.

Built with Next.js, TypeScript and Tailwind CSS. The Sarvam key stays on the server.

## Your data

Tasks you add yourself are saved only in your browser, unless you tap **Remind me** on one or send a helper a message about it. So are the names you say to correct the voice. What people ask you through your link is kept on our server for 30 days, then deleted.

When you send a helper a message, Nirvah adds a link where they can answer with one tap. For that link, the message, your first name and their answer are kept on our server for 30 days. The link is made only when you tap **Send** or **Copy**, and never for a sensitive task.

**Remind me** saves your phone's alert address, who asked, the task, the time you promised and the mood you picked. This is deleted when the task is finished, or after 30 days. The alert goes to your phone through your browser's own push service, and only your browser can read it. A timer service, Upstash QStash, rings our server at the promised time. It gets that time and two random codes, never the names or the task. **Add to calendar** makes the file on your iPhone and sends nothing. On Android it opens Google Calendar with the task filled in. On a laptop, **Google Calendar** and **Send on WhatsApp** open those sites with the words filled in, only when you tap them.

**Find out how** sends the task to a Sarvam agent. The names of the people in the task, phone numbers, email addresses and house numbers are taken out first, and it doesn't look up anything about an OTP or a password.

**Say it in my own voice** sends your short recording to Sarvam, which makes an AI copy for that one message. Nirvah doesn't save the recording.

**Call for me** gives Sarvam the phone number and what to ask. Sarvam makes the call and may record it. Our server doesn't keep the number, and it deletes the result after 2 days.

The four digit code on an ask is made from a random number in the asker's browser. It contains no phone number.

What you say, type or photograph goes to Sarvam to be processed. We never store your recording or your photo. [Sarvam keeps documents and photos for 45 days by default](https://docs.sarvam.ai/doc-ai/resources/data-retention).
