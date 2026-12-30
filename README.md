# MalariaCare Assistant

An intelligent Malaria Q&A web application powered by Google Gemini, with a local WHO/CDC-style knowledge base (RAG), multi-turn conversation memory, safety guardrails, and English/Swahili language support.

## Features

- **Gemini-powered answers** via the official `@google/genai` SDK (supports both legacy `AIza...` and newer `AQ.`-prefixed API keys)
- **RAG knowledge base** (`knowledge/malaria_facts.json`) with verified malaria facts injected into the prompt
- **Per-session conversation memory** so follow-up questions work naturally
- **Safety guardrails**
  - Medical disclaimer on every response and in the UI banner
  - Emergency symptom detection (convulsions, difficulty breathing, unconsciousness, severe vomiting, etc.) with immediate advice to seek emergency care
  - Polite refusal and redirect for non-malaria / off-topic questions
- **Language support**: detects and responds in English or Swahili
- **Triage classification**: `Prevention`, `Symptoms`, `Treatment`, `Diagnosis`, `Emergency`, `General`, `Out of Scope`
- **Clean, mobile-friendly single-page chat UI** with message bubbles, category tags, loading indicator, suggested prompts, and a new-chat button

## Project Structure

```
.
├── server.js                      # Express backend + Gemini integration + RAG + guardrails
├── knowledge/
│   └── malaria_facts.json         # Local verified malaria knowledge base
├── static/
│   ├── index.html                 # Single-page chat interface
│   ├── styles.css                 # Responsive styling
│   └── app.js                     # Frontend chat logic
├── package.json                   # Node dependencies and scripts
├── .env                           # Your API key (not committed)
├── .env.example                   # Template without a real key
├── .gitignore                     # Excludes .env and node_modules
└── README.md                      # This file
```

## Setup

1. **Install dependencies:**

   ```bash
   npm install
   ```

2. **Configure your API key** in `.env` (already present in this folder if provided). Both legacy `AIza...` keys and newer `AQ.`-prefixed keys from Google AI Studio are supported. Requires Node.js 22 or newer:

   ```env
   GEMINI_API_KEY=your_gemini_api_key_here
   # Optional: override the model (default: gemini-3.1-flash-lite, with automatic fallback to other working flash models)
   # GEMINI_MODEL=gemini-3.1-flash-lite
   ```

   Never commit `.env`; use `.env.example` as the template.

## Run

```bash
npm start
```

Open **http://localhost:8000** in your browser. For development with auto-reload, run `npm run dev`.

## API Endpoints

| Method | Path | Description |
| --- | --- | --- |
| `GET` | `/api/health` | Returns `{"status": "ok", ...}` |
| `POST` | `/api/chat` | Accepts `{"message": "...", "session_id": "..."}`. By default returns JSON `{"reply", "category", "disclaimer", "session_id"}`. With `"stream": true` (or `Accept: text/event-stream`) it streams Server-Sent Events (SSE). |
| `GET` | `/` | Serves the chat frontend |

### Streaming (`POST /api/chat`)

Send `"stream": true` in the request body (the web UI does this automatically) to receive `text/event-stream` events in real time as Gemini generates tokens:

- `{"type": "meta", "category": "...", "disclaimer": "...", "session_id": "..."}` — sent immediately so category tags and disclaimers show right away
- `{"type": "chunk", "text": "..."}` — incremental text deltas (emergency warnings are emitted first, immediately)
- `{"type": "done", "reply": "...", "category": "...", "disclaimer": "...", "session_id": "..."}` — final complete reply (also saved to session memory)

Requests without `"stream": true` and without `Accept: text/event-stream` continue to return the standard JSON object.

```bash
curl -N -X POST "http://localhost:8000/api/chat" \
  -H "Content-Type: application/json" \
  -H "Accept: text/event-stream" \
  -d '{"message": "What are the symptoms of malaria?", "session_id": "demo-1", "stream": true}'
```

### Example request

```bash
curl -X POST "http://localhost:8000/api/chat" \
  -H "Content-Type: application/json" \
  -d '{"message": "What are the symptoms of malaria?", "session_id": "demo-1"}'
```

### Example response

```json
{
  "reply": "Common symptoms of malaria include fever, chills, headache, ...",
  "category": "Symptoms",
  "disclaimer": "Disclaimer: I am an AI health assistant ...",
  "session_id": "demo-1"
}
```

## Notes

- Conversation history is stored in memory (per `session_id`) and resets when the server restarts.
- The app falls back to knowledge-base information if the Gemini API is temporarily unreachable.
- This tool is for health education only and is **not a substitute for professional medical care**.
