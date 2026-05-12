export const dynamic = "force-dynamic";

import { getDashboardRealtimeData } from "@/lib/dashboard-realtime";
import { ensureWebUser } from "@/lib/guards";
import { normalizeTimeFields } from "@/lib/http";

const STREAM_INTERVAL_MS = 1000;
const encoder = new TextEncoder();

function encodeEvent(data: unknown) {
  return encoder.encode(`data: ${JSON.stringify(normalizeTimeFields(data))}\n\n`);
}

export async function GET(request: Request) {
  const guard = ensureWebUser(request);
  if ("error" in guard) return guard.error;

  let timer: ReturnType<typeof setInterval> | null = null;

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      const push = () => {
        try {
          controller.enqueue(encodeEvent(getDashboardRealtimeData(guard.auth)));
        } catch (error) {
          controller.error(error);
          if (timer) {
            clearInterval(timer);
            timer = null;
          }
        }
      };

      push();
      timer = setInterval(push, STREAM_INTERVAL_MS);

      request.signal.addEventListener("abort", () => {
        if (timer) {
          clearInterval(timer);
          timer = null;
        }
        try {
          controller.close();
        } catch {}
      });
    },
    cancel() {
      if (timer) {
        clearInterval(timer);
        timer = null;
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
