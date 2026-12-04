// Lists the Gemini models this API key can call (free; nothing is generated).
//   npx tsx scripts/gemini-models.ts
import "dotenv/config";
import { GoogleGenAI } from "@google/genai";

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
const pager = await ai.models.list();
for await (const model of pager) {
  if (model.name?.includes("gemini") && model.supportedActions?.includes("generateContent")) {
    console.log(model.name?.replace("models/", "").padEnd(40), model.displayName ?? "");
  }
}
