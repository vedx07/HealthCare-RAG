# Healthcare RAG Assistant

A locally deployed healthcare document retrieval application built with FastAPI, ChromaDB, Sentence Transformers, Ollama, and a responsive vanilla JavaScript interface.

## Quick Start on Windows

The following commands start the application using the project virtual environment and the local `phi3` Ollama model.

### 1. Open PowerShell and navigate to the project

```powershell
cd "C:\Users\vedan\OneDrive\Desktop\HealthCare RAG"
```

### 2. Activate the virtual environment

```powershell
.\.venv\Scripts\Activate.ps1
```

If PowerShell blocks script execution, run:

```powershell
Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass
.\.venv\Scripts\Activate.ps1
```

### 3. Start Ollama

Ollama usually starts automatically after installation. To start it manually:

```powershell
& "$env:LOCALAPPDATA\Programs\Ollama\ollama.exe" serve
```

Keep this terminal running.

### 4. Download a local model

For a lightweight CPU-friendly model:

```powershell
& "$env:LOCALAPPDATA\Programs\Ollama\ollama.exe" pull phi3
```

Other options:

```powershell
& "$env:LOCALAPPDATA\Programs\Ollama\ollama.exe" pull mistral
& "$env:LOCALAPPDATA\Programs\Ollama\ollama.exe" pull llama3
```

Verify the installed models:

```powershell
& "$env:LOCALAPPDATA\Programs\Ollama\ollama.exe" list
```

### 5. Start the backend

Open a second PowerShell terminal:

```powershell
cd "C:\Users\vedan\OneDrive\Desktop\HealthCare RAG"
.\.venv\Scripts\Activate.ps1
cd backend
$env:OLLAMA_MODEL="phi3"
python -m uvicorn main:app --host 127.0.0.1 --port 8000 --reload
```

The backend will be available at:

```text
http://127.0.0.1:8000
```

API documentation:

```text
http://127.0.0.1:8000/docs
```

### 6. Start the frontend

Open a third PowerShell terminal:

```powershell
cd "C:\Users\vedan\OneDrive\Desktop\HealthCare RAG\frontend"
python -m http.server 5500 --bind 127.0.0.1
```

Open the application in a browser:

```text
http://127.0.0.1:5500
```

### 7. Use the application

1. Open `http://127.0.0.1:5500`.
2. Create an account or sign in.
3. Upload a PDF, DOCX, or TXT document.
4. Ask a question about the uploaded documents.
5. Review the answer and expand the source citations.

## Features

- JWT registration and login with bcrypt password hashing
- User-isolated PDF, DOCX, and TXT document storage
- Local embeddings with `sentence-transformers/all-MiniLM-L6-v2`
- Persistent ChromaDB vector search
- Ollama local LLM generation
- Source passages, chunk indices, and similarity scores
- Conversation follow-up context
- Drag-and-drop upload and responsive dashboard

## Prerequisites

- Python 3.10+
- Ollama: https://ollama.com/download
- 8 GB RAM minimum (CPU-only supported)

## Windows setup

```powershell
cd "c:\Users\vedan\OneDrive\Desktop\HealthCare RAG"
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install --upgrade pip
pip install -r requirements.txt

ollama pull mistral
ollama serve
```

For a smaller CPU-friendly option:

```powershell
ollama pull phi3
```

Set `OLLAMA_MODEL=phi3` before starting the backend.

## Linux setup

```bash
cd /path/to/HealthCare-RAG
python3 -m venv .venv
source .venv/bin/activate
python -m pip install --upgrade pip
pip install -r requirements.txt
ollama pull mistral
ollama serve
```

## Environment variables

```text
OLLAMA_BASE_URL=http://localhost:11434
OLLAMA_MODEL=mistral
JWT_SECRET=replace-with-a-long-random-local-secret
JWT_EXPIRE_MINUTES=1440
MAX_UPLOAD_MB=20
CORS_ORIGINS=http://localhost:5500,http://127.0.0.1:5500
```

PowerShell:

```powershell
$env:JWT_SECRET="replace-with-a-random-secret"
$env:OLLAMA_MODEL="mistral"
```

Linux:

```bash
export JWT_SECRET="replace-with-a-random-secret"
export OLLAMA_MODEL="mistral"
```

## Start the application

Terminal 1:

```powershell
ollama serve
```

Terminal 2:

```powershell
cd "c:\Users\vedan\OneDrive\Desktop\HealthCare RAG"
.\.venv\Scripts\Activate.ps1
cd backend
python -m uvicorn main:app --reload --port 8000
```

Terminal 3:

```powershell
cd "c:\Users\vedan\OneDrive\Desktop\HealthCare RAG\frontend"
python -m http.server 5500
```

Open http://127.0.0.1:5500.

## API

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/` | Backend and Ollama health |
| POST | `/register` | Create account |
| POST | `/login` | Obtain JWT |
| GET | `/profile` | Authenticated profile |
| GET | `/status` | Authenticated user status |
| POST | `/ingest` | Upload and ingest document |
| POST | `/query` | Retrieve context and generate answer |
| DELETE | `/reset` | Delete the authenticated user's documents |

Send `Authorization: Bearer <token>` to protected endpoints.

Example login:

```powershell
curl -Method POST http://localhost:8000/login `
  -ContentType "application/json" `
  -Body '{"email":"demo@example.com","password":"password123"}'
```

## Testing

1. Register or log in.
2. Upload the three files in `sample_docs/`.
3. Test:
   - "What is the first-line treatment for Type 2 diabetes?"
   - "What is the maximum daily dose of paracetamol for an adult?"
   - "What are the contraindications to metformin?"
4. Ask an unrelated or unavailable question and verify the insufficient-information response.
5. Upload duplicate or corrupted documents and verify graceful errors.
6. Restart the backend and confirm ChromaDB persistence.

The app does not hardcode answers. Retrieval and Ollama generation are required for generated responses.

## Folder structure

```text
backend/
  auth handled by security.py and database.py
  rag/ ingestion, retrieval, and generation
frontend/
  index.html, style.css, app.js
sample_docs/
chroma_db/
```

## Known limitations

- Ollama generation speed depends on CPU and selected model.
- Scanned PDFs require OCR; the provided parser does not currently perform OCR.
- This demonstration does not replace professional medical judgment.
