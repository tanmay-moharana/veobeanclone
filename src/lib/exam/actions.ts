"use server";

import { evaluateWithClaude, isWritingEvalConfigured, WritingEvalError } from "@/lib/ai/writing-eval";
import { MAX_POINTS, scoreEvaluation, type WritingEvaluation } from "@/lib/ai/writing-rubric";
import { getSection } from "@/lib/exam/catalog";
import { gradeSection, parseAnswers } from "@/lib/exam/grade";
import type { GradeResult } from "@/lib/exam/types";

// Server Actions are reachable by direct POST, so every argument is treated as untrusted.

export async function gradeAnswers(certSlug: string, sectionSlug: string, answers: unknown): Promise<GradeResult> {
  const section = typeof certSlug === "string" && typeof sectionSlug === "string" ? getSection(certSlug, sectionSlug) : undefined;
  if (!section || section.mode !== "interactive") throw new Error("Unknown section");

  const parsed = parseAnswers(answers);
  if (!parsed) throw new Error("Invalid answers");

  return gradeSection(section, parsed);
}

// Below this a text can't be marked meaningfully, so the API isn't called.
const MIN_WORDS_FOR_FEEDBACK = 20;

export type WritingFeedback =
  | { status: "ok"; wordCount: number; points: number; maxPoints: number; evaluation: WritingEvaluation }
  | { status: "unavailable" | "too_short" | "error"; wordCount: number; message: string; retryable?: boolean };

export async function evaluateWriting(certSlug: string, sectionSlug: string, text: unknown): Promise<WritingFeedback> {
  const section = typeof certSlug === "string" && typeof sectionSlug === "string" ? getSection(certSlug, sectionSlug) : undefined;
  const task = section?.mode === "prompt" ? section.units[0]?.task : undefined;
  if (!section || !task) throw new Error("Unknown section");
  if (typeof text !== "string" || text.length > 10_000) throw new Error("Invalid text");

  const trimmed = text.trim();
  const wordCount = trimmed ? trimmed.split(/\s+/).length : 0;
  if (wordCount < MIN_WORDS_FOR_FEEDBACK) {
    return { status: "too_short", wordCount, message: `Write at least ${MIN_WORDS_FOR_FEEDBACK} words to get feedback.` };
  }
  if (!isWritingEvalConfigured()) {
    return { status: "unavailable", wordCount, message: "AI evaluation is not configured on this server." };
  }

  // TODO: require sign-in and deduct a credit before this call (PRD F4, F9).
  try {
    const evaluation = await evaluateWithClaude(section, task, trimmed);
    return { status: "ok", wordCount, points: scoreEvaluation(evaluation), maxPoints: MAX_POINTS, evaluation };
  } catch (err) {
    if (err instanceof WritingEvalError) {
      return { status: "error", wordCount, message: err.message, retryable: err.retryable };
    }
    console.error("[evaluateWriting]", err);
    return { status: "error", wordCount, message: "Something went wrong. Please try again.", retryable: true };
  }
}
