"use client";

import { useState } from "react";
import { saveName, savedNames } from "@/lib/names";
import { ENGLISH, TapToSpeak } from "./TapToSpeak";
import { Spinner } from "./icons";
import { Button, Choices, Problem, fieldStyle } from "./ui";

const HINDI_LETTERS = /^[\p{Script=Devanagari}\s]+$/u;

/** The user says a name the right way, and the voice uses it from then on. */
export function NameFix({ people, working, onSaved, onCancel }: {
  people: string[];
  working: boolean;
  onSaved: () => void;
  onCancel: () => void;
}) {
  const [person, setPerson] = useState(people[0]);
  const [spoken, setSpoken] = useState(() => savedNames(people)[people[0]] ?? "");
  const [problem, setProblem] = useState("");
  const [speaking, setSpeaking] = useState(false);

  return (
    <form
      className="fade-in flex flex-col gap-4 border-t border-line pt-5"
      onSubmit={(event) => {
        event.preventDefault();
        if (speaking) return;
        if (!HINDI_LETTERS.test(spoken) || !spoken.trim()) return setProblem("Write the name in Hindi letters, such as रिया.");
        saveName(person, spoken);
        onSaved();
      }}
    >
      {people.length > 1 && (
        <Choices
          legend="Which name?"
          name="person"
          options={people.map((name) => [name, name])}
          value={person}
          onChoose={(name) => {
            if (speaking) return; // what is being said belongs to the name that was chosen
            setPerson(name);
            setSpoken(savedNames([name])[name] ?? "");
            setProblem("");
          }}
        />
      )}
      <TapToSpeak
        disabled={working}
        isName
        words={{ ...ENGLISH, tapToSpeak: `Tap and say ${person}` }}
        onBusy={setSpeaking}
        onProblem={setProblem}
        onText={setSpoken}
      />
      <label className="flex flex-col gap-1">
        <span className="text-soft">The voice will say</span>
        <input
          className={fieldStyle}
          lang="hi"
          value={spoken}
          maxLength={40}
          disabled={working}
          onChange={(event) => {
            setSpoken(event.target.value);
            setProblem("");
          }}
        />
      </label>
      {problem && <Problem>{problem}</Problem>}
      <Button type="submit" look="main" disabled={working || speaking || !spoken.trim()}>
        {working ? <><Spinner />Making the voice again…</> : "Use this name"}
      </Button>
      <Button look="quiet" disabled={working} onClick={onCancel}>Cancel</Button>
    </form>
  );
}
