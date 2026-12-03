const API = "http://localhost:8000";
const authScreen = document.getElementById("auth-screen");
const dashboard = document.getElementById("dashboard");
const authForm = document.getElementById("auth-form");
const authError = document.getElementById("auth-error");
const usernameField = document.getElementById("username-field");
const usernameInput = document.getElementById("username-input");
const emailInput = document.getElementById("email-input");
const passwordInput = document.getElementById("password-input");
const authSubmit = document.getElementById("auth-submit");
const loginTab = document.getElementById("login-tab");
const registerTab = document.getElementById("register-tab");
const chatBox = document.getElementById("chat-box");
const questionInput = document.getElementById("question-input");
const askBtn = document.getElementById("ask-btn");
const fileInput = document.getElementById("file-input");
const fileDrop = document.getElementById("file-drop");
const fileLabel = document.getElementById("file-label");
const uploadBtn = document.getElementById("upload-btn");
const uploadStatus = document.getElementById("upload-status");
let authMode = "login";
let conversationHistory = [];
let selectedFile = null;

function token() { return localStorage.getItem("healthcare_rag_token"); }
function authHeaders() { return { "Authorization": `Bearer ${token()}`, "Content-Type": "application/json" }; }

function setAuthMode(mode) {
  authMode = mode;
  loginTab.classList.toggle("active", mode === "login");
  registerTab.classList.toggle("active", mode === "register");
  usernameField.classList.toggle("hidden", mode === "login");
  usernameInput.required = mode === "register";
  passwordInput.autocomplete = mode === "login" ? "current-password" : "new-password";
  authSubmit.textContent = mode === "login" ? "Sign in" : "Create account";
  authError.classList.add("hidden");
}

loginTab.addEventListener("click", () => setAuthMode("login"));
registerTab.addEventListener("click", () => setAuthMode("register"));

