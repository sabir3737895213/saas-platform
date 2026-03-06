/**
 * @deprecated Direct LLM calls from this package have been consolidated into
 * apps/api/src/services/aiGateway.ts. All AI access, credit checks, and billing
 * now go through the gateway exclusively.
 *
 * This stub is kept so that existing imports compile without changes.
 * The live implementation is aiGateway.handleIncomingMessage.
 */

export const handleIncomingMessage = async (
  _tenantId: string,
  _userText: string
): Promise<string> => {
  console.warn(
    "[packages/ai] handleIncomingMessage is deprecated — routed through aiGateway is required."
  );
  return "AI service is temporarily unavailable. Please try again.";
};
