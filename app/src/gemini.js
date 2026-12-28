// Sends one request to the Gemini API.
// The key comes from app/.env.local, which git ignores. Never write a key in the code.
const API_KEY = import.meta.env.VITE_GEMINI_API_KEY;
const MODEL = import.meta.env.VITE_GEMINI_MODEL || "gemini-3.5-flash-lite";

export const hasApiKey = Boolean(API_KEY);

export async function callGemini(body) {
  if (!hasApiKey) {
    throw new Error("No API key set. Copy .env.example to .env.local and add your key");
  }

  const response = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": API_KEY },
      body: JSON.stringify(body),
    }
  );

  const data = await response.json();
  if (data.error) {
    throw new Error(data.error.message || `Gemini returned ${response.status}`);
  }
  return data;
}
