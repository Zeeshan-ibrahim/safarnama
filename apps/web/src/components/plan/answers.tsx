import { Pencil } from "lucide-react";
import Link from "next/link";
import type { PlaceOption } from "@/lib/places";
import { type Answers, planHref, type Step, STEPS } from "@/lib/trip";

export interface Places {
  from?: PlaceOption;
  to?: PlaceOption;
}

function label(step: Step, answers: Answers, places: Places) {
  switch (step) {
    case "from":
      return places.from?.name;
    case "to":
      return places.to && `to ${places.to.name}`;
    case "by":
      return answers.by && (answers.by === "own" ? "Own car" : "Rental car");
    case "style":
      return (
        answers.style &&
        (answers.style === "direct" ? "Going direct" : "Exploring on the way")
      );
  }
}

/** What has been answered so far. Each one leads back to its question. */
export function AnswerLinks({
  answers,
  places,
  except,
}: {
  answers: Answers;
  places: Places;
  except: Step | null;
}) {
  const given = STEPS.flatMap((step) => {
    const text = step !== except && label(step, answers, places);
    return text ? [{ step, text }] : [];
  });
  if (given.length === 0) return null;
  return (
    <ul aria-label="Your answers" className="mt-6 flex flex-wrap gap-2">
      {given.map(({ step, text }) => (
        <li key={step}>
          <Link
            href={planHref(answers, step)}
            className="bg-panel hover:bg-pine-tint flex min-h-11 items-center gap-2 rounded-lg px-3 text-sm font-semibold"
          >
            <span className="sr-only">Change: </span>
            {text}
            <Pencil aria-hidden="true" className="text-muted size-4" />
          </Link>
        </li>
      ))}
    </ul>
  );
}
