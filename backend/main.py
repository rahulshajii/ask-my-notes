# main.py - our backend: the "waiter" between the screen and the AI
import os
from dotenv import load_dotenv
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from groq import Groq
from ingest import collection

load_dotenv()                                  # read the .env file
ai = Groq(api_key=os.getenv("GROQ_API_KEY"))   # the AI brain
app = FastAPI()

# Allow our React page to talk to this backend
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

class Question(BaseModel):
    question: str

@app.get("/")
def home():
    return {"status": "running", "pieces": collection.count()}

@app.post("/ask")
def ask(q: Question):
    # 1. FIND the 4 pieces of your notes that match best
    results = collection.query(query_texts=[q.question], n_results=4)
    pieces = results["documents"][0]
    sources = results["metadatas"][0]

    # 2. ADD the pieces and the question into one message
    notes = "\n\n".join(pieces)
    prompt = f"""Answer the question using ONLY these notes.
If the answer is not in the notes, say "Not found in your notes."

Notes:
{notes}

Question: {q.question}"""
  # 3. ANSWER: send it all to the AI on Groq
    reply = ai.chat.completions.create(
        model="openai/gpt-oss-120b",
        messages=[{"role": "user", "content": prompt}],
        temperature=0.2,
    )
    answer = reply.choices[0].message.content
    return {"answer": answer, "sources": sources}
# ---------- BONUS: upload a PDF from the web page ----------
from fastapi import UploadFile
from ingest import add_pdf

@app.post("/upload")
def upload(file: UploadFile):
    name = os.path.basename(file.filename)
    path = os.path.join("docs", name)
    with open(path, "wb") as f:
        f.write(file.file.read())
    count = add_pdf(path)
    return {"message": f"Added {name} ({count} pieces). Ask me!"}


# ---------- DAY 3: the agent door ----------
from agent_langchain import ask_agent

@app.post("/agent")
def agent(q: Question):
    answer, steps = ask_agent(q.question)
    return {"answer": answer, "steps": steps}


# ---------- DAY 3: the live voice door ----------
from voice import router as voice_router

app.include_router(voice_router)


# ---------- DAY 3: CrewAI study plan ----------
import asyncio
from fastapi import HTTPException

class StudyPlanRequest(BaseModel):
    topic: str

@app.post("/study-plan")
async def study_plan(req: StudyPlanRequest):
    topic = req.topic.strip()
    if not topic:
        raise HTTPException(status_code=400, detail="Topic is required.")

    root_dir = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    crew_dir = os.path.join(root_dir, "crew")
    crew_python = os.path.join(crew_dir, "venv", "bin", "python")
    if not os.path.exists(crew_python):
        crew_python = os.path.join(crew_dir, "venv", "Scripts", "python.exe")
    crew_script = os.path.join(crew_dir, "study_crew.py")

    if not os.path.exists(crew_python) or not os.path.exists(crew_script):
        raise HTTPException(status_code=503, detail="CrewAI environment is not set up in crew/.")

    proc = await asyncio.create_subprocess_exec(
        crew_python,
        crew_script,
        topic,
        cwd=crew_dir,
        stdout=asyncio.subprocess.PIPE,
        stderr=asyncio.subprocess.PIPE,
    )
    stdout, stderr = await proc.communicate()
    if proc.returncode != 0:
        err_msg = stderr.decode(errors="ignore").strip() or stdout.decode(errors="ignore").strip()
        raise HTTPException(status_code=500, detail=f"CrewAI failed: {err_msg[-300:]}")

    plan_path = os.path.join(crew_dir, "study_plan.md")
    if os.path.exists(plan_path):
        with open(plan_path, "r", encoding="utf-8") as f:
            return {"plan": f.read()}
    return {"plan": stdout.decode(errors="ignore")}


