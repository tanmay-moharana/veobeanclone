"use client";

import { CircleCheck, CircleDashed, CircleX } from "lucide-react";
import { useState, useTransition } from "react";

import type { Grade, WritingEvaluation } from "@/lib/ai/writing-rubric";
import { evaluateWriting, type WritingFeedback } from "@/lib/exam/actions";
import type { PublicSection } from "@/lib/exam/types";

export function WritingPlayer({ section }: { section: PublicSection }) {
  const unit = section.units[0];
  const [text, setText] = useState("");
  const [feedback, setFeedback] = useState<WritingFeedback | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const wordCount = text.trim() ? text.trim().split(/\s+/).length : 0;
  const minWords = unit.task?.minWords ?? 0;

  function submit() {
    setError(null);
    startTransition(async () => {
      try {
        setFeedback(await evaluateWriting(section.certSlug, section.sectionSlug, text));
      } catch {
        setError("Could not submit your text. Please try again.");
      }
    });
  }

  return (
    <section className="space-y-5">
      <p className="text-sm italic text-muted">{unit.instructions}</p>

      {unit.contexts.map(
        (ctx, i) =>
          ctx.kind !== "audio" && (
            <div key={i} className="rounded-xl border border-border bg-surface p-5">
              {ctx.label && <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted">{ctx.label}</p>}
              <p className="whitespace-pre-line leading-7">{ctx.content}</p>
            </div>
          ),
      )}

      {unit.task && (
        <div className="rounded-xl border border-primary/30 bg-primary-soft p-5">
          <p className="font-medium">{unit.task.instructions}</p>
          <ul className="mt-3 list-disc space-y-1 pl-5">
            {unit.task.bulletPoints.map((b) => (
              <li key={b}>{b}</li>
            ))}
          </ul>
        </div>
      )}

      <div className="rounded-xl border border-border bg-surface p-4">
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          rows={12}
          placeholder="Lieber Paul, …"
          aria-label="Your answer"
          className="w-full resize-y rounded-lg border border-border bg-background p-3 leading-7 outline-none focus:border-primary"
        />
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
          <span className={`text-sm ${wordCount >= minWords ? "text-success" : "text-muted"}`}>
            {wordCount} words{minWords ? ` (aim for ${minWords}+)` : ""}
          </span>
          <button
            type="button"
            onClick={submit}
            disabled={pending || wordCount === 0}
            className="rounded-lg bg-primary px-5 py-2 text-sm font-semibold text-white hover:bg-primary-strong disabled:cursor-not-allowed disabled:opacity-50"
          >
            {pending ? "Submitting…" : "Submit for feedback"}
          </button>
        </div>
        {error && <p className="mt-3 text-sm text-danger">{error}</p>}
        {feedback && feedback.status !== "ok" && (
          <p
            role={feedback.status === "error" ? "alert" : undefined}
            className={`mt-3 rounded-lg p-3 text-sm ${feedback.status === "error" ? "bg-danger-soft text-danger" : "bg-background text-muted"}`}
          >
            {feedback.message}
          </p>
        )}
      </div>

      {feedback?.status === "ok" && (
        <EvaluationReport
          evaluation={feedback.evaluation}
          points={feedback.points}
          maxPoints={feedback.maxPoints}
          wordCount={feedback.wordCount}
        />
      )}
    </section>
  );
}

const CRITERIA = [
  ["taskCompletion", "Task completion"],
  ["communication", "Communication"],
  ["accuracy", "Accuracy"],
] as const;

const GRADE_STYLE: Record<Grade, string> = {
  A: "bg-success-soft text-success",
  B: "bg-success-soft text-success",
  C: "bg-danger-soft text-danger",
  D: "bg-danger-soft text-danger",
};

const COVERAGE = {
  covered: { icon: CircleCheck, className: "text-success", label: "Covered" },
  partly: { icon: CircleDashed, className: "text-muted", label: "Partly covered" },
  missing: { icon: CircleX, className: "text-danger", label: "Missing" },
} as const;

function EvaluationReport({
  evaluation: e,
  points,
  maxPoints,
  wordCount,
}: {
  evaluation: WritingEvaluation;
  points: number;
  maxPoints: number;
  wordCount: number;
}) {
  return (
    <div aria-live="polite" className="space-y-4 rounded-xl border border-border bg-surface p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-lg font-semibold">AI feedback</h2>
        <p className="text-sm text-muted">
          <span className="text-2xl font-bold text-foreground">{points}</span> / {maxPoints} points · {wordCount} words
        </p>
      </div>

      {e.relevance !== "on_task" && (
        <p className="rounded-lg bg-danger-soft p-3 text-sm text-danger">
          {e.relevance === "not_german"
            ? "This text doesn't seem to be in German, so it can't score points."
            : "This text doesn't answer the task, so it can't score points."}
        </p>
      )}

      <p className="leading-7">{e.summary}</p>

      <ul className="grid gap-3 sm:grid-cols-3">
        {CRITERIA.map(([key, label]) => (
          <li key={key} className="rounded-lg border border-border p-3">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium">{label}</span>
              <span className={`rounded px-2 py-0.5 text-sm font-bold ${GRADE_STYLE[e[key].grade]}`}>{e[key].grade}</span>
            </div>
            <p className="mt-2 text-sm text-muted">{e[key].comment}</p>
          </li>
        ))}
      </ul>

      {e.leitpunkte.length > 0 && (
        <div>
          <h3 className="mb-2 text-sm font-semibold uppercase tracking-wide text-muted">Guiding points</h3>
          <ul className="space-y-2">
            {e.leitpunkte.map((lp, i) => {
              const c = COVERAGE[lp.coverage];
              return (
                <li key={i} className="flex gap-2 text-sm">
                  <c.icon aria-label={c.label} className={`mt-0.5 size-4 shrink-0 ${c.className}`} />
                  <span>
                    <span className="font-medium">{lp.point}</span> <span className="text-muted">— {lp.comment}</span>
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {e.errors.length > 0 && (
        <div>
          <h3 className="mb-2 text-sm font-semibold uppercase tracking-wide text-muted">Corrections</h3>
          <ul className="space-y-3">
            {e.errors.slice(0, 8).map((err, i) => (
              <li key={i} className="text-sm">
                <p>
                  <del className="text-danger">{err.excerpt}</del> → <ins className="font-medium text-success no-underline">{err.correction}</ins>
                </p>
                <p className="text-muted">{err.explanation}</p>
              </li>
            ))}
          </ul>
        </div>
      )}

      <p className="text-xs text-muted">AI estimate using the telc B1 criteria. Not an official score.</p>
    </div>
  );
}
