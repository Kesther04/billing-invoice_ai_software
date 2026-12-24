import Groq from "groq-sdk";
import { env } from "../../../config/env";
import { logger } from "../../../shared/utils/logger";
import { getSystemPrompt, buildUserMessage } from "./ai.prompt";
import { parseAIResponse, ParseError } from "./ai.parser";
import * as aiRepository from "./ai.repository";
import { linkRecipient } from "../invoices/invoice.service";
import type { GenerateInvoiceResponse, PromptRunDTO } from "./ai.types";

/** Safe to show the user as is. */
export class AIDraftError extends Error {}

const client = new Groq({
  apiKey: env.GROQ_API_KEY!,
});

/**
 * Generates a structured invoice draft from a natural language prompt.
 * Persists the PromptRun (success or failure) for history.
 * Saves the result as a draft invoice and returns it for review.
 */
export async function generateInvoiceDraft(params: {
  prompt: string;
  organizationId: string;
  createdById?: string;
}): Promise<GenerateInvoiceResponse> {
  const { prompt, organizationId, createdById } = params;
  const sender = await aiRepository.getSenderIdentity(createdById, organizationId);

  let rawResponse: string;

  try {
    const message = await client.chat.completions.create({
      model: env.GROQ_MODEL ?? "openai/gpt-oss-20b",
      temperature: 0.0,
      max_tokens: 1024,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: getSystemPrompt(undefined, sender.name, sender.email) },
        { role: "user", content: buildUserMessage(prompt) },
      ],
    });

    const choice = message.choices[0];
    if (!choice?.message?.content) {
      throw new Error("AI service returned an empty response.");
    }
    rawResponse = choice.message.content;
  } catch (err) {
    await aiRepository.createErrorRun({
      prompt,
      error: "The AI assistant wasn't available.",
      organizationId,
      createdById,
    });
    logger.error({ err, organizationId }, "[ai] invoice drafting call failed");
    throw new AIDraftError("The AI assistant isn't responding right now. Try again shortly, or fill in the invoice yourself.");
  }

  let draft;
  try {
    draft = parseAIResponse(rawResponse);
  } catch (err) {
    const message = err instanceof ParseError
      ? err.message
      : "AI returned an unexpected response format.";

    await aiRepository.createErrorRun({
      prompt,
      error: message,
      organizationId,
      createdById,
    });
    throw new AIDraftError(message);
  }

  // The sender is always the logged-in user, never whatever the model
  // guessed. Only an address the prompt itself supplied is kept.
  draft.fromParty = {
    name:    sender.name,
    email:   sender.email,
    company: sender.company,
    address: draft.fromParty?.address,
  };

  // Every recipient becomes a saved client, the same rule as every other
  // invoice: an existing client is matched (email, then unique name),
  // otherwise one is recorded now, even with partial details, which can be
  // completed later in the Clients module.
  const recipient = await linkRecipient(organizationId, undefined, draft.toParty);
  draft.toParty = recipient.to;
  draft.clientId = recipient.clientId;

  const run = await aiRepository.createSuccessRun({
    prompt,
    draft,
    organizationId,
    createdById,
  });

  return {
    draft,
    promptRunId: run.id,
    invoiceId: run.invoiceId,
  };
}

/**
 * Returns the prompt history for an org, used by the AI Billing page's
 * history panel. Non critical: failure here should never block the UI.
 */
export async function getPromptHistory(
  organizationId: string,
  limit = 20
): Promise<PromptRunDTO[]> {
  return aiRepository.listPromptHistory(organizationId, limit);
}