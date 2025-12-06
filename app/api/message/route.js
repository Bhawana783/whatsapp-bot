import { NextResponse } from 'next/server';
import fs from 'fs';

const HISTORY_FILE = 'conversation-history.json'

const PHONE_NUMBER = "919999999999"; // Replace with your target phone number
const WHATSAPP_API_URL = 'http://localhost:2000/send/message';

const GEMINI_API_KEY = process.env.GEMINI_API_KEY;
const GEMINI_MODEL = 'gemini-2.5-flash-lite';

async function sendWhatsAppMessage(message, phone) {
  return fetch(WHATSAPP_API_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      is_forwarded: false,
      message,
      phone
    }),
  });
}

export async function POST(request) {
  const body = await request.json();
  
  if (!body.from || !body.from.includes(PHONE_NUMBER)) {
    return NextResponse.json({ message: 'Ignored - not target number' });
  }

  const userMessage = body.message?.text;
  console.log('Received message:', userMessage);
  saveToHistory('user', userMessage);

  //const echoMessage = `Echo: ${userMessage}`;
  const reply = await generateLLMResponse(userMessage);
  saveToHistory('model', reply);
  await sendWhatsAppMessage(reply, `${PHONE_NUMBER}@s.whatsapp.net`);

  return NextResponse.json({ message: 'Message sent successfully' });
}

export async function GET(request) {
  return NextResponse.json({ message: 'WhatsApp Bot API - Masterclass' }); 
}

// define the function
async function generateLLMResponse(prompt) {
  const history = loadHistory();
  const contents = history.map(h => ({
    role: h.role === 'user' ? 'user' : 'model',
    parts: [{ text: h.message }]
  }));

  const url = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent?key=${GEMINI_API_KEY}`;
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body:  JSON.stringify({ contents })
  });

  const data = await res.json();
  console.log('LLM raw response:', data);
  const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
  console.log('LLM response:', text);
  return text || 'No response from LLM';
}


export function saveToHistory(role, message) {
  let history = [];
  if (fs.existsSync(HISTORY_FILE)) {
    const data = fs.readFileSync(HISTORY_FILE, 'utf-8');
    history = JSON.parse(data);
  }
  history.push({ role, message });
  fs.writeFileSync(HISTORY_FILE, JSON.stringify(history, null, 2), 'utf-8');
}

export function loadHistory() {
  if (fs.existsSync(HISTORY_FILE)) {
    const data = fs.readFileSync(HISTORY_FILE, 'utf-8');
    return JSON.parse(data);
  }
  return [];
}