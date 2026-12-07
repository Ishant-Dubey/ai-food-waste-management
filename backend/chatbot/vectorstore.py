import os
from pathlib import Path
import uuid
import chromadb
from .embedding import EmbeddingManager

ROOT_DIR = Path(__file__).resolve().parent.parent.parent
DEFAULT_VECTOR_STORE_DIR = ROOT_DIR / "data" / "vector_store"


class VectorStore:
    def __init__(
        self,
        persist_dir: str | Path | None = None,
        collection_name: str = "pdf_documents",
    ):
        self.collection = None
        self.persist_directory = str(persist_dir) if persist_dir is not None else str(DEFAULT_VECTOR_STORE_DIR)
        self.collection_name = collection_name
        self.client = None
        self._initialize_store()

    def _initialize_store(self):
        os.makedirs(self.persist_directory, exist_ok=True)
        self.client = chromadb.PersistentClient(path=self.persist_directory)
        self.collection = self.client.get_or_create_collection(
            name=self.collection_name,
            metadata={"description": "PDF embedding for RAG", "hnsw:space": "cosine"},
        )

    def add_documents(self, embedding_manager: EmbeddingManager | None = None):
        ids = []
        metadatas = []
        documents_text = []
        embeddings = []
        em = embedding_manager or EmbeddingManager()
        chunks = em.create_chunks()
        if not chunks:
            return
        embedding = em.create_embeddings([chunk.page_content for chunk in chunks])
        for i, (doc, embedding_vector) in enumerate(zip(chunks, embedding)):
            doc_id = f"docs_{uuid.uuid4().hex[:8]}_{i}"
            ids.append(doc_id)
            metadata = dict(doc.metadata)
            metadata["content_length"] = len(doc.page_content)
            metadata["doc_id"] = i
            metadatas.append(metadata)
            documents_text.append(doc.page_content)
            embeddings.append(embedding_vector.tolist())

        self.collection.add(ids=ids, metadatas=metadatas, embeddings=embeddings, documents=documents_text)
