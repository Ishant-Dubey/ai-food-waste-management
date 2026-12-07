from pathlib import Path
from langchain_community.document_loaders import PyMuPDFLoader


def load_pdf(data_path: str | Path):
    """Load all PDF documents recursively from the given directory."""
    path = Path(data_path).resolve()
    all_documents = []
    pdf_files = sorted(path.glob("**/*.pdf"))

    for pdf_file in pdf_files:
        print(f"Loading {pdf_file.name}")
        try:
            loader = PyMuPDFLoader(str(pdf_file))
            loaded = loader.load()
            all_documents.extend(loaded)
        except Exception as e:
            print(f"failed to load: {e}")

    return all_documents