authForm.addEventListener("submit", async (event) => {
  event.preventEvent?.();
  event.preventDefault();
  authError.classList.add("hidden");
  authSubmit.disabled = true;
  authSubmit.textContent = "Please wait...";
  const payload = { email: emailInput.value.trim(), password: passwordInput.value };
  if (authMode === "register") payload.username = usernameInput.value.trim();

  try {
    const response = await fetch(`${API}/${authMode === "login" ? "login" : "register"}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.detail || "Authentication failed.");
    localStorage.setItem("healthcare_rag_token", data.access_token);
    showDashboard();
  } catch (error) {
    authError.textContent = error.message;
    authError.classList.remove("hidden");
  } finally {
    authSubmit.disabled = false;
    setAuthMode(authMode);
  }
});

function showDashboard() {
  authScreen.classList.add("hidden");
  dashboard.classList.remove("hidden");
  refreshStatus();
}

function showAuth() {
  localStorage.removeItem("healthcare_rag_token");
  dashboard.classList.add("hidden");
  authScreen.classList.remove("hidden");
}

async function refreshStatus() {
  try {
    const response = await fetch(`${API}/status`, { headers: authHeaders() });
    if (response.status === 401) return showAuth();
    if (!response.ok) throw new Error("Status unavailable");
    const data = await response.json();
    document.getElementById("backend-status").textContent = "Connected";
    document.getElementById("backend-status").className = "online";
    document.getElementById("ollama-status").textContent = data.ollama_status;
    document.getElementById("ollama-status").className = data.ollama_status === "connected" ? "online" : "offline";
    document.getElementById("llm-model").textContent = data.ollama_model;
    document.getElementById("embedding-model").textContent = data.embedding_model.split("/").pop();
    document.getElementById("chunk-count").textContent = data.total_chunks;
    document.getElementById("header-status").textContent = data.ollama_status === "connected" ? "Ready" : "Ollama offline";
    renderDocList(data.documents, data.total_chunks);
  } catch (error) {
    document.getElementById("backend-status").textContent = "Offline";
    document.getElementById("backend-status").className = "offline";
  }
}

function renderDocList(docs, total) {
  const list = document.getElementById("doc-list");
  document.getElementById("doc-count").textContent = docs.length;
  if (!docs.length) {
    list.innerHTML = '<p class="empty-state">No documents uploaded</p>';
    return;
  }
  list.innerHTML = docs.map((name) => {
    const ext = name.includes(".") ? name.split(".").pop().toUpperCase() : "TXT";
    return `<div class="doc-item"><span class="doc-icon">${ext}</span><div><strong>${escapeHtml(name)}</strong><small>${ext} document</small></div></div>`;
  }).join("");
  document.getElementById("chunk-count").textContent = total;
}

function validateSelectedFile(file) {
  if (!file) return false;
  const ext = file.name.split(".").pop().toLowerCase();
  if (!["pdf", "docx", "txt"].includes(ext)) {
    setUploadStatus("error", "Unsupported format. Choose PDF, DOCX, or TXT.");
    return false;
  }
  if (file.size > 20 * 1024 * 1024) {
    setUploadStatus("error", "File exceeds the 20 MB limit.");
    return false;
  }
  selectedFile = file;
  fileLabel.textContent = file.name;
  uploadBtn.disabled = false;
  return true;
}

fileInput.addEventListener("change", () => validateSelectedFile(fileInput.files[0]));
["dragenter", "dragover"].forEach((name) => fileDrop.addEventListener(name, (event) => {
  event.preventDefault();
  fileDrop.classList.add("dragging");
}));
["dragleave", "drop"].forEach((name) => fileDrop.addEventListener(name, (event) => {
  event.preventDefault();
  fileDrop.classList.remove("dragging");
}));
fileDrop.addEventListener("drop", (event) => validateSelectedFile(event.dataTransfer.files[0]));

uploadBtn.addEventListener("click", async () => {
  if (!selectedFile) return;
  uploadBtn.disabled = true;
  setUploadStatus("loading", "Uploading and indexing document...");
  const form = new FormData();
  form.append("file", selectedFile);
  try {
    const response = await fetch(`${API}/ingest`, {
      method: "POST",
      headers: { "Authorization": `Bearer ${token()}` },
      body: form,
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.detail || "Upload failed.");
    setUploadStatus("success", `${data.filename} added · ${data.chunks_stored} chunks indexed`);
    selectedFile = null;
    fileInput.value = "";
    fileLabel.textContent = "Choose or drop a document";
    await refreshStatus();
  } catch (error) {
    setUploadStatus("error", error.message);
  } finally {
    uploadBtn.disabled = selectedFile !== null;
  }
});

function setUploadStatus(type, message) {
  uploadStatus.className = `upload-status ${type}`;
  uploadStatus.textContent = message;
  uploadStatus.classList.remove("hidden");
}

questionInput.addEventListener("input", () => {
  questionInput.style.height = "auto";
  questionInput.style.height = `${Math.min(questionInput.scrollHeight, 140)}px`;
  askBtn.disabled = !questionInput.value.trim();
});

questionInput.addEventListener("keydown", (event) => {
  if (event.key === "Enter" && !event.shiftKey) {
    event.preventDefault();
    if (!askBtn.disabled) askBtn.click();
  }
});
askBtn.addEventListener("click", askQuestion);

async function askQuestion() {
  const question = questionInput.value.trim();
  if (!question) return;
  appendMessage("user", question);
  conversationHistory.push({ role: "user", content: question });
  questionInput.value = "";
  questionInput.style.height = "auto";
  askBtn.disabled = true;
  const thinking = appendThinking();

  try {
    const response = await fetch(`${API}/query`, {
      method: "POST",
      headers: authHeaders(),
      body: JSON.stringify({ question, top_k: 5, history: conversationHistory }),
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.detail || "Query failed.");
    thinking.remove();
    appendAnswer(data.answer, data.sources || []);
    conversationHistory.push({ role: "assistant", content: data.answer });
  } catch (error) {
    thinking.remove();
    appendMessage("assistant", `Error: ${error.message}`);
  } finally {
    askBtn.disabled = false;
  }
}

function appendMessage(role, text) {
  const welcome = chatBox.querySelector(".welcome");
  if (welcome) welcome.remove();
  const row = document.createElement("div");
  row.className = `message ${role}-message`;
  const bubble = document.createElement("div");
  bubble.className = "bubble";
  bubble.textContent = text;
  row.appendChild(bubble);
  chatBox.appendChild(row);
  chatBox.scrollTop = chatBox.scrollHeight;
  return row;
}

function appendThinking() {
  const welcome = chatBox.querySelector(".welcome");
  if (welcome) welcome.remove();
  const row = document.createElement("div");
  row.className = "message assistant-message thinking-message";
  row.innerHTML = '<div class="bubble"><span class="thinking-dot"></span><span class="thinking-dot"></span><span class="thinking-dot"></span></div>';
  chatBox.appendChild(row);
  chatBox.scrollTop = chatBox.scrollHeight;
  return row;
}

function appendAnswer(answer, sources) {
  const row = document.createElement("div");
  row.className = "message assistant-message";
  const bubble = document.createElement("div");
  bubble.className = "bubble answer-bubble";
  bubble.innerHTML = `<div class="answer-text">${escapeHtml(answer).replace(/\n/g, "<br>")}</div>`;
  if (sources.length) {
    const details = document.createElement("div");
    details.className = "citations";
    details.innerHTML = `<strong>${sources.length} source${sources.length === 1 ? "" : "s"} retrieved</strong>`;
    sources.forEach((source, index) => {
      const item = document.createElement("details");
      item.innerHTML = `<summary>${escapeHtml(source.source)} · chunk ${source.chunk_index} · ${(source.similarity_score * 100).toFixed(1)}% match</summary><p>${escapeHtml(source.text)}</p>`;
      details.appendChild(item);
    });
    bubble.appendChild(details);
  }
  row.appendChild(bubble);
  chatBox.appendChild(row);
  chatBox.scrollTop = chatBox.scrollHeight;
}

function escapeHtml(text) {
  const div = document.createElement("div");
  div.textContent = text == null ? "" : String(text);
  return div.innerHTML;
}

document.getElementById("new-chat-btn").addEventListener("click", () => {
  conversationHistory = [];
  chatBox.innerHTML = '<div class="welcome"><div class="brand-mark">H</div><h2>New conversation</h2><p>Ask a question grounded in your uploaded documents.</p></div>';
});
document.getElementById("logout-btn").addEventListener("click", showAuth);
document.getElementById("menu-btn").addEventListener("click", () => document.querySelector(".sidebar").classList.toggle("open"));
document.getElementById("reset-btn").addEventListener("click", async () => {
  if (!confirm("Clear all documents uploaded by this account?")) return;
  await fetch(`${API}/reset`, { method: "DELETE", headers: authHeaders() });
  refreshStatus();
});
document.querySelectorAll(".suggestions button").forEach((button) => {
  button.addEventListener("click", () => {
    questionInput.value = button.textContent;
    askBtn.disabled = false;
    askBtn.click();
  });
});

if (token()) showDashboard();
