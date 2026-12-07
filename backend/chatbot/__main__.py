from .embedding import EmbeddingManager
from .llm import ask_llm
from .retriever import RagRetriever
from .vectorstore import VectorStore


def main():
    vs = VectorStore()
    if vs.collection.count() == 0:
        vs.add_documents()
    retriever = RagRetriever(vs, EmbeddingManager())
    print(ask_llm(input("Ask any questions: "), 5, retriever))


if __name__ == "__main__":
    main()
