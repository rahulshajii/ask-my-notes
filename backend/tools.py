# tools.py - the agent's "hands": small Python functions it can use
import datetime
import os
from ingest import collection

TASKS_FILE = os.path.join(os.path.dirname(__file__), "tasks.txt")

SYSTEM_PROMPT = """You are Study Buddy, a friendly study agent.
Use your tools when they help:
- search_notes for anything about the student's notes
- calculate for any maths
- today for today's date
- add_task to save a to-do for the student
- list_tasks to view saved to-do tasks
Answer in simple words. Say which file and page you used."""


def search_notes(query: str) -> str:
    """Search the student's PDF notes and return the best matches."""
    results = collection.query(query_texts=[query], n_results=3)
    found = []
    for text, info in zip(results["documents"][0], results["metadatas"][0]):
        found.append(f"[{info['source']} p.{info['page']}] {text}")
    return "\n\n".join(found) or "Nothing found in the notes."


def calculate(expression: str) -> str:
    """Do maths, for example: (72 + 85 + 90) / 3"""
    if "**" in expression or not all(c in "0123456789+-*/(). " for c in expression):
        return "I can only use numbers, + - * / and brackets."
    try:
        return str(round(eval(expression, {"__builtins__": {}}, {}), 4))
    except Exception:
        return "That maths has a mistake in it."


def today() -> str:
    """Get today's date and the day of the week."""
    return datetime.date.today().strftime("%A, %d %B %Y")


def add_task(task: str, due: str) -> str:
    """Save a study task with its due date to the to-do list."""
    with open(TASKS_FILE, "a", encoding="utf-8") as f:
        f.write(f"- {task} (due: {due})\n")
    return f"Saved: {task} (due: {due})"


def list_tasks() -> str:
    """Read all saved study tasks from the to-do list."""
    if not os.path.exists(TASKS_FILE):
        return "No tasks saved yet."
    with open(TASKS_FILE, "r", encoding="utf-8") as f:
        content = f.read().strip()
    return content or "No tasks saved yet."

