export type ScheduleSuggestion = {
  title: string;
  startDate: string;
  durationMinutes?: number;
  category?: string;
  repeatType?: string;
  repeatDays?: number[];
  repeatIntervalWeeks?: number;
  reason?: string;
};

export type ScheduleProposal = {
  suggestions: ScheduleSuggestion[];
  assumptions: string[];
  questions: string[];
};

export type SmartPlannerResult =
  | { success: true; proposal: ScheduleProposal }
  | { success: false; error: string };

export type PlannerImage = {
  uri: string;
  base64: string;
  mimeType?: string;
};

const REQUEST_TIMEOUT_MS = 30_000;
const MAX_REQUEST_LENGTH = 4_000;

function isScheduleProposal(value: unknown): value is ScheduleProposal {
  if (!value || typeof value !== "object") return false;
  const proposal = value as Partial<ScheduleProposal>;
  return (
    Array.isArray(proposal.suggestions) &&
    proposal.suggestions.length <= 20 &&
    proposal.suggestions.every(
      (suggestion) =>
        suggestion &&
        typeof suggestion.title === "string" &&
        suggestion.title.trim().length > 0 &&
        typeof suggestion.startDate === "string" &&
        !Number.isNaN(Date.parse(suggestion.startDate)) &&
        (suggestion.durationMinutes === undefined ||
          (Number.isInteger(suggestion.durationMinutes) &&
            suggestion.durationMinutes > 0)),
    ) &&
    Array.isArray(proposal.assumptions) &&
    Array.isArray(proposal.questions)
  );
}

/**
 * Returns the safe MIME type to use for a timetable image.
 * Derives the type from the picker-supplied mimeType or, as a fallback,
 * from the file extension in the URI. Defaults to image/jpeg.
 * HEIC/HEIF are not accepted by Gemini Vision — callers must reject those
 * before reaching this function.
 */
function resolveImageMimeType(mimeType: string | undefined, uri: string): string {
  if (mimeType && mimeType !== "image/heic" && mimeType !== "image/heif") {
    return mimeType;
  }
  const lower = uri.toLowerCase();
  if (lower.includes(".png")) return "image/png";
  if (lower.includes(".webp")) return "image/webp";
  if (lower.includes(".gif")) return "image/gif";
  return "image/jpeg";
}

export async function requestScheduleProposal(
  request: string,
  context: {
    timeZone: string;
    busyDates: string[];
    /** Current proposal passed back for follow-up refinement requests. */
    currentProposal?: ScheduleSuggestion[];
  },
  image?: PlannerImage,
): Promise<SmartPlannerResult> {
  // Read the backend base URL from the public env variable
  const baseUrl = process.env.EXPO_PUBLIC_SMART_PLANNER_URL;
  const trimmedRequest = request.trim();

  if (!baseUrl) {
    return {
      success: false,
      error:
        "Smart Planner is not configured yet. Your local Planner still works normally.",
    };
  }
  if (!trimmedRequest) {
    return {
      success: false,
      error: "Describe what you need to schedule first.",
    };
  }
  if (trimmedRequest.length > MAX_REQUEST_LENGTH) {
    return {
      success: false,
      error: "Please keep the request under 4,000 characters.",
    };
  }

  // Build the full endpoint URL: <baseUrl>/plan
  const endpoint = `${baseUrl.replace(/\/$/, "")}/plan`;

  // Build multipart/form-data body
  const form = new FormData();
  form.append("request", trimmedRequest);
  form.append("timeZone", context.timeZone);
  form.append("busyDates", JSON.stringify(context.busyDates));

  // If this is a follow-up refinement, include the current proposal as context
  if (context.currentProposal && context.currentProposal.length > 0) {
    form.append("currentProposal", JSON.stringify(context.currentProposal));
  }

  if (image) {
    // Reject HEIC/HEIF up-front — Gemini Vision does not accept those formats.
    const rawMime = image.mimeType ?? "";
    if (rawMime === "image/heic" || rawMime === "image/heif") {
      return {
        success: false,
        error:
          "This image format isn't supported. Please export the photo as a JPEG or PNG and try again.",
      };
    }

    // React Native's Blob constructor does NOT support ArrayBuffer/Uint8Array,
    // and fetch(dataUrl) silently returns a zero-byte response for data: URIs.
    // The correct approach in React Native is to pass the local file URI
    // directly as a FormData entry — the native networking stack reads the
    // file bytes without any JS-level conversion.
    const mimeType = resolveImageMimeType(image.mimeType, image.uri);
    const extension = mimeType.split("/")[1] ?? "jpg";
    const fileName = `timetable.${extension}`;

    console.log("[smartPlanner] image uri:", image.uri);
    console.log("[smartPlanner] image mimeType:", mimeType);
    console.log("[smartPlanner] image filename:", fileName);

    // FormData accepts a plain object {uri, name, type} in React Native.
    // TypeScript doesn't know this shape so we cast through unknown.
    form.append(
      "image",
      { uri: image.uri, name: fileName, type: mimeType } as unknown as Blob,
    );
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    // Do NOT set Content-Type manually — the runtime sets the correct
    // multipart/form-data boundary automatically when sending FormData.
    const response = await fetch(endpoint, {
      method: "POST",
      body: form,
      signal: controller.signal,
    });

    if (response.status === 429) {
      return {
        success: false,
        error: "Smart Planner is busy right now. Please try again in a moment.",
      };
    }
    if (response.status === 400) {
      return {
        success: false,
        error:
          "Smart Planner could not understand the request. Please rephrase and try again.",
      };
    }
    if (!response.ok) {
      return {
        success: false,
        error: "Smart Planner is temporarily unavailable. Please try again later.",
      };
    }

    const body: unknown = await response.json();
    if (!isScheduleProposal(body)) {
      return {
        success: false,
        error:
          "Smart Planner returned an unexpected response. Please try again.",
      };
    }

    return { success: true, proposal: body };
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") {
      return {
        success: false,
        error:
          "Smart Planner took too long to respond. Check your connection and try again.",
      };
    }
    return {
      success: false,
      error:
        "Could not reach Smart Planner. Check that the backend is running and try again.",
    };
  } finally {
    clearTimeout(timeout);
  }
}
