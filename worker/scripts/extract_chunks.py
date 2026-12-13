"""Extract PDF chunks from data/knowledges_base/ for Vectorize embedding."""

from __future__ import annotations

import json
from pathlib import Path
import sys

ROOT_DIR = Path(__file__).resolve().parent.parent.parent
sys.path.insert(0, str(ROOT_DIR))

from backend.chatbot.embedding import EmbeddingManager  # noqa: E402

OUT_PATH = Path(__file__).resolve().parent / "chunks.json"


def main() -> None:
    em = EmbeddingManager()
    chunks = em.create_chunks()
    records = []
    for idx, chunk in enumerate(chunks):
        meta = dict(chunk.metadata or {})
        raw_source = meta.get("source") or meta.get("file_path") or ""
        filename = Path(raw_source).name if raw_source else "Knowledge Base PDF"
        page = meta.get("page")
        total_pages = meta.get("total_pages")
        records.append({
            "id": f"doc_{idx}",
            "text": chunk.page_content,
            "metadata": {
                "filename": filename,
                "page": int(page) + 1 if isinstance(page, (int, float)) else None,
                "total_pages": int(total_pages) if isinstance(total_pages, (int, float)) else None,
                "text": chunk.page_content,
            },
        })

    OUT_PATH.write_text(json.dumps(records, ensure_ascii=False), encoding="utf-8")
    print(f"Extracted {len(records)} chunks -> {OUT_PATH}")


if __name__ == "__main__":
    main()
