import "server-only";

import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";

import type { Section, WritingTask } from "@/lib/exam/types";

import { SYSTEM_PROMPT, WritingEvaluationSchema, buildUserPrompt, type WritingEvaluation } from "./writing-rubric";

const MODEL = "claude-opus-5-5";

let client: Anthropic | undefined;

export function isWritingEvalConfigured(): boolean {
  return Boolean(process.env.ANTHROPIC_API_KEY);
}

export class WritingEvalError extends Error {
  constructor(
    message: string,
    readonly retryable: boolean,
  ) {
    super(message);
  }
}

export async function evaluateWithClaude(section: Section, task: WritingTask, text: string): Promise<WritingEvaluation> {
  // The SDK reads ANTHROPIC_API_KEY itself and retries 429/5xx twice.
  client ??= new Anthropic({ timeout: 120_000 });

  let response;
  try {
    response = await client.beta.messages.parse({
      model: MODEL,
      max_tokens: 16000,
      thinking: { type: "adaptive" },
      output_config: { effort: "medium", format: betaZodOutputFormat(WritingEvaluationSchema) },
      // If the primary model declines, the API re-runs the request on a fallback model.
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      system: SYSTEM_PROMPT,
      messages: [{ role: "user", content: buildUserPrompt(section, task, text) }],
    });
  } catch (err) {
    if (err instanceof Anthropic.AuthenticationError || err instanceof Anthropic.PermissionDeniedError) {
      console.error("[writing-eval] API key rejected:", err.status);
      throw new WritingEvalError("AI feedback is misconfigured on the server.", false);
    }
    if (err instanceof Anthropic.RateLimitError) {
      throw new WritingEvalError("The AI examiner is busy right now. Please try again in a minute.", true);
    }
    if (err instanceof Anthropic.APIError) {
      console.error("[writing-eval] API error:", err.status, err.message);
      throw new WritingEvalError("The AI examiner could not be reached. Please try again.", true);
    }
    throw err;
  }

  if (response.stop_reason === "refusal") {
    throw new WritingEvalError("This text could not be evaluated. Please revise it and try again.", false);
  }
  if (response.stop_reason === "max_tokens" || !response.parsed_output) {
    console.error("[writing-eval] unusable response:", response.stop_reason);
    throw new WritingEvalError("The AI examiner returned an incomplete result. Please try again.", true);
  }
  return response.parsed_output;
}
