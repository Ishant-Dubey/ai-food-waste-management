from .embedding import EmbeddingManager
from .vectorstore import VectorStore


class RagRetriever:
    def __init__(self, vector_store: VectorStore, embedding_manager: EmbeddingManager):
        self.vector_store = vector_store
        self.embedding_manager = embedding_manager

    def retrieve(self, query: str, top_k: int = 5):
        query_embedding = self.embedding_manager.create_embeddings([query])[0]

        results = self.vector_store.collection.query(
            query_embeddings=query_embedding.tolist(),
            n_results=top_k,
        )
        retrieved_docs = []
        if results["documents"] and results["documents"][0]:
            ids = results["ids"][0]
            metadatas = results["metadatas"][0]
            distances = results["distances"][0]
            documents = results["documents"][0]
            for id_, metadata, distance, document in zip(ids, metadatas, distances, documents):
                retrieved_docs.append({
                    "id": id_,
                    "metadata": metadata,
                    "distance": distance,
                    "document": document,
                })

        return retrieved_docs
