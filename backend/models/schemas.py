from pydantic import BaseModel, EmailStr, Field
from typing import Optional, List


class RegisterRequest(BaseModel):
    username: str = Field(min_length=2, max_length=50)
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)


class LoginRequest(BaseModel):
    email: EmailStr
    password: str


class AuthResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: dict


class ProfileResponse(BaseModel):
    id: int
    username: str
    email: str
    created_at: Optional[str] = None


class ConversationTurn(BaseModel):
    role: str
    content: str


class QueryRequest(BaseModel):
    question: str
    top_k: Optional[int] = Field(default=None, ge=1, le=20)
    history: Optional[List[ConversationTurn]] = None


class SourceChunk(BaseModel):
    text: str
    source: str
    chunk_index: int
    similarity_score: float


class QueryResponse(BaseModel):
    answer: str
    sources: List[SourceChunk]


class IngestResponse(BaseModel):
    filename: str
    chunks_stored: int
    document_id: str
    message: str


class StatusResponse(BaseModel):
    total_chunks: int
    documents: List[str]
    ollama_model: str
    embedding_model: str
    ollama_status: str
    ingestion_status: str
