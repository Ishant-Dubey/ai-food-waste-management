from pathlib import Path
from dotenv import load_dotenv
from langchain_groq import ChatGroq
from .retriever import RagRetriever

ROOT_DIR = Path(__file__).resolve().parent.parent.parent
load_dotenv(dotenv_path=ROOT_DIR / ".env")
load_dotenv()

CHAT_MODEL_NAME = "qwen/qwen3.8-27b"
CHAT_TEMPERATURE = 0.7


def ask_llm_with_sources(query: str, top_k: int, retriever: RagRetriever) -> tuple[str, list[dict]]:
    """Retrieve top-k chunks and generate an answer using the exact Groq RAG prompt."""
    llm = ChatGroq(model=CHAT_MODEL_NAME, temperature=CHAT_TEMPERATURE)
    results = retriever.retrieve(query, top_k=top_k)
    context = "\n\n".join(doc["document"] for doc in results) if results else ""
    prompt = f"""
    Answer the question based on the query and the context.

    Context: {context}

    Query: {query}
    """
    response = llm.invoke(prompt)
    return response.content, results


def ask_llm(query: str, top_k: int, retriever: RagRetriever) -> str:
    """Answer the query using retrieved RAG context."""
    answer, _ = ask_llm_with_sources(query, top_k, retriever)
    return answer
