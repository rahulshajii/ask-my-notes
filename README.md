# Ask My Notes

A full-stack Retrieval-Augmented Generation (RAG) web application for asking questions about your PDF notes. PDFs are split into overlapping text chunks and indexed locally with ChromaDB, and questions are answered using Groq (`openai/gpt-oss-120b`) grounded strictly in the retrieved passages with source and page citations.

## Features

- **Grounded Q&A with Citations**: Retrieves the top 4 matching note chunks from ChromaDB and returns answers strictly from your notes (or `"Not found in your notes."` if unavailable), along with `source` and `page` citations.
- **In-App & Batch PDF Ingestion**: Upload PDFs directly from the web UI (`POST /upload`) or batch-index PDFs from `backend/docs/` via `ingest.py`.
- **Chat Interface**: React + Vite UI featuring multi-conversation history saved in `localStorage`, chat search, starter prompt suggestions, copy-to-clipboard for answers, and a responsive collapsible sidebar.
- **CLI Search Check**: Includes `backend/test_search.py` to quickly verify ChromaDB retrieval from the terminal.

## Tech Stack

- **Backend**: FastAPI, Uvicorn, ChromaDB, PyPDF, Groq Python SDK, `python-dotenv`, `python-multipart`
- **Frontend**: React 19, Vite 8, Oxlint

## Project Structure

```text
ask-my-notes/
├── backend/
│   ├── docs/               # PDFs to ingest (also stores uploaded PDFs)
│   ├── notes_db/           # Persistent ChromaDB vector store
│   ├── ingest.py           # PDF text extraction, chunking, and ChromaDB upsert
│   ├── main.py             # FastAPI server (/, /ask, /upload)
│   ├── test_search.py      # Interactive CLI retrieval test
│   └── requirements.txt    # Python dependencies
└── frontend/
    ├── src/
    │   ├── App.jsx         # Chat UI, PDF upload, and localStorage state
    │   ├── App.css
    │   └── index.css
    ├── index.html
    ├── package.json
    └── vite.config.js
```

## Prerequisites

- Python 3
- Node.js and npm
- A [Groq API key](https://console.groq.com/)

## Getting Started

### 1. Backend Setup

```bash
cd backend
python3 -m venv venv
source venv/bin/activate   # On Windows: venv\Scripts\activate
pip install -r requirements.txt
```

Create a `.env` file inside `backend/` with your Groq API key:

```env
GROQ_API_KEY=your_groq_api_key_here
```

*(Optional)* Place any initial PDF files in `backend/docs/` and index them into ChromaDB:

```bash
python ingest.py
```

Start the FastAPI server on port `8000` (expected by the frontend at `http://localhost:8000`):

```bash
uvicorn main:app --reload
```

### 2. Frontend Setup

In a separate terminal:

```bash
cd frontend
npm install
npm run dev
```

Open the local URL printed by Vite (by default `http://localhost:5173`).

## Available Scripts & Utilities

### Frontend (`frontend/package.json`)

- `npm run dev` — Start the Vite development server
- `npm run build` — Build the production bundle
- `npm run lint` — Run `oxlint`
- `npm run preview` — Preview the production build locally

### Backend CLI (`backend/`)

- `python ingest.py` — Index all `.pdf` files in `backend/docs/` into `backend/notes_db/` (800-character chunks with 100-character overlap)
- `python test_search.py` — Prompt for a query and print the top 3 matching chunks with file name and page number

## API Endpoints

| Method | Endpoint | Description |
| ------ | -------- | ----------- |
| `GET` | `/` | Health check returning `{"status": "running", "pieces": <count>}` |
| `POST` | `/ask` | Accepts `{"question": "<text>"}` and returns `{"answer": "<text>", "sources": [{"source": "<file>", "page": <int>}, ...]}` |
| `POST` | `/upload` | Accepts `multipart/form-data` (`file`), saves the PDF to `backend/docs/`, indexes its pages, and returns a confirmation message |

