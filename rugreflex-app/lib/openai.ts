const GEMINI_API_URL =
  "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.6-flash:generateContent";

type GeminiResponse = {
  candidates?: Array<{
    content?: {
      parts?: Array<{
        text?: string;
      }>;
    };
  }>;
};

function getApiKey(): string {
  const key = process.env.GEMINI_API_KEY;

  if (!key) {
    throw new Error("GEMINI_API_KEY is not configured.");
  }

  return key;
}

function extractText(data: GeminiResponse): string {
  return (
    data.candidates
      ?.flatMap((candidate) => candidate.content?.parts ?? [])
      .map((part) => part.text ?? "")
      .join("")
      .trim() || ""
  );
}

export async function generateRugReflexAI(params: {
  instructions: string;
  input: string;
  model?: string;
}): Promise<string> {
  const requestBody = {
    systemInstruction: {
      parts: [{ text: params.instructions }],
    },
    contents: [
      {
        role: "user",
        parts: [{ text: params.input }],
      },
    ],
  };

  let response: Response | null = null;
  let lastError = "";

  for (let attempt = 1; attempt <= 3; attempt += 1) {
    response = await fetch(GEMINI_API_URL, {
      method: "POST",
      headers: {
        "x-goog-api-key": getApiKey(),
        "Content-Type": "application/json",
      },
      body: JSON.stringify(requestBody),
    });

    if (response.ok) {
      break;
    }

    const errorText = await response.text();
    lastError = `Gemini API request failed (${response.status}): ${errorText.slice(0, 500)}`;

    if (response.status !== 429 && response.status !== 503) {
      throw new Error(lastError);
    }

    if (attempt < 3) {
      await new Promise((resolve) => setTimeout(resolve, attempt * 1500));
    }
  }

  if (!response || !response.ok) {
    throw new Error(lastError || "Gemini API request failed.");
  }

  const data = (await response.json()) as GeminiResponse;
  const text = extractText(data);

  if (!text) {
    throw new Error("Gemini returned an empty response.");
  }

  return text;
}
