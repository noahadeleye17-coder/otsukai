// One tiny Gemini request with a timer, to check the key and model respond.
//   npx tsx scripts/gemini-ping.ts [model]
import "dotenv/config";
import { GoogleGenAI } from "@google/genai";

const model = process.argv[2] || process.env.GEMINI_MODEL || "gemini-3.5-flash";
const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY, httpOptions: { timeout: 60_000 } });
const started = Date.now();
try {
  const res = await ai.models.generateContent({ model, contents: "Reply with the single word: ready" });
  console.log(model, `${Date.now() - started}ms`, JSON.stringify(res.text), res.candidates?.[0]?.finishReason);
} catch (err) {
  console.log(model, `${Date.now() - started}ms`, "ERROR", err instanceof Error ? err.message.slice(0, 400) : err);
}
