import os
import tempfile
from typing import Dict

import chromadb
from fastapi import Depends, FastAPI, File, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware

from config import CHROMA_COLLECTION, CHROMA_PERSIST_DIR, EMBEDDING_MODEL, OLLAMA_MODEL, TOP_K
from database import create_user, get_db, get_user_by_email, init_db
from models.schemas import (
    AuthResponse,
    IngestResponse,
    LoginRequest,
    ProfileResponse,
    QueryRequest,
    QueryResponse,
    RegisterRequest,
    SourceChunk,
    StatusResponse,
)
from rag.generator import check_ollama_health, generate_answer
from rag.ingestion import (
    get_collection_stats,
    get_document_id,
    ingest_document,
)
from rag.retriever import retrieve
from security import create_access_token, get_current_user, hash_password, verify_password

app = FastAPI(title="Healthcare RAG Assistant", version="2.0.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=os.getenv("CORS_ORIGINS", "http://localhost:5500,http://127.0.0.1:5500").split(","),
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

ALLOWED_EXTENSIONS = {".pdf", ".txt", ".docx"}
MAX_UPLOAD_BYTES = int(os.getenv("MAX_UPLOAD_MB", "20")) * 1024 * 1024
init_db()


@app.on_event("startup")
def startup():
    init_db()


@app.get("/")
def health():
    ollama_up = check_ollama_health()
    return {
        "status": "ok",
        "ollama": "connected" if ollama_up else "disconnected",
        "model": OLLAMA_MODEL,
    }


@app.post("/register", response_model=AuthResponse)
def register(req: RegisterRequest):
    user_id = create_user(req.username, req.email, hash_password(req.password))
    if user_id is None:
        raise HTTPException(status_code=409, detail="A user with that username or email already exists.")
    token = create_access_token(user_id, str(req.email))
    return AuthResponse(
        access_token=token,
        user={"id": user_id, "username": req.username, "email": str(req.email)},
    )


@app.post("/login", response_model=AuthResponse)
def login(req: LoginRequest):
    user = get_user_by_email(str(req.email))
    if user is None or not verify_password(req.password, user["password_hash"]):
        raise HTTPException(status_code=401, detail="Invalid email or password.")
    token = create_access_token(user["id"], user["email"])
    return AuthResponse(
        access_token=token,
        user={"id": user["id"], "username": user["username"], "email": user["email"]},
    )


@app.get("/profile", response_model=ProfileResponse)
def profile(user: Dict = Depends(get_current_user)):
    return ProfileResponse(**user)


@app.get("/status", response_model=StatusResponse)
def status(user: Dict = Depends(get_current_user)):
    total, docs = get_collection_stats(user["id"])
    ollama_up = check_ollama_health()
    return StatusResponse(
        total_chunks=total,
        documents=docs,
        ollama_model=OLLAMA_MODEL,
        embedding_model=EMBEDDING_MODEL,
        ollama_status="connected" if ollama_up else "disconnected",
        ingestion_status="ready",
    )


@app.post("/ingest", response_model=IngestResponse)
async def ingest(file: UploadFile = File(...), user: Dict = Depends(get_current_user)):
    if not file.filename:
        raise HTTPException(status_code=400, detail="A filename is required.")
    ext = os.path.splitext(file.filename)[1].lower()
    if ext not in ALLOWED_EXTENSIONS:
        raise HTTPException(status_code=400, detail=f"Unsupported file type '{ext}'.")

    contents = await file.read()
    if len(contents) > MAX_UPLOAD_BYTES:
        raise HTTPException(status_code=413, detail="File exceeds the maximum upload size.")
    if not contents:
        raise HTTPException(status_code=400, detail="The uploaded file is empty.")

    with tempfile.NamedTemporaryFile(delete=False, suffix=ext) as tmp:
        tmp.write(contents)
        tmp_path = tmp.name

    try:
        chunks = ingest_document(tmp_path, file.filename, user["id"])
        document_id = get_document_id(tmp_path, file.filename, user["id"])
    except ValueError as exc:
        raise HTTPException(status_code=409 if "already been uploaded" in str(exc) else 422, detail=str(exc))
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Document processing failed: {str(exc)}")
    finally:
        os.unlink(tmp_path)

    return IngestResponse(
        filename=file.filename,
        chunks_stored=chunks,
        document_id=document_id,
        message=f"Successfully ingested '{file.filename}' into {chunks} chunks.",
    )


@app.post("/query", response_model=QueryResponse)
def query(req: QueryRequest, user: Dict = Depends(get_current_user)):
    if not req.question.strip():
        raise HTTPException(status_code=400, detail="Question cannot be empty.")

    retrieval_query = req.question
    if req.history:
        recent_user = [turn.content for turn in req.history[-6:] if turn.role == "user"]
        if recent_user:
            retrieval_query = "Follow-up question: " + req.question + "\nRecent context: " + " ".join(recent_user[-3:])

    top_k = req.top_k or TOP_K
    retrieved = retrieve(retrieval_query, top_k=top_k, user_id=user["id"])
    relevant = [chunk for chunk in retrieved if chunk["similarity_score"] >= 0.35]
    answer = generate_answer(req.question, relevant)

    sources = [
        SourceChunk(
            text=chunk["text"],
            source=chunk["source"],
            chunk_index=chunk["chunk_index"],
            similarity_score=chunk["similarity_score"],
        )
        for chunk in relevant
    ]
    return QueryResponse(answer=answer, sources=sources)


@app.delete("/reset")
def reset_collection(user: Dict = Depends(get_current_user)):
    client = chromadb.PersistentClient(path=CHROMA_PERSIST_DIR)
    collection = client.get_or_create_collection(CHROMA_COLLECTION)
    owned = collection.get(where={"user_id": user["id"]}, include=["metadatas"])
    if owned["ids"]:
        collection.delete(ids=owned["ids"])
    return {"message": "Your uploaded documents were cleared successfully."}
