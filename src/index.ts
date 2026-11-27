import { compact, type ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { isAbsolute } from "node:path";

// Keep the user's compaction instructions intact. Format the result locally.
export default function (pi: ExtensionAPI) {
  pi.on("session_before_compact", async (event, ctx) => {
    if (event.signal.aborted) return { cancel: true };
    try {
      const file = ctx.sessionManager.getSessionFile();
      if (!file || !isAbsolute(file) || !ctx.model) {
        ctx.ui.notify("Session path or model unavailable; using default compaction.", "warning");
        return;
      }
      const result = await compact(
        event.preparation,
        ctx.model,
        undefined,
        undefined,
        event.customInstructions,
        event.signal,
        ctx.thinkingLevel,
        (model, context, options) => ctx.modelRegistry.streamSimple(model, context, options),
      );
      if (event.signal.aborted) return { cancel: true };
      const header = `原始会话记录：${file}`;
      if (result.summary.split(/\r?\n/, 1)[0] !== header) {
        result.summary = `${header}\n\n${result.summary}`;
      }
      return { compaction: result };
    } catch (error) {
      if (event.signal.aborted) return { cancel: true };
      ctx.ui.notify(`Custom compaction failed; using default compaction: ${error instanceof Error ? error.message : String(error)}`, "warning");
      return;
    }
  });
}
