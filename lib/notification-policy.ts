export function deliveryFailure(status?: number, retryAfter?: number) {
  if (status === 429) return { status: "retry", delaySeconds: Math.max(60, retryAfter ?? 60) };
  if (status === 400 || status === 401 || status === 403 || status === 404) return { status: "rejected", delaySeconds: 0 };
  return { status: "uncertain", delaySeconds: 0 };
}
export function safeDeliveryError(error: unknown) {
  return (error instanceof Error ? error.message : "Unknown delivery error")
    .replace(/bot\d+:[^\s/]+/gi, "bot[redacted]").slice(0, 400);
}
