# Ask My Notes

A full-stack Retrieval-Augmented Generation (RAG), AI Agent, Multi-Agent CrewAI, and Real-Time Live Voice web application for studying your PDF notes. PDFs are split into overlapping text chunks and indexed locally with ChromaDB, and you can chat with your notes, toggle **Agent mode** with Python tools, generate 3-day **Study Plans** with a CrewAI team, or talk out loud using **Gemini Live**.

## Features

- **Grounded Q&A with Citations (`POST /ask`)**: Retrieves the top 4 matching note chunks from ChromaDB and returns answers strictly from your notes (or `"Not found in your notes."` if unavailable), along with `source` and `page` citations.
- **Agent Mode with Tools (`POST /agent`)**: Powered by LangChain + Groq (`openai/gpt-oss-120b`), Study Buddy can reason and call tools (`search_notes`, `calculate`, `today`, `add_task`, `list_tasks`) and displays the exact tools used under each reply.
- **Multi-Agent Study Plan (`POST /study-plan` & `crew/study_crew.py`)**: A sequential CrewAI team (**Notes Researcher** + **Study Coach**) queries `/ask` and generates a 3-day study plan and 5-question quiz saved to `crew/study_plan.md`.
- **Real-Time Live Voice (`WS /voice` & `Voice.jsx`)**: Bidirectional WebSocket audio streaming (16 kHz mic input via `AudioWorklet`, 24 kHz audio output, barge-in interruption, and live captions) powered by Gemini Live (`live_config.py`) with `search_notes` tool calling.
- **In-App & Batch PDF Ingestion**: Upload PDFs directly from the web UI (`POST /upload`) or batch-index PDFs from `backend/docs/` via `ingest.py`.
- **Claude-Inspired Chat UI**: Warm parchment palette (`#faf9f5`), terracotta accents (`#c96442`), Georgia serif AI responses, multi-conversation history in `localStorage`, chat search, starter suggestions, copy button, and responsive sidebar.

## Tech Stack

- **Backend**: FastAPI, Uvicorn, ChromaDB, PyPDF, Groq SDK, LangChain, `langchain-groq`, LangGraph, Google GenAI SDK (`google-genai`), `python-dotenv`, `python-multipart`
- **Multi-Agent Crew**: CrewAI (`crewai[litellm]`) in an isolated `crew/venv`
- **Frontend**: React 19, Vite 8, Web Audio API (`AudioWorklet`), WebSocket, Oxlint

## Project Structure

```text
ask-my-notes/
├── backend/
│   ├── docs/               # PDFs to ingest (also stores uploaded PDFs)
│   ├── notes_db/           # Persistent ChromaDB vector store
│   ├── ingest.py           # PDF text extraction, chunking, and ChromaDB upsert
│   ├── tools.py            # Shared agent tools (search_notes, calculate, today, add_task, list_tasks)
│   ├── agent_scratch.py    # Part 1: Hand-built ReAct tool-calling loop with Groq
│   ├── agent_langchain.py  # Part 2: LangChain agent (used by POST /agent)
│   ├── agent_graph.py      # Part 2: LangGraph StateGraph with InMemorySaver memory
│   ├── live_config.py      # Shared Gemini Live config & search_notes tool handler
│   ├── voice_agent.py      # Terminal live voice client (requires pyaudio + portaudio)
│   ├── voice.py            # FastAPI WebSocket router (/voice) for browser live voice
│   ├── main.py             # FastAPI server (/, /ask, /upload, /agent, /study-plan, /voice)
│   ├── test_search.py      # Interactive CLI retrieval test
│   └── requirements.txt    # Python dependencies
├── crew/
│   ├── study_crew.py       # 2-agent CrewAI workflow writing crew/study_plan.md
│   └── requirements.txt    # CrewAI dependencies (installed in crew/venv)
└── frontend/
    ├── public/
    │   └── mic-processor.js # AudioWorkletProcessor for 16 kHz microphone capture
    ├── src/
    │   ├── App.jsx         # Chat UI, Agent mode toggle, Study plan, PDF upload
    │   ├── Voice.jsx       # Live Voice WebSocket + Web Audio component
    │   ├── App.css
    │   └── index.css
    ├── index.html
    ├── package.json
    └── vite.config.js
```

## Prerequisites

- Python 3
- Node.js and npm
- A [Groq API key](https://console.groq.com/) (`GROQ_API_KEY`)
- A [Google AI Studio API key](https://aistudio.google.com/) (`GEMINI_API_KEY`, required for Live Voice)

## Getting Started

### 1. Backend Setup

```bash
cd backend
python3 -m venv venv
source venv/bin/activate   # On Windows: venv\Scripts\activate
pip install -r requirements.txt
```

Create a `.env` file inside `backend/`:

```env
GROQ_API_KEY=your_groq_api_key_here
GEMINI_API_KEY=your_gemini_api_key_here
```

*(Optional)* Place any initial PDF files in `backend/docs/` and index them into ChromaDB:

```bash
python ingest.py
```

Start the FastAPI server on port `8000` (expected by the frontend at `http://localhost:8000`):

```bash
uvicorn main:app --reload
```

### 2. CrewAI Study Plan Setup *(Optional)*

`crew/` uses a separate virtual environment so its dependencies stay isolated from `backend/`:

```bash
cd crew
python3 -m venv venv
source venv/bin/activate   # On Windows: venv\Scripts\activate
pip install -r requirements.txt
```

With the backend running on port `8000`, you can click **Study plan** in the web UI or run:

```bash
python study_crew.py
```

### 3. Frontend Setup

In a separate terminal:

```bash
cd frontend
npm install
npm run dev
```

Open the local URL printed by Vite (by default `http://localhost:5173`).

## Available Scripts & CLI Utilities

### Frontend (`frontend/package.json`)

- `npm run dev` — Start the Vite development server
- `npm run build` — Build the production bundle
- `npm run lint` — Run `oxlint`
- `npm run preview` — Preview the production build locally

### Backend CLI (`backend/`)

- `python ingest.py` — Index all `.pdf` files in `backend/docs/` into `backend/notes_db/`
- `python test_search.py` — Prompt for a query and print the top 3 matching chunks
- `python agent_scratch.py` — Interactive CLI for the hand-built Groq agent loop
- `python agent_langchain.py` — Interactive CLI for the LangChain agent
- `python agent_graph.py` — Interactive CLI for the LangGraph agent with conversation memory
- `python voice_agent.py` — Interactive terminal voice agent (requires `brew install portaudio && pip install pyaudio` on macOS)

## API Endpoints

| Method | Endpoint | Description |
| ------ | -------- | ----------- |
| `GET` | `/` | Health check returning `{"status": "running", "pieces": <count>}` |
| `POST` | `/ask` | Grounded RAG query returning `{"answer": "<text>", "sources": [...]}` |
| `POST` | `/agent` | LangChain tool-using agent returning `{"answer": "<text>", "steps": [...]}` |
| `POST` | `/upload` | Uploads a PDF (`multipart/form-data`), saves to `backend/docs/`, and indexes chunks |
| `POST` | `/study-plan` | Runs `crew/study_crew.py` for `{"topic": "..."}` and returns `{"plan": "<markdown>"}` |
| `WS` | `/voice` | Bidirectional WebSocket bridge between the browser mic/speakers and Gemini Live |
