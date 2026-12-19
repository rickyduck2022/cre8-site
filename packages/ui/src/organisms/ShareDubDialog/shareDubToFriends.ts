export async function shareDubToFriends(
  buddyIds: string[],
  dubId: string,
  text: string,
  sendMessage: (buddyId: string, text: string, dubId: string) => boolean | Promise<boolean>,
): Promise<{ sent: string[]; failed: string[]; error?: string }> {
  const sent: string[] = [];
  const failed: string[] = [];
  let error: string | undefined;
  for (const buddyId of [...new Set(buddyIds)]) {
    try {
      if (await sendMessage(buddyId, text, dubId)) sent.push(buddyId);
      else failed.push(buddyId);
    } catch (sendError) {
      console.warn("Unable to share dub with recipient.", sendError);
      failed.push(buddyId);
      error ??= sendError instanceof Error && sendError.message ? sendError.message : undefined;
    }
  }
  return { sent, failed, error };
}

/** Seconds to wait before retrying, parsed from a rate-limit message, if any. */
export function shareRetryDelaySeconds(message?: string): number {
  if (!message || !/rate|too many|429|limit/i.test(message)) return 0;
  const match = message.match(/(\d+)\s*(?:s|sec|secs|second|seconds)\b/i);
  return match ? Math.min(Number(match[1]), 300) : 0;
}
