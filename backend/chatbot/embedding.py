from pathlib import Path
import threading
from langchain_text_splitters import RecursiveCharacterTextSplitter
from .dataloader import load_pdf

ROOT_DIR = Path(__file__).resolve().parent.parent.parent
DEFAULT_KNOWLEDGE_BASE_DIR = ROOT_DIR / "data" / "knowledges_base"


class EmbeddingManager:
    def __init__(
        self,
        model_name: str = "all-MiniLM-L6-v2",
        chunk_size: int = 1000,
        chunk_overlap: int = 200,
        data_path: str | Path | None = None,
    ):
        self.model_name = model_name
        self.model = None
        self._model_lock = threading.Lock()
        self.chunk_size = chunk_size
        self.chunk_overlap = chunk_overlap
        self.data_path = Path(data_path) if data_path is not None else DEFAULT_KNOWLEDGE_BASE_DIR

    def ensure_model(self):
        """Lazily load and cache the SentenceTransformer model once in a thread-safe manner."""
        if self.model is None:
            with self._model_lock:
                if self.model is None:
                    from sentence_transformers import SentenceTransformer

                    try:
                        self.model = SentenceTransformer(self.model_name, local_files_only=True)
                    except Exception:
                        self.model = SentenceTransformer(self.model_name)
        return self.model

    def create_chunks(self):
        documents = load_pdf(str(self.data_path))
        splitter = RecursiveCharacterTextSplitter(
            chunk_size=self.chunk_size,
            chunk_overlap=self.chunk_overlap,
        )
        chunks = splitter.split_documents(documents)
        return chunks

    def create_embeddings(self, texts):
        model = self.ensure_model()
        embeddings = model.encode(texts, show_progress_bar=len(texts) > 1)
        return embeddings
