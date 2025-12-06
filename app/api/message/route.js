import { NextResponse } from "next/server";
import fs from "fs";

// ==============================
// CONFIG
// ==============================
const HISTORY_FILE = "conversation-history.json";
const TARGET_PHONE = "919709503305";
const WHATSAPP_API_URL = "http://localhost:2000/send/message";

const GEMINI_API_KEY = process.env.GEMINI_API_KEY;
const GEMINI_MODEL = "gemini-2.5-flash-lite";

if (!GEMINI_API_KEY) {
  console.warn("⚠️ WARNING: GEMINI_API_KEY is missing!");
}

// ==============================
// SEND WHATSAPP MESSAGE
// ==============================
async function sendWhatsAppMessage(message, phone) {
  try {
    const res = await fetch(WHATSAPP_API_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ is_forwarded: false, message, phone }),
    });

    if (!res.ok) {
      console.error("WhatsApp send error:", await res.text());
    }

    return res;
  } catch (err) {
    console.error("WhatsApp send error:", err);
  }
}

// ==============================
// API ROUTES
// ==============================
export async function POST(request) {
  try {
    const body = await request.json().catch(() => ({}));

    const from = body?.from || "";
    const text = body?.message?.text || "";

    if (!from.includes(TARGET_PHONE)) {
      return NextResponse.json({ message: "Ignored - not target number" });
    }

    console.log("📩 Received:", text);

    saveToHistory("user", text);

    const reply = await generateLLMResponse(text);

    saveToHistory("assistant", reply);

    await sendWhatsAppMessage(reply, `${TARGET_PHONE}@s.whatsapp.net`);

    return NextResponse.json({ message: "Message sent successfully" });
  } catch (err) {
    console.error("POST Error:", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

export async function GET() {
  return NextResponse.json({ message: "WhatsApp Bot API - Active" });
}

// ==============================
// GENERATE LLM RESPONSE
// ==============================
async function generateLLMResponse(prompt) {
  try {
    let history = loadHistory().slice(-12);

    // Convert history roles to Gemini-valid roles
    const contents = [
      ...history.map((msg) => ({
        role: msg.role === "assistant" ? "model" : "user",
        parts: [{ text: msg.message }],
      })),
      { role: "user", parts: [{ text: prompt }] }
    ];

    const url = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent?key=${GEMINI_API_KEY}`;

    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ contents }),
    });

    const data = await res.json();
    console.log("🤖 LLM Raw:", data);

    const parts = data?.candidates?.[0]?.content?.parts;

    if (!parts?.length) return "I couldn't understand that.";

    return parts.map((p) => p.text || "").join("\n").trim();
  } catch (err) {
    console.error("Gemini Error:", err);
    return "Error generating response.";
  }
}

// ==============================
// HISTORY FUNCTIONS
// ==============================
export function saveToHistory(role, message) {
  try {
    const history = loadHistory();
    history.push({ role, message });

    fs.writeFileSync(HISTORY_FILE, JSON.stringify(history, null, 2));
  } catch (err) {
    console.error("History save error:", err);
  }
}

export function loadHistory() {
  try {
    if (!fs.existsSync(HISTORY_FILE)) return [];
    return JSON.parse(fs.readFileSync(HISTORY_FILE, "utf-8"));
  } catch (err) {
    console.error("History load error:", err);
    return [];
  }
}
