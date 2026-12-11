let selectedSubject = "";
let selectedFile = null;
let uploadedNotesText = "";
let activeInputMode = "upload"; // "upload" | "paste"
let questions = [];
let currentQuestion = 0;
let userAnswers = [];
let timerId = null;
let secondsLeft = 0;
let quizStartedAt = 0;
let quizFinished = false;
let lastGenerationLabel = "Smart Local Mode";
let isGenerating = false;

const $ = id => document.getElementById(id);

if (window.pdfjsLib) {
    pdfjsLib.GlobalWorkerOptions.workerSrc =
        "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";
}

// ==========================================
// TOAST NOTIFICATIONS
// ==========================================

function showToast(message, type = "info") {
    const container = $("toast-container");
    if (!container) return;

    const toast = document.createElement("div");
    toast.className = `toast ${type}`;
    toast.textContent = message;
    container.appendChild(toast);

    setTimeout(() => {
        toast.style.opacity = "0";
        toast.style.transform = "translateY(8px)";
        toast.style.transition = "all 0.25s ease";
        setTimeout(() => toast.remove(), 260);
    }, 3600);
}

// ==========================================
// AI API SETTINGS (CLIENT-SIDE BYOK)
// ==========================================

const API_CONFIG_KEY = "quizforgeApiConfig";

const AI_PROVIDERS = {
    gemini: {
        name: "Google Gemini",
        models: [
            { id: "gemini-2.5-flash", label: "Gemini 2.5 Flash (Recommended)" },
            { id: "gemini-2.5-flash-lite", label: "Gemini 2.5 Flash Lite (Fastest)" },
            { id: "gemini-2.0-flash", label: "Gemini 2.0 Flash" }
        ],
        hintHtml: 'Get a free API key from <a href="https://aistudio.google.com/apikey" target="_blank" rel="noopener noreferrer">Google AI Studio</a>.'
    },
    groq: {
        name: "Groq",
        models: [
    { id: "openai/gpt-oss-120b", label: "GPT OSS 120B (Recommended)" },
    { id: "llama-3.1-8b-instant", label: "Llama 3.1 8B Instant (Ultra Fast)" }
    ],
        hintHtml: 'Get a free API key from <a href="https://console.groq.com/keys" target="_blank" rel="noopener noreferrer">Groq Console</a>.'
    },
    openrouter: {
        name: "OpenRouter",
        models: [
            { id: "meta-llama/llama-3.3-70b-instruct:free", label: "Llama 3.3 70B Instruct (Free)" },
            { id: "google/gemini-2.0-flash-exp:free", label: "Gemini 2.0 Flash Exp (Free)" }
        ],
        hintHtml: 'Get a free API key from <a href="https://openrouter.ai/keys" target="_blank" rel="noopener noreferrer">OpenRouter Keys</a>.'
    },
    openai: {
        name: "OpenAI",
        models: [
            { id: "gpt-4o-mini", label: "GPT-4o mini (Recommended)" },
            { id: "gpt-4.1-mini", label: "GPT-4.1 mini" }
        ],
        hintHtml: 'Create an API key in the <a href="https://platform.openai.com/api-keys" target="_blank" rel="noopener noreferrer">OpenAI Platform</a>.'
    }
};

function detectProviderFromKey(apiKey) {
    const trimmed = String(apiKey || "").trim();
    if (trimmed.startsWith("AIza") || trimmed.startsWith("AQ.")) return "gemini";
    if (trimmed.startsWith("gsk_")) return "groq";
    if (trimmed.startsWith("sk-or-")) return "openrouter";
    if (trimmed.startsWith("sk-")) return "openai";
    return null;
}

function normalizeApiConfig(raw) {
    let provider = raw?.provider && AI_PROVIDERS[raw.provider] ? raw.provider : "gemini";
    const apiKey = String(raw?.apiKey || "").trim();
    const detected = detectProviderFromKey(apiKey);
    if (detected && detected !== provider) {
        provider = detected;
    }
    const models = AI_PROVIDERS[provider].models;
    const model = models.some(m => m.id === raw?.model) ? raw.model : models[0].id;
    return { provider, model, apiKey };
}

function getApiConfig() {
    try {
        const raw = JSON.parse(localStorage.getItem(API_CONFIG_KEY) || "null");
        if (raw) {
            return normalizeApiConfig(raw);
        }
    } catch {
        // Ignore malformed config
    }
    return { provider: "gemini", model: "gemini-2.5-flash", apiKey: "" };
}

function saveApiConfig(config) {
    localStorage.setItem(API_CONFIG_KEY, JSON.stringify(config));
    updateApiStatusUI();
}

function updateApiStatusUI() {
    const config = getApiConfig();
    const dot = $("api-status-dot");
    const statusText = $("api-status-text");
    const modeBadge = $("generation-mode-badge");

    if (config.apiKey) {
        const providerName = AI_PROVIDERS[config.provider].name;
        dot.classList.add("connected");
        statusText.textContent = `${providerName} Connected`;
        modeBadge.textContent = `✨ AI Mode (${providerName})`;
        modeBadge.classList.add("ai-active");
    } else {
        dot.classList.remove("connected");
        statusText.textContent = "Connect AI API";
        modeBadge.textContent = "🧠 Smart Local Mode";
        modeBadge.classList.remove("ai-active");
    }
}

function populateProviderModels(provider, selectedModel) {
    const info = AI_PROVIDERS[provider] || AI_PROVIDERS.gemini;
    const modelSelect = $("api-model");
    modelSelect.innerHTML = info.models
        .map(m => `<option value="${escapeHTML(m.id)}">${escapeHTML(m.label)}</option>`)
        .join("");

    if (selectedModel && info.models.some(m => m.id === selectedModel)) {
        modelSelect.value = selectedModel;
    }
    $("api-provider-hint").innerHTML = info.hintHtml;
}

function openApiModal() {
    const config = getApiConfig();
    $("api-provider").value = config.provider;
    populateProviderModels(config.provider, config.model);
    $("api-key-input").value = config.apiKey;
    $("api-key-input").type = "password";
    $("toggle-key-visibility").textContent = "Show";
    $("api-test-status").textContent = "";
    $("api-test-status").className = "api-test-status";
    openModalById("api-modal");
}

$("api-provider").addEventListener("change", event => {
    populateProviderModels(event.target.value);
});

$("api-key-input").addEventListener("input", event => {
    const detected = detectProviderFromKey(event.target.value);
    if (detected && $("api-provider").value !== detected) {
        $("api-provider").value = detected;
        populateProviderModels(detected);
        $("api-test-status").textContent = `Auto-selected ${AI_PROVIDERS[detected].name} for this key format.`;
        $("api-test-status").className = "api-test-status";
    }
});

$("toggle-key-visibility").addEventListener("click", () => {
    const input = $("api-key-input");
    const isPassword = input.type === "password";
    input.type = isPassword ? "text" : "password";
    $("toggle-key-visibility").textContent = isPassword ? "Hide" : "Show";
});

$("open-api-modal").addEventListener("click", openApiModal);
$("hero-api-btn").addEventListener("click", openApiModal);
$("setup-api-link").addEventListener("click", openApiModal);
$("close-api-modal").addEventListener("click", () => closeModalById("api-modal"));

$("remove-api-key").addEventListener("click", () => {
    const provider = $("api-provider").value;
    const model = $("api-model").value;
    saveApiConfig({ provider, model, apiKey: "" });
    $("api-key-input").value = "";
    $("api-test-status").textContent = "API key removed. Using Smart Local Mode.";
    $("api-test-status").className = "api-test-status";
    showToast("Switched to Smart Local Mode.", "info");
});

$("save-api-btn").addEventListener("click", () => {
    const rawConfig = {
        provider: $("api-provider").value,
        model: $("api-model").value,
        apiKey: $("api-key-input").value.trim()
    };

    if (!rawConfig.apiKey) {
        $("api-test-status").textContent = "Please enter an API key, or click 'Remove Key' for Local Mode.";
        $("api-test-status").className = "api-test-status err";
        return;
    }

    const config = normalizeApiConfig(rawConfig);
    $("api-provider").value = config.provider;
    populateProviderModels(config.provider, config.model);

    saveApiConfig(config);
    closeModalById("api-modal");
    showToast(`${AI_PROVIDERS[config.provider].name} connected safely in your browser!`, "success");
});

$("test-api-btn").addEventListener("click", async () => {
    const rawConfig = {
        provider: $("api-provider").value,
        model: $("api-model").value,
        apiKey: $("api-key-input").value.trim()
    };
    const statusEl = $("api-test-status");

    if (!rawConfig.apiKey) {
        statusEl.textContent = "Please paste your API key first.";
        statusEl.className = "api-test-status err";
        return;
    }

    const config = normalizeApiConfig(rawConfig);
    $("api-provider").value = config.provider;
    populateProviderModels(config.provider, config.model);

    statusEl.textContent = "Testing connection...";
    statusEl.className = "api-test-status";
    $("test-api-btn").disabled = true;

    try {
        await callAiProvider(config, 'Reply ONLY with valid JSON: {"ok": true}');
        statusEl.textContent = "✓ Connection successful! Click 'Save & Connect'.";
        statusEl.className = "api-test-status ok";
    } catch (error) {
        statusEl.textContent = "✗ " + error.message;
        statusEl.className = "api-test-status err";
    } finally {
        $("test-api-btn").disabled = false;
    }
});

// ==========================================
// AI API CLIENT CALLS
// ==========================================

function extractJsonPayload(rawText) {
    const trimmed = String(rawText || "").trim();
    const fencedMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
    const candidate = fencedMatch ? fencedMatch[1].trim() : trimmed;
    const firstBrace = candidate.indexOf("{");
    const lastBrace = candidate.lastIndexOf("}");

    if (firstBrace !== -1 && lastBrace > firstBrace) {
        return JSON.parse(candidate.slice(firstBrace, lastBrace + 1));
    }
    return JSON.parse(candidate);
}

function parseProviderResponse(provider, data) {
    if (provider === "gemini") {
        const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
        if (!text) throw new Error("Gemini returned an empty response.");
        return extractJsonPayload(text);
    }
    const text = data?.choices?.[0]?.message?.content;
    if (!text) throw new Error("AI provider returned an empty response.");
    return extractJsonPayload(text);
}

async function postToProxy(proxyUrl, config, promptText) {
    const resp = await fetch(proxyUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
            provider: config.provider,
            model: config.model,
            apiKey: config.apiKey,
            prompt: promptText
        })
    });
    if (resp.status === 404 || resp.status === 405 || resp.status === 501) {
        return { unavailable: true };
    }
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok) {
        throw new Error(data?.error?.message || `Proxy API error (${resp.status})`);
    }
    return { unavailable: false, result: parseProviderResponse(config.provider, data) };
}

async function tryLocalProxy(config, promptText) {
    if (!location.protocol.startsWith("http")) return null;

    const candidates = ["/api/proxy"];
    const isLocalHost = location.hostname === "127.0.0.1" || location.hostname === "localhost";
    if (isLocalHost && location.port !== "8000") {
        candidates.push("http://127.0.0.1:8000/api/proxy");
    }

    for (const proxyUrl of candidates) {
        try {
            const outcome = await postToProxy(proxyUrl, config, promptText);
            if (!outcome.unavailable) {
                return outcome.result;
            }
        } catch (err) {
            if (err instanceof TypeError) continue;
            throw err;
        }
    }
    return null;
}

async function callGeminiEndpoint(endpoint, promptText) {
    const response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
            contents: [{ role: "user", parts: [{ text: promptText }] }],
            generationConfig: {
                temperature: 0.35,
                responseMimeType: "application/json"
            }
        })
    });

    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
        throw new Error(data?.error?.message || `Gemini API error (${response.status})`);
    }
    return parseProviderResponse("gemini", data);
}

async function callAiProvider(config, promptText) {
    // 1. Use local Python proxy if running `python server.py` (avoids all CORS issues, including AQ.* keys)
    const proxied = await tryLocalProxy(config, promptText);
    if (proxied !== null) {
        return proxied;
    }

    // 2. Direct browser-to-API fetch (for Live Server / GitHub Pages)
    if (config.provider === "gemini") {
        const encodedModel = encodeURIComponent(config.model);
        const encodedKey = encodeURIComponent(config.apiKey);
        const aiStudioEndpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodedModel}:generateContent?key=${encodedKey}`;

        try {
            return await callGeminiEndpoint(aiStudioEndpoint, promptText);
        } catch (err) {
            if (config.apiKey.startsWith("AQ.")) {
                throw new Error(
                    "AQ.* keys are Google Cloud Express keys and are blocked by browser CORS on Live Server. Run 'python server.py' in quizforge folder (no install needed!), OR get a standard free AIza... key from aistudio.google.com/apikey or Groq key (gsk_...) from console.groq.com/keys."
                );
            }
            throw err;
        }
    }

    const endpoints = {
        groq: "https://api.groq.com/openai/v1/chat/completions",
        openrouter: "https://openrouter.ai/api/v1/chat/completions",
        openai: "https://api.openai.com/v1/chat/completions"
    };

    const bodyPayload = {
        model: config.model,
        temperature: 0.35,
        messages: [
            {
                role: "system",
                content: "You are a precise academic quiz generator. Always respond with valid JSON only."
            },
            {
                role: "user",
                content: promptText
            }
        ]
    };
    if (config.provider !== "openrouter") {
        bodyPayload.response_format = { type: "json_object" };
    }

    const response = await fetch(endpoints[config.provider], {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            "Authorization": `Bearer ${config.apiKey}`
        },
        body: JSON.stringify(bodyPayload)
    });

    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
        throw new Error(data?.error?.message || `${AI_PROVIDERS[config.provider].name} API error (${response.status})`);
    }
    return parseProviderResponse(config.provider, data);
}

function sampleNotesForPrompt(text, maxChars = 16000) {
    const goodSentences = splitSentences(text);
    const cleaned = goodSentences.length >= 8 ? goodSentences.join(" ") : cleanNotes(text);
    if (cleaned.length <= maxChars) return cleaned;

    const part = Math.floor(maxChars / 3);
    const start = cleaned.slice(0, part);
    const midStart = Math.floor(cleaned.length / 2 - part / 2);
    const middle = cleaned.slice(midStart, midStart + part);
    const end = cleaned.slice(-part);

    return `${start}\n\n[...middle section...]\n\n${middle}\n\n[...end section...]\n\n${end}`;
}

async function generateQuestionsWithAI(notes, subject, count, difficulty, config) {
    const notesExcerpt = sampleNotesForPrompt(notes);

    const prompt = `Generate exactly ${count} high-quality multiple-choice questions (MCQs) strictly based on the study notes below for the subject "${subject}".

Difficulty level: ${difficulty}
- Easy: clear definitions, core terms, direct recall from notes.
- Medium: conceptual understanding, cause-and-effect, comparing concepts in the notes.
- Hard: applied scenarios, subtle distinctions, multi-step reasoning grounded in the notes.

Strict rules:
1. Every question MUST be answerable directly from the provided study notes. Do not invent facts outside the notes.
2. Each question MUST have exactly 4 distinct options, with only ONE unambiguously correct answer.
3. Distractors (wrong options) must be realistic and plausible for this subject — never silly or obvious.
4. Vary which option index (0-3) is correct.
5. Include a clear 1-2 sentence "explanation" and a short "evidence" snippet copied or closely paraphrased from the notes.

Return ONLY valid JSON matching this exact schema:
{
  "questions": [
    {
      "question": "Question text here?",
      "options": ["Option A", "Option B", "Option C", "Option D"],
      "correctIndex": 0,
      "explanation": "Why the correct answer is right.",
      "evidence": "Relevant sentence or phrase from the notes."
    }
  ]
}

Study Notes:
"""
${notesExcerpt}
"""`;

    const payload = await callAiProvider(config, prompt);
    const rawQuestions = Array.isArray(payload?.questions) ? payload.questions : [];

    const normalized = [];
    for (const item of rawQuestions) {
        if (!item || typeof item.question !== "string" || !Array.isArray(item.options)) {
            continue;
        }

        const cleanOptions = item.options
            .map(opt => String(opt || "").trim())
            .filter(Boolean);

        if (cleanOptions.length !== 4 || new Set(cleanOptions.map(o => o.toLowerCase())).size < 4) {
            continue;
        }

        let correctIdx = Number.isInteger(item.correctIndex) ? item.correctIndex : -1;
        if (correctIdx < 0 || correctIdx > 3) {
            if (typeof item.answer === "string") {
                correctIdx = cleanOptions.findIndex(
                    o => o.toLowerCase() === item.answer.trim().toLowerCase()
                );
            }
        }
        if (correctIdx < 0 || correctIdx > 3) continue;

        const correctText = cleanOptions[correctIdx];
        const shuffledOptions = shuffle(cleanOptions);

        normalized.push({
            question: item.question.trim(),
            options: shuffledOptions,
            answer: shuffledOptions.indexOf(correctText),
            correctText,
            explanation: String(item.explanation || "Based on your uploaded study notes.").trim(),
            evidence: String(item.evidence || "").trim(),
            source: "ai"
        });
    }

    if (normalized.length === 0) {
        throw new Error("AI response did not contain valid MCQs. Please try again.");
    }

    return normalized.slice(0, count);
}

// ==========================================
// SUBJECT SELECTION & CUSTOM SUBJECTS
// ==========================================

const customSubjectsKey = "quizforgeCustomSubjects";

function getCustomSubjects() {
    try {
        const saved = JSON.parse(localStorage.getItem(customSubjectsKey) || "[]");
        return Array.isArray(saved) ? saved : [];
    } catch {
        return [];
    }
}

function saveCustomSubjects(subjects) {
    localStorage.setItem(customSubjectsKey, JSON.stringify(subjects));
}

function updateSubjectCountLabel() {
    const count = document.querySelectorAll(".subject-card").length;
    $("subject-count-label").textContent = `${count} SUBJECTS`;
}

function selectSubject(subject, element) {
    selectedSubject = subject;

    document.querySelectorAll(".subject-card").forEach(card => {
        card.classList.remove("active");
    });

    if (element) {
        element.classList.add("active");
    }

    $("selected-subject").textContent = `🌸 Selected: ${subject}`;
}

function createSubjectCard(subject) {
    const card = document.createElement("button");
    card.type = "button";
    card.className = "subject-card custom-subject-card";
    card.dataset.subject = subject;
    card.innerHTML = `
        <div class="subject-icon">📘</div>
        <span class="subject-label">CUSTOM SUBJECT</span>
        <h3>${escapeHTML(subject)}</h3>
        <p>Custom study topic</p>
    `;

    const removeBtn = document.createElement("span");
    removeBtn.className = "remove-subject-btn";
    removeBtn.title = "Remove subject";
    removeBtn.textContent = "×";
    removeBtn.setAttribute("role", "button");
    removeBtn.setAttribute("aria-label", `Remove ${subject}`);
    removeBtn.addEventListener("click", event => {
        event.stopPropagation();
        const updated = getCustomSubjects().filter(item => item !== subject);
        saveCustomSubjects(updated);
        if (selectedSubject === subject) {
            selectedSubject = "";
            $("selected-subject").textContent = "🌸 Select a subject above";
        }
        card.remove();
        updateSubjectCountLabel();
        showToast(`Removed "${subject}".`, "info");
    });

    card.appendChild(removeBtn);
    card.addEventListener("click", () => selectSubject(subject, card));
    return card;
}

function setupCustomSubjects() {
    const subjectContainer = $("subject-grid");
    if (!subjectContainer) return;

    getCustomSubjects().forEach(subject => {
        subjectContainer.appendChild(createSubjectCard(subject));
    });

    const addButton = document.createElement("button");
    addButton.type = "button";
    addButton.className = "add-subject-card";
    addButton.id = "add-subject-btn";
    addButton.innerHTML = `
        <div class="add-plus">+</div>
        <span>Add Subject</span>
        <small>Any course or topic</small>
    `;
    addButton.addEventListener("click", () => {
        $("custom-subject-input").value = "";
        openModalById("subject-modal");
        setTimeout(() => $("custom-subject-input").focus(), 50);
    });

    subjectContainer.appendChild(addButton);
    updateSubjectCountLabel();
}

function confirmAddCustomSubject() {
    const enteredName = $("custom-subject-input").value;
    const subject = enteredName.trim().replace(/\s+/g, " ");

    if (!subject) {
        showToast("Please enter a subject name.", "warning");
        return;
    }

    if (subject.length > 40) {
        showToast("Subject name must be 40 characters or less.", "warning");
        return;
    }

    const existingSubjects = Array.from(document.querySelectorAll(".subject-card"))
        .map(card => (card.dataset.subject || "").trim().toLowerCase());

    if (existingSubjects.includes(subject.toLowerCase())) {
        showToast("This subject already exists.", "warning");
        return;
    }

    const subjectContainer = $("subject-grid");
    const addButton = $("add-subject-btn");
    const newCard = createSubjectCard(subject);

    subjectContainer.insertBefore(newCard, addButton);

    const savedSubjects = getCustomSubjects();
    savedSubjects.push(subject);
    saveCustomSubjects(savedSubjects);

    updateSubjectCountLabel();
    selectSubject(subject, newCard);
    closeModalById("subject-modal");
    showToast(`Added "${subject}"!`, "success");
}

$("close-subject-modal").addEventListener("click", () => closeModalById("subject-modal"));
$("cancel-subject-btn").addEventListener("click", () => closeModalById("subject-modal"));
$("confirm-subject-btn").addEventListener("click", confirmAddCustomSubject);
$("custom-subject-input").addEventListener("keydown", event => {
    if (event.key === "Enter") {
        event.preventDefault();
        confirmAddCustomSubject();
    }
});

// ==========================================
// NOTES INPUT (UPLOAD + PASTE TABS)
// ==========================================

function getActiveNotes() {
    return activeInputMode === "paste"
        ? $("paste-notes-input").value.trim()
        : uploadedNotesText.trim();
}

function updateNotesStatusUI() {
    const notes = getActiveNotes();
    const words = notes ? notes.split(/\s+/).filter(Boolean).length : 0;

    $("notes-word-count").textContent = notes
        ? `${words} words loaded`
        : "No notes loaded";
    $("preview-btn").disabled = notes.length < 1;
}

function switchInputTab(mode) {
    activeInputMode = mode;
    $("tab-upload").classList.toggle("active", mode === "upload");
    $("tab-paste").classList.toggle("active", mode === "paste");
    $("tab-upload").setAttribute("aria-selected", String(mode === "upload"));
    $("tab-paste").setAttribute("aria-selected", String(mode === "paste"));

    $("panel-upload").classList.toggle("active", mode === "upload");
    $("panel-paste").classList.toggle("active", mode === "paste");

    updateNotesStatusUI();
}

$("tab-upload").addEventListener("click", () => switchInputTab("upload"));
$("tab-paste").addEventListener("click", () => switchInputTab("paste"));
$("paste-notes-input").addEventListener("input", updateNotesStatusUI);

$("clear-paste-notes").addEventListener("click", () => {
    $("paste-notes-input").value = "";
    updateNotesStatusUI();
});

$("load-sample-notes").addEventListener("click", () => {
    const sampleSubject = selectedSubject || "Machine Learning";
    if (!selectedSubject) {
        const firstCard = document.querySelector(`.subject-card[data-subject="${sampleSubject}"]`);
        selectSubject(sampleSubject, firstCard);
    }

    $("paste-notes-input").value = `Machine Learning Fundamentals:
Supervised learning trains a model using labeled examples where each input is paired with a known target output. Classification predicts discrete category labels such as spam or not spam, whereas regression predicts continuous numerical values like house prices.
Unsupervised learning discovers hidden patterns or clusters in unlabeled data. K-means clustering assigns each data point to the nearest cluster centroid and iteratively updates the centroids until convergence.
Overfitting occurs when a model memorizes noise in the training set and achieves high training accuracy but generalizes poorly to unseen test data. Underfitting occurs when a model is too simple to capture underlying data patterns.
Cross-validation evaluates model performance across multiple k-fold splits to obtain a reliable estimate of generalization. Feature scaling such as normalization and standardization puts numerical attributes on comparable scales so large magnitudes do not dominate distance calculations.`;

    updateNotesStatusUI();
    showToast("Sample notes loaded! Click 'Generate My Quiz'.", "success");
});

const fileInput = $("notes-file");

fileInput.addEventListener("change", event => {
    if (event.target.files.length) {
        handleFile(event.target.files[0]);
    }
});

async function handleFile(file) {
    selectedFile = file;
    uploadedNotesText = "";

    $("file-info").textContent = `Reading ${file.name}...`;
    $("upload-box").classList.remove("uploaded");
    updateNotesStatusUI();

    try {
        const text = await readFileContent(file);

        if (text.trim().length < 40) {
            throw new Error(
                "Not enough readable text found. Please upload notes with at least 40 characters."
            );
        }

        uploadedNotesText = text;
        $("file-info").textContent = `✓ ${file.name} ready`;
        $("upload-box").classList.add("uploaded");
        updateNotesStatusUI();
        showToast(`Loaded "${file.name}" successfully.`, "success");
    } catch (error) {
        selectedFile = null;
        uploadedNotesText = "";
        $("file-info").textContent = "Could not read this file.";
        updateNotesStatusUI();

        const extra = location.protocol === "file:" ? " Open with Live Server for PDF/DOCX." : "";
        showToast(error.message + extra, "error");
    }
}

async function readFileContent(file) {
    const ext = file.name.split(".").pop().toLowerCase();

    if (ext === "txt") {
        return await file.text();
    }

    if (ext === "docx") {
        if (!window.mammoth) {
            throw new Error("DOCX reader library failed to load. Check internet connection.");
        }
        const result = await mammoth.extractRawText({
            arrayBuffer: await file.arrayBuffer()
        });
        return result.value;
    }

    if (ext === "pdf") {
        if (!window.pdfjsLib) {
            throw new Error("PDF reader library failed to load. Check internet connection.");
        }
        const pdf = await pdfjsLib.getDocument({
            data: await file.arrayBuffer()
        }).promise;

        let text = "";
        for (let pageNo = 1; pageNo <= pdf.numPages; pageNo++) {
            const page = await pdf.getPage(pageNo);
            const content = await page.getTextContent();
            text += content.items.map(item => item.str).join(" ") + "\n";
        }
        return text;
    }

    throw new Error("Please upload a PDF, DOCX, or TXT file.");
}

const uploadBox = $("upload-box");

uploadBox.addEventListener("dragover", event => {
    event.preventDefault();
    uploadBox.classList.add("dragging");
});

uploadBox.addEventListener("dragleave", () => {
    uploadBox.classList.remove("dragging");
});

uploadBox.addEventListener("drop", event => {
    event.preventDefault();
    uploadBox.classList.remove("dragging");
    if (event.dataTransfer.files.length) {
        fileInput.files = event.dataTransfer.files;
        handleFile(event.dataTransfer.files[0]);
    }
});

// ==========================================
// TEXT PROCESSING & HELPERS
// ==========================================

function cleanNotes(text) {
    return String(text || "")
        .replace(/\b(slide|page)\s*\d+\b/gi, " ")
        .replace(/\r/g, "\n")
        .replace(/[•▪◦●]/g, " ")
        .replace(/[ \t]+/g, " ")
        .replace(/\n{2,}/g, "\n")
        .trim();
}

const NOISE_SENTENCE_RE = /(©|copyright|all rights reserved|pearson|mcgraw|wiley|springer|hoboken|isbn|edition\s+\d|printed in|table of contents|http:\/\/|https:\/\/|www\.|\.{4,}|^\s*[+\-*•\d]+\s+)/i;

function isCleanAcademicSentence(s) {
    if (s.length < 40 || s.length > 260) return false;
    if (NOISE_SENTENCE_RE.test(s)) return false;
    if (/^(figure|table|chapter|section|exercise|page|slide)\s+\d+/i.test(s)) return false;

    const words = s.split(/\s+/);
    if (words.length < 7 || words.length > 42) return false;

    // Reject diagram/table dumps where too many tokens are single chars or numbers
    const weirdTokens = words.filter(w => /^[A-Z0-9]$/.test(w) || /\d/.test(w)).length;
    if (weirdTokens > words.length * 0.25) return false;

    // Must end cleanly or contain a real verb
    return /\b(is|are|was|were|refers|means|consists|performs|stores|executes|controls|translates|represents|allows|provides|uses|predicts|combines|evaluates|divides|maps|connects|processes)\b/i.test(s);
}

function splitSentences(text) {
    return cleanNotes(text)
        .split(/(?<=[.!?])\s+|\n+/)
        .map(s => s.replace(/^[\s+\-*•\d.)]+/, "").trim())
        .filter(isCleanAcademicSentence);
}

function shuffle(array) {
    const copy = [...array];
    for (let i = copy.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
}

function escapeHTML(value) {
    return String(value).replace(/[&<>"']/g, char => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#039;"
    }[char]));
}

function normalizeText(text) {
    return String(text || "")
        .toLowerCase()
        .replace(/[^a-z0-9*+\s-]/g, " ")
        .replace(/\s+/g, " ")
        .trim();
}

// ==========================================
// CURATED SUBJECT QUESTION BANK
// ==========================================

const subjectQuestionBank = {
    "Machine Learning": [
        {
            term: "overfitting",
            aliases: ["overfitting"],
            difficulty: "Medium",
            question: "A model gets very high accuracy on its training data but performs poorly on new, unseen data. Which problem is most likely occurring?",
            options: ["Overfitting", "Underfitting", "Normalization", "Clustering"],
            answer: "Overfitting",
            explanation: "Overfitting happens when a model learns the training data too closely and does not generalize well to unseen data."
        },
        {
            term: "underfitting",
            aliases: ["underfitting"],
            difficulty: "Medium",
            question: "A model is too simple to learn the important patterns in the training data and performs poorly on both training and test data. What is this called?",
            options: ["Overfitting", "Underfitting", "Data leakage", "Feature scaling"],
            answer: "Underfitting",
            explanation: "Underfitting occurs when a model is not complex enough to capture the patterns in the data."
        },
        {
            term: "supervised learning",
            aliases: ["supervised learning"],
            difficulty: "Easy",
            question: "A training dataset contains input examples together with their correct labels. Which learning approach uses this type of data?",
            options: ["Supervised learning", "Unsupervised learning", "Reinforcement learning", "Dimensionality reduction"],
            answer: "Supervised learning",
            explanation: "Supervised learning trains a model using labeled examples."
        },
        {
            term: "unsupervised learning",
            aliases: ["unsupervised learning"],
            difficulty: "Easy",
            question: "A researcher wants an algorithm to discover groups in customer data without providing category labels. Which approach is appropriate?",
            options: ["Supervised learning", "Unsupervised learning", "Regression", "Classification"],
            answer: "Unsupervised learning",
            explanation: "Unsupervised learning finds structure or patterns in data without supplied labels."
        },
        {
            term: "classification",
            aliases: ["classification"],
            difficulty: "Easy",
            question: "An email system must decide whether each incoming message is spam or not spam. Which type of machine learning task is this?",
            options: ["Classification", "Regression", "Clustering", "Dimensionality reduction"],
            answer: "Classification",
            explanation: "Classification predicts a discrete category or class label."
        },
        {
            term: "regression",
            aliases: ["regression"],
            difficulty: "Easy",
            question: "A model is trained to predict the selling price of a house from its features. Which task is being performed?",
            options: ["Clustering", "Regression", "Classification", "Association"],
            answer: "Regression",
            explanation: "Regression predicts a continuous numerical value, such as a price."
        },
        {
            term: "cross-validation",
            aliases: ["cross-validation", "k-fold"],
            difficulty: "Hard",
            question: "A developer repeatedly trains and evaluates a model on different folds of the available data to obtain a more reliable performance estimate. Which technique is being used?",
            options: ["Cross-validation", "One-hot encoding", "Data augmentation", "Feature extraction"],
            answer: "Cross-validation",
            explanation: "Cross-validation evaluates a model across multiple data splits."
        },
        {
            term: "feature scaling",
            aliases: ["feature scaling", "normalization", "standardization"],
            difficulty: "Medium",
            question: "A dataset contains one feature measured in thousands and another measured between 0 and 1. Which preprocessing step puts features on comparable scales?",
            options: ["Feature scaling", "Label encoding", "Data duplication", "Pruning"],
            answer: "Feature scaling",
            explanation: "Feature scaling adjusts numerical feature ranges so large-scale values do not dominate."
        },
        {
            term: "k-means",
            aliases: ["k-means", "k means"],
            difficulty: "Medium",
            question: "A clustering algorithm assigns each data point to the nearest cluster center and updates those centers repeatedly. Which algorithm follows this process?",
            options: ["K-means", "Linear regression", "Decision tree", "Logistic regression"],
            answer: "K-means",
            explanation: "K-means groups data around cluster centroids and iteratively updates assignments and centers."
        }
    ],
    "Database": [
        {
            term: "primary key",
            aliases: ["primary key"],
            difficulty: "Easy",
            question: "A table needs a field that uniquely identifies every record and cannot contain duplicate or NULL values. Which key should be selected?",
            options: ["Primary key", "Foreign key", "Candidate attribute", "Non-key attribute"],
            answer: "Primary key",
            explanation: "A primary key uniquely identifies each row in a table."
        },
        {
            term: "foreign key",
            aliases: ["foreign key"],
            difficulty: "Easy",
            question: "The Orders table stores a customer identifier that refers to a customer record in the Customers table. What is this field acting as?",
            options: ["Primary key", "Foreign key", "Composite index", "Candidate key"],
            answer: "Foreign key",
            explanation: "A foreign key references a key in another table to maintain referential integrity."
        },
        {
            term: "normalization",
            aliases: ["normalization", "normalisation"],
            difficulty: "Medium",
            question: "A database designer wants to reduce repeated data and prevent update, insertion, and deletion anomalies. Which process should be applied?",
            options: ["Normalization", "Denormalization", "Encryption", "Index scanning"],
            answer: "Normalization",
            explanation: "Normalization organizes relational tables to reduce redundancy and anomalies."
        },
        {
            term: "sql",
            aliases: ["structured query language", "sql"],
            difficulty: "Easy",
            question: "Which language is commonly used to define, retrieve, and manipulate data in relational database systems?",
            options: ["SQL", "HTML", "CSS", "XML"],
            answer: "SQL",
            explanation: "SQL is the standard language for relational databases."
        },
        {
            term: "join",
            aliases: ["inner join", "left join", "right join", "full join", "join operation"],
            difficulty: "Medium",
            question: "A query must combine related rows from two tables using a common column. Which SQL operation is designed for this purpose?",
            options: ["JOIN", "DROP", "UPDATE", "TRUNCATE"],
            answer: "JOIN",
            explanation: "A JOIN combines rows from two or more tables based on a related column."
        },
        {
            term: "transaction",
            aliases: ["transaction", "acid properties"],
            difficulty: "Medium",
            question: "A bank transfer must either complete all its database operations or leave the database unchanged. Which database concept supports this all-or-nothing behavior?",
            options: ["Transaction", "Index", "View", "Stored procedure"],
            answer: "Transaction",
            explanation: "Atomicity ensures a transaction is treated as one indivisible unit."
        }
    ],
    "Artificial Intelligence": [
        {
            term: "breadth-first search",
            aliases: ["breadth-first search", "bfs"],
            difficulty: "Medium",
            question: "An uninformed search algorithm explores all nodes at the current depth before moving to the next depth. Which algorithm is this?",
            options: ["Breadth-first search", "Depth-first search", "Hill climbing", "Greedy best-first search"],
            answer: "Breadth-first search",
            explanation: "BFS explores a search tree level by level."
        },
        {
            term: "depth-first search",
            aliases: ["depth-first search", "dfs"],
            difficulty: "Medium",
            question: "A search procedure follows one branch as far as possible before backtracking to explore alternatives. Which strategy does it use?",
            options: ["Breadth-first search", "Depth-first search", "Uniform-cost search", "Beam search"],
            answer: "Depth-first search",
            explanation: "DFS explores deeply along a branch before backtracking."
        },
        {
            term: "heuristic",
            aliases: ["heuristic", "heuristic function"],
            difficulty: "Medium",
            question: "A search algorithm uses an estimate of the remaining cost from the current state to the goal to guide its choices. What is this estimate called?",
            options: ["Heuristic", "Percept", "Actuator", "Utility table"],
            answer: "Heuristic",
            explanation: "A heuristic estimates how close a state is to a goal."
        },
        {
            term: "a star",
            aliases: ["a*", "a star", "astar"],
            difficulty: "Hard",
            question: "Which search algorithm evaluates a node using both the cost already traveled and an estimated cost to reach the goal?",
            options: ["A* search", "Depth-first search", "Breadth-first search", "Simple reflex search"],
            answer: "A* search",
            explanation: "A* combines path cost so far with a heuristic estimate."
        },
        {
            term: "intelligent agent",
            aliases: ["intelligent agent", "agent"],
            difficulty: "Easy",
            question: "In AI, what do we call an entity that perceives its environment through sensors and acts on it through actuators?",
            options: ["Intelligent agent", "Database schema", "Compiler parser", "Training label"],
            answer: "Intelligent agent",
            explanation: "An intelligent agent perceives its environment and acts to achieve goals."
        }
    ],
    "Compiler Construction": [
        {
            term: "lexical analysis",
            aliases: ["lexical analysis", "lexer", "lexical analyzer"],
            difficulty: "Easy",
            question: "Which compiler phase reads source code characters and groups them into tokens such as identifiers, keywords, and operators?",
            options: ["Lexical analysis", "Syntax analysis", "Code optimization", "Code generation"],
            answer: "Lexical analysis",
            explanation: "Lexical analysis converts characters into a stream of tokens."
        },
        {
            term: "syntax analysis",
            aliases: ["syntax analysis", "parser", "parsing"],
            difficulty: "Easy",
            question: "After tokenization, which compiler phase checks whether the token sequence follows the grammar of the programming language?",
            options: ["Syntax analysis", "Lexical analysis", "Linking", "Register allocation"],
            answer: "Syntax analysis",
            explanation: "Syntax analysis checks grammatical structure and builds a parse tree."
        },
        {
            term: "semantic analysis",
            aliases: ["semantic analysis"],
            difficulty: "Medium",
            question: "A program follows the grammar rules but uses an undeclared variable. Which compiler phase detects this kind of meaning-related error?",
            options: ["Semantic analysis", "Lexical analysis", "Code generation", "Loading"],
            answer: "Semantic analysis",
            explanation: "Semantic analysis checks declarations, types, and scope."
        },
        {
            term: "symbol table",
            aliases: ["symbol table"],
            difficulty: "Medium",
            question: "A compiler needs to store information about identifiers, such as their names, types, and scope. Which data structure is commonly used?",
            options: ["Symbol table", "Parse stack", "Token stream", "Instruction cache"],
            answer: "Symbol table",
            explanation: "A symbol table records attributes of identifiers in the program."
        }
    ]
};

// ==========================================
// SMART LOCAL QUIZ ENGINE (NO API KEY NEEDED)
// ==========================================

const STOPWORDS = new Set([
    "about", "above", "after", "again", "against", "almost", "along", "also", "although",
    "always", "among", "another", "answer", "around", "because", "become", "becomes",
    "before", "being", "below", "between", "both", "called", "cannot", "could", "during",
    "each", "either", "enough", "every", "example", "first", "following", "found", "from",
    "further", "given", "having", "hence", "however", "important", "include", "includes",
    "including", "instead", "into", "itself", "known", "large", "later", "least", "less",
    "made", "make", "makes", "many", "means", "might", "more", "most", "much", "must",
    "neither", "never", "often", "only", "other", "others", "otherwise", "over", "part",
    "perhaps", "possible", "rather", "really", "refers", "related", "same", "second",
    "several", "should", "since", "small", "some", "sometimes", "still", "such", "system",
    "than", "that", "their", "them", "then", "there", "therefore", "these", "they", "thing",
    "this", "those", "though", "three", "through", "thus", "today", "together", "under",
    "until", "used", "using", "usually", "various", "very", "well", "what", "when",
    "where", "whereas", "whether", "which", "while", "whose", "will", "with", "within",
    "without", "would", "your"
]);

function findSubjectQuestions(text, subject, difficulty) {
    const normalized = normalizeText(text);
    const bank = subjectQuestionBank[subject] || [];
    const found = [];

    bank.forEach(item => {
        const matched = item.aliases.some(alias => {
            const escaped = alias.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
            return new RegExp("(^|\\W)" + escaped + "($|\\W)", "i").test(normalized);
        });

        const difficultyMatches =
            difficulty === "Hard" ||
            (difficulty === "Medium" && item.difficulty !== "Hard") ||
            (difficulty === "Easy" && item.difficulty === "Easy");

        if (matched && difficultyMatches) {
            const options = shuffle(item.options);
            found.push({
                question: item.question,
                options,
                answer: options.indexOf(item.answer),
                correctText: item.answer,
                explanation: item.explanation,
                evidence: getBestNoteSentence(text, [item.term, ...item.aliases]),
                source: item.term
            });
        }
    });

    return found;
}

function isCleanTerm(term) {
    if (!term || term.length < 4 || term.length > 32) return false;
    if (/\d/.test(term)) return false;
    if (/^[A-Za-z]\s+/.test(term) || /\s+[A-Za-z]$/.test(term)) return false;
    const words = term.split(/\s+/);
    if (words.length > 3) return false;
    if (words.some(w => w.length < 2)) return false;
    return !STOPWORDS.has(term.toLowerCase());
}

function extractCandidateTerms(notes, subject) {
    const sentences = splitSentences(notes);
    const termFreq = new Map();

    for (const sentence of sentences) {
        const phrases = sentence.match(/\b[A-Z][a-z]{2,}(?:\s+[A-Z][a-z]{2,}){0,2}\b|\b[a-zA-Z][a-zA-Z-]{4,}\b/g) || [];
        for (const raw of phrases) {
            const clean = raw.trim().replace(/^[^a-zA-Z]+|[^a-zA-Z]+$/g, "");
            if (!isCleanTerm(clean)) continue;
            const lower = clean.toLowerCase();
            termFreq.set(lower, {
                display: termFreq.get(lower)?.display || clean,
                count: (termFreq.get(lower)?.count || 0) + 1
            });
        }
    }

    const bankTerms = (subjectQuestionBank[subject] || []).map(q => q.answer);
    const pool = [...termFreq.values()]
        .sort((a, b) => b.count - a.count)
        .map(entry => entry.display);

    return [...new Set([...pool, ...bankTerms])];
}

function buildClozeFromNotes(notes, subject, difficulty, neededCount) {
    const sentences = splitSentences(notes);
    const termPool = extractCandidateTerms(notes, subject);
    const generated = [];
    const usedSentences = new Set();

    // Sort sentences: definition sentences first
    const scoredSentences = sentences.map(sentence => {
        let score = 0;
        if (/\b(is|are|refers to|means|defined as|represents|used to|consists of|predicts|combines)\b/i.test(sentence)) {
            score += 3;
        }
        if (sentence.length >= 55 && sentence.length <= 190) score += 2;
        if (difficulty === "Hard" && sentence.length > 120) score += 2;
        if (difficulty === "Easy" && sentence.length <= 125) score += 2;
        return { sentence, score };
    }).sort((a, b) => b.score - a.score);

    for (const { sentence } of scoredSentences) {
        if (generated.length >= neededCount) break;
        if (usedSentences.has(sentence)) continue;

        let targetTerm = "";
        let questionText = "";

        // Try definition pattern: "<SubjectTerm> is/refers to/means <Rest>"
        const defMatch = sentence.match(/^([A-Z][A-Za-z0-9\s-]{2,32}?)\s+(is defined as|refers to|means|is a|is an|is the|are|predicts|discovers|evaluates|combines|converts|checks)\s+(.+)$/i);
        if (defMatch) {
            const candidate = defMatch[1].trim();
            const candidateWords = candidate.split(/\s+/);
            if (candidateWords.length <= 3 && !STOPWORDS.has(candidate.toLowerCase()) && candidate.length >= 3) {
                targetTerm = candidate;
                questionText = `According to your notes, which term ${defMatch[2].toLowerCase()} ${defMatch[3].replace(/[.?!]+$/, "")}?`;
            }
        }

        // Fallback cloze blank inside sentence
        if (!targetTerm) {
            const words = sentence.match(/\b[a-zA-Z][a-zA-Z0-9-]{4,}\b/g) || [];
            const candidates = words.filter(w => {
                const lw = w.toLowerCase();
                if (STOPWORDS.has(lw)) return false;
                if (difficulty === "Hard") return w.length >= 7;
                if (difficulty === "Easy") return w.length >= 4 && w.length <= 11;
                return w.length >= 5;
            });

            if (candidates.length === 0) continue;
            // Pick most specific word (longer or capitalized)
            candidates.sort((a, b) => b.length - a.length);
            targetTerm = candidates[0];

            const escaped = targetTerm.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
            const blanked = sentence.replace(new RegExp(`\\b${escaped}\\b`), "______");
            if (blanked === sentence) continue;
            questionText = `Complete the statement from your notes: "${blanked}"`;
        }

        // Choose 3 distractors that are not already in the sentence
        const lowerSentence = sentence.toLowerCase();
        const lowerTarget = targetTerm.toLowerCase();
        const distractors = shuffle(
            termPool.filter(term => {
                const lt = term.toLowerCase();
                return (
                    lt !== lowerTarget &&
                    !lt.includes(lowerTarget) &&
                    !lowerTarget.includes(lt) &&
                    !lowerSentence.includes(lt)
                );
            })
        ).slice(0, 3);

        if (distractors.length < 3) continue;

        const options = shuffle([targetTerm, ...distractors]);
        usedSentences.add(sentence);

        generated.push({
            question: questionText,
            options,
            answer: options.indexOf(targetTerm),
            correctText: targetTerm,
            explanation: `In your notes: "${sentence}"`,
            evidence: sentence,
            source: targetTerm
        });
    }

    return generated;
}

function makeLocalQuestions(text, requestedCount, difficulty) {
    const noteQuestions = buildClozeFromNotes(text, selectedSubject, difficulty, requestedCount);
    const bankQuestions = findSubjectQuestions(text, selectedSubject, difficulty);

    const combined = [...noteQuestions, ...bankQuestions];
    const unique = [];
    const seen = new Set();

    for (const q of combined) {
        const key = normalizeText(q.question);
        if (!seen.has(key)) {
            seen.add(key);
            unique.push(q);
        }
    }

    return unique.slice(0, requestedCount);
}

// ==========================================
// QUIZ GENERATION ENTRYPOINT
// ==========================================

function setGeneratingState(loading, labelText) {
    isGenerating = loading;
    const btn = $("generate-btn");
    btn.disabled = loading;
    if (loading) {
        btn.innerHTML = `<span class="spinner"></span><span>${escapeHTML(labelText || "Generating Quiz...")}</span>`;
    } else {
        btn.innerHTML = `<span id="generate-btn-label">✨ Generate My Quiz</span>`;
    }
}

async function generateQuiz() {
    if (isGenerating) return;

    if (!selectedSubject) {
        showToast("Please select a subject first (Step 1).", "warning");
        return;
    }

    const notes = getActiveNotes();
    if (notes.length < 40) {
        showToast("Please upload a file or paste at least 40 characters of notes.", "warning");
        return;
    }

    const count = Number($("question-count").value);
    const difficulty = $("difficulty").value;
    const apiConfig = getApiConfig();

    let generated = [];

    if (apiConfig.apiKey) {
        const providerName = AI_PROVIDERS[apiConfig.provider].name;
        setGeneratingState(true, `Generating ${count} ${difficulty} MCQs with ${providerName}...`);

        try {
            generated = await generateQuestionsWithAI(notes, selectedSubject, count, difficulty, apiConfig);
            lastGenerationLabel = `✨ ${providerName} (${apiConfig.model})`;
        } catch (error) {
            showToast(`AI API error: ${error.message}. Switching to Smart Local Mode.`, "warning");
            generated = makeLocalQuestions(notes, count, difficulty);
            lastGenerationLabel = "🧠 Smart Local Mode (Fallback)";
        } finally {
            setGeneratingState(false);
        }
    } else {
        setGeneratingState(true, "Analyzing notes locally...");
        generated = makeLocalQuestions(notes, count, difficulty);
        lastGenerationLabel = "🧠 Smart Local Mode";
        setGeneratingState(false);
    }

    if (generated.length < 1) {
        showToast(
            "Could not extract enough distinct concepts from these notes. Try adding longer sentences or connecting a free AI API key.",
            "error"
        );
        return;
    }

    if (generated.length < count) {
        showToast(
            `Generated ${generated.length} quality questions from your notes. Add more notes or connect AI API for longer quizzes.`,
            "info"
        );
    }

    questions = generated;
    currentQuestion = 0;
    userAnswers = new Array(questions.length).fill(null);
    quizStartedAt = Date.now();
    quizFinished = false;

    $("result-area").innerHTML = "";
    showQuestion();
}

// ==========================================
// TIMER
// ==========================================

function getTimerSetting() {
    return Number($("timer-setting").value);
}

function stopTimer() {
    if (timerId) {
        clearInterval(timerId);
    }
    timerId = null;
}

function startTimer() {
    stopTimer();
    const duration = getTimerSetting();
    const display = $("timer-display");
    if (!display) return;

    if (!duration) {
        display.textContent = "∞ No timer";
        display.classList.remove("urgent");
        return;
    }

    secondsLeft = duration;
    display.textContent = `⏱ ${secondsLeft}s`;
    display.classList.toggle("urgent", secondsLeft <= 10);

    timerId = setInterval(() => {
        secondsLeft--;
        display.textContent = `⏱ ${secondsLeft}s`;
        display.classList.toggle("urgent", secondsLeft <= 10);

        if (secondsLeft <= 0) {
            stopTimer();
            if (userAnswers[currentQuestion] === null) {
                userAnswers[currentQuestion] = -1;
                revealAnswer(true);
            }
        }
    }, 1000);
}

// ==========================================
// QUIZ DISPLAY & INTERACTION
// ==========================================

function jumpToQuestion(index) {
    if (index < 0 || index >= questions.length) return;
    currentQuestion = index;
    showQuestion();
}

function showQuestion() {
    stopTimer();
    const q = questions[currentQuestion];
    const answered = userAnswers[currentQuestion] !== null;
    const isAi = lastGenerationLabel.startsWith("✨");

    const dotsHtml = questions.map((_, idx) => {
        const ans = userAnswers[idx];
        let cls = "dot-btn";
        if (idx === currentQuestion) cls += " current";
        else if (ans !== null) {
            cls += ans === questions[idx].answer ? " answered-correct" : " answered-wrong";
        }
        return `<button type="button" class="${cls}" onclick="jumpToQuestion(${idx})" title="Question ${idx + 1}">${idx + 1}</button>`;
    }).join("");

    $("quiz-area").innerHTML = `
        <div class="quiz-card">
            <div class="quiz-top">
                <div class="quiz-badges">
                    <span class="pill">Question ${currentQuestion + 1} / ${questions.length}</span>
                    <span class="pill">${escapeHTML(selectedSubject)}</span>
                    <span class="pill ${isAi ? "engine-pill" : "local-pill"}">${escapeHTML(lastGenerationLabel)}</span>
                </div>
                <span id="timer-display" class="timer-pill"></span>
            </div>

            <div class="progress-track">
                <div class="progress-fill" style="width:${((currentQuestion + 1) / questions.length) * 100}%"></div>
            </div>

            <div class="question-dots">${dotsHtml}</div>

            <h2 class="question-text">${escapeHTML(q.question)}</h2>

            <div class="options-container">
                ${q.options.map((option, index) => `
                    <button
                        class="option-btn"
                        data-option="${index}"
                        ${answered ? "disabled" : ""}
                        onclick="selectAnswer(${index})">
                        <span class="option-letter">${String.fromCharCode(65 + index)}</span>
                        <span>${escapeHTML(option)}</span>
                    </button>
                `).join("")}
            </div>

            <div id="answer-feedback"></div>

            <div class="quiz-navigation">
                <button
                    class="secondary-btn"
                    id="previous-btn"
                    type="button"
                    ${currentQuestion === 0 ? "disabled" : ""}
                    onclick="previousQuestion()">
                    ← Previous
                </button>

                <span class="shortcut-hint">Tip: Keys A–D or 1–4 to answer</span>

                <button
                    class="next-btn"
                    id="next-btn"
                    type="button"
                    ${!answered ? "disabled" : ""}>
                    ${currentQuestion === questions.length - 1 ? "Finish Quiz ✓" : "Next Question →"}
                </button>
            </div>
        </div>
    `;

    $("next-btn").addEventListener("click", nextQuestion);

    if (answered) {
        revealAnswer(userAnswers[currentQuestion] === -1);
    } else {
        startTimer();
    }

    $("quiz-area").scrollIntoView({ behavior: "smooth", block: "start" });
}

function selectAnswer(index) {
    if (userAnswers[currentQuestion] !== null || quizFinished) return;
    userAnswers[currentQuestion] = index;
    stopTimer();
    revealAnswer(false);
}

function getBestNoteSentence(notesText, terms) {
    const sentences = splitSentences(notesText);
    const normalizedTerms = terms
        .filter(Boolean)
        .map(t => normalizeText(t))
        .filter(t => t.length > 2);

    const match = sentences.find(sentence => {
        const ns = normalizeText(sentence);
        return normalizedTerms.some(term => ns.includes(term));
    });

    return match || "";
}

function getNoteEvidence(question) {
    if (question.evidence) return question.evidence;
    const match = getBestNoteSentence(getActiveNotes(), [question.source, question.correctText]);
    return match || question.explanation || "Grounded in your loaded study notes.";
}

function revealAnswer(timedOut) {
    const q = questions[currentQuestion];
    const chosen = userAnswers[currentQuestion];

    document.querySelectorAll(".option-btn").forEach((button, index) => {
        button.disabled = true;
        if (index === q.answer) button.classList.add("correct");
        if (index === chosen && chosen !== q.answer) button.classList.add("wrong");
    });

    const isCorrect = chosen === q.answer;
    const evidence = getNoteEvidence(q);

    $("answer-feedback").innerHTML = `
        <div class="feedback-banner ${isCorrect ? "correct" : "wrong"}">
            <span>
                ${timedOut ? "⏰ Time is up! " : ""}
                ${isCorrect ? "✓ Correct!" : `✗ Incorrect — Correct answer: ${escapeHTML(q.options[q.answer])}`}
            </span>
        </div>

        <div class="explanation-box">
            <strong>Explanation:</strong> ${escapeHTML(q.explanation)}
            ${evidence && evidence !== q.explanation ? `<div class="evidence-quote">📖 From notes: "${escapeHTML(evidence)}"</div>` : ""}
        </div>
    `;

    $("next-btn").disabled = false;
}

function previousQuestion() {
    if (currentQuestion > 0) {
        currentQuestion--;
        showQuestion();
    }
}

function nextQuestion() {
    if (userAnswers[currentQuestion] === null) return;
    if (currentQuestion < questions.length - 1) {
        currentQuestion++;
        showQuestion();
    } else {
        showResult();
    }
}

// ==========================================
// RESULTS & ANSWER REVIEW
// ==========================================

function getScore() {
    return userAnswers.reduce((total, answer, index) => {
        return total + (answer === questions[index].answer ? 1 : 0);
    }, 0);
}

function showResult() {
    stopTimer();
    quizFinished = true;

    const score = getScore();
    const percentage = Math.round((score / questions.length) * 100);
    const duration = Math.max(1, Math.round((Date.now() - quizStartedAt) / 1000));

    const record = {
        subject: selectedSubject,
        score,
        total: questions.length,
        percentage,
        date: new Date().toLocaleString(),
        duration
    };

    const history = getHistory();
    history.unshift(record);
    localStorage.setItem("quizforgeHistory", JSON.stringify(history.slice(0, 20)));

    updateDashboard();
    renderHistory();

    const radius = 64;
    const circumference = 2 * Math.PI * radius;
    const offset = circumference - (percentage / 100) * circumference;

    $("quiz-area").innerHTML = "";
    $("result-area").innerHTML = `
        <div class="result-card">
            <h2>Quiz Completed! 🎉</h2>

            <div class="score-ring-wrap">
                <svg class="score-ring-svg" viewBox="0 0 160 160">
                    <defs>
                        <linearGradient id="scoreGradient" x1="0%" y1="0%" x2="100%" y2="100%">
                            <stop offset="0%" stop-color="#7c5cff" />
                            <stop offset="100%" stop-color="#ec4899" />
                        </linearGradient>
                    </defs>
                    <circle class="score-ring-bg" cx="80" cy="80" r="${radius}"></circle>
                    <circle class="score-ring-fg" cx="80" cy="80" r="${radius}"
                        stroke-dasharray="${circumference}"
                        stroke-dashoffset="${offset}"></circle>
                </svg>
                <div class="score-ring-text">
                    <strong>${percentage}%</strong>
                    <span>${score}/${questions.length} correct</span>
                </div>
            </div>

            <div class="result-meta-pills">
                <span class="pill">${escapeHTML(selectedSubject)}</span>
                <span class="pill">⏱ ${formatTime(duration)}</span>
                <span class="pill">${escapeHTML(lastGenerationLabel)}</span>
            </div>

            <div class="result-actions">
                <button class="review-btn" type="button" onclick="reviewAnswers('all')">Review Answers</button>
                <button class="secondary-btn" type="button" onclick="downloadResults()">⬇ Download TXT</button>
                <button class="next-btn" type="button" onclick="retakeQuiz()">Try Again ↻</button>
            </div>
        </div>
    `;

    $("result-area").scrollIntoView({ behavior: "smooth", block: "start" });
}

function reviewAnswers(filter = "all") {
    stopTimer();

    const items = questions.map((q, i) => ({ q, i, isCorrect: userAnswers[i] === q.answer }));
    const filtered = items.filter(item => {
        if (filter === "wrong") return !item.isCorrect;
        if (filter === "correct") return item.isCorrect;
        return true;
    });

    $("result-area").innerHTML = `
        <div class="result-card">
            <div class="review-header">
                <h2>Answer Review 📚</h2>
                <div class="review-filters">
                    <button type="button" class="filter-chip ${filter === "all" ? "active" : ""}" onclick="reviewAnswers('all')">All (${items.length})</button>
                    <button type="button" class="filter-chip ${filter === "wrong" ? "active" : ""}" onclick="reviewAnswers('wrong')">Incorrect (${items.filter(x => !x.isCorrect).length})</button>
                    <button type="button" class="filter-chip ${filter === "correct" ? "active" : ""}" onclick="reviewAnswers('correct')">Correct (${items.filter(x => x.isCorrect).length})</button>
                </div>
            </div>

            ${filtered.length === 0 ? `<p class="empty-history">No questions match this filter.</p>` : filtered.map(({ q, i, isCorrect }) => `
                <div class="review-card ${isCorrect ? "is-correct" : "is-wrong"}">
                    <h4>Q${i + 1}. ${escapeHTML(q.question)}</h4>
                    <p><strong>Your answer:</strong> ${
                        userAnswers[i] === -1
                            ? "Time expired"
                            : userAnswers[i] === null
                                ? "Not answered"
                                : escapeHTML(q.options[userAnswers[i]])
                    }</p>
                    <p><strong>Correct answer:</strong> ${escapeHTML(q.options[q.answer])}</p>
                    <div class="explanation-box">
                        <strong>Explanation:</strong> ${escapeHTML(q.explanation)}
                        ${getNoteEvidence(q) && getNoteEvidence(q) !== q.explanation
                            ? `<div class="evidence-quote">📖 From notes: "${escapeHTML(getNoteEvidence(q))}"</div>`
                            : ""}
                    </div>
                </div>
            `).join("")}

            <div class="result-actions">
                <button class="secondary-btn" type="button" onclick="downloadResults()">⬇ Download TXT</button>
                <button class="next-btn" type="button" onclick="retakeQuiz()">Try Again ↻</button>
            </div>
        </div>
    `;
}

function retakeQuiz() {
    currentQuestion = 0;
    userAnswers = new Array(questions.length).fill(null);
    quizStartedAt = Date.now();
    quizFinished = false;
    $("result-area").innerHTML = "";
    showQuestion();
}

function formatTime(seconds) {
    return `${Math.floor(seconds / 60)}m ${seconds % 60}s`;
}


function downloadResults() {
    const score = getScore();
    const percentage = Math.round((score / questions.length) * 100);

    const questionHTML = questions.map((q, i) => `
        <div class="question">
            <h3>Q${i + 1}. ${escapeHTML(q.question)}</h3>

            <p><b>Your Answer:</b> ${
                userAnswers[i] === -1
                    ? "Time expired"
                    : userAnswers[i] === null
                        ? "Not answered"
                        : escapeHTML(q.options[userAnswers[i]])
            }</p>

            <p class="correct">
                <b>Correct Answer:</b> ${escapeHTML(q.options[q.answer])}
            </p>

            <p>
                <b>Explanation:</b> ${escapeHTML(q.explanation)}
            </p>

            ${q.evidence ? `
                <p class="evidence">
                    <b>From Notes:</b> ${escapeHTML(q.evidence)}
                </p>
            ` : ""}
        </div>
    `).join("");

    const report = `
    <!DOCTYPE html>
    <html>
    <head>
        <meta charset="UTF-8">
        <meta name="viewport" content="width=device-width, initial-scale=1">
        <title>QuizForge Results</title>

        <style>
            body {
                font-family: Arial, sans-serif;
                background: #f3efff;
                padding: 30px;
                color: #251d3a;
                line-height: 1.6;
            }

            .container {
                max-width: 850px;
                margin: auto;
                background: white;
                padding: 30px;
                border-radius: 16px;
            }

            h1 {
                color: #7c5cff;
            }

            h2 {
                color: #5636bd;
            }

            .score {
                background: #eee8ff;
                padding: 18px;
                border-radius: 10px;
                color: #6b45df;
                font-size: 22px;
                font-weight: bold;
                margin: 20px 0;
            }

            .question {
                border: 1px solid #e5dcfa;
                border-left: 5px solid #7c5cff;
                padding: 18px;
                margin: 18px 0;
                border-radius: 10px;
                page-break-inside: avoid;
            }

            .question h3 {
                color: #5636bd;
            }

            .correct {
                color: #16834a;
            }

            .evidence {
                color: #a34b9b;
                background: #fff0fa;
                padding: 10px;
                border-radius: 8px;
            }

            .footer {
                text-align: center;
                color: #888;
                margin-top: 30px;
            }

            @media print {
                body {
                    background: white;
                    padding: 0;
                }

                .container {
                    box-shadow: none;
                }
            }
        </style>
    </head>

    <body>
        <div class="container">
            <h1>🌸 QuizForge Results</h1>

            <p><b>Subject:</b> ${escapeHTML(selectedSubject)}</p>
            <p><b>Engine:</b> ${escapeHTML(lastGenerationLabel)}</p>
            <p><b>Date:</b> ${escapeHTML(new Date().toLocaleString())}</p>

            <div class="score">
                Score: ${score}/${questions.length} (${percentage}%)
            </div>

            <h2>Answer Review</h2>

            ${questionHTML}

            <div class="footer">
                Generated by QuizForge 🌸
            </div>
        </div>
    </body>
    </html>`;

    const blob = new Blob([report], {
        type: "text/html;charset=utf-8"
    });

    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");

    link.href = url;
    link.download = "QuizForge-Results.html";

    document.body.appendChild(link);
    link.click();
    link.remove();

    setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// ==========================================
// QUIZ HISTORY & DASHBOARD
// ==========================================

function getHistory() {
    try {
        return JSON.parse(localStorage.getItem("quizforgeHistory") || "[]");
    } catch {
        return [];
    }
}

function updateDashboard() {
    const history = getHistory();
    $("stat-quizzes").textContent = history.length;
    $("stat-average").textContent = history.length
        ? Math.round(history.reduce((sum, item) => sum + item.percentage, 0) / history.length) + "%"
        : "0%";
    $("stat-best").textContent = history.length
        ? Math.max(...history.map(item => item.percentage)) + "%"
        : "0%";
}

function renderHistory() {
    const history = getHistory();
    $("history-list").innerHTML = history.length
        ? history.slice(0, 8).map(item => `
            <div class="history-item">
                <div>
                    <strong>${escapeHTML(item.subject)}</strong>
                    <small>${escapeHTML(item.date)} · ${formatTime(item.duration || 0)}</small>
                </div>
                <span class="history-score-badge">
                    ${item.score}/${item.total} · ${item.percentage}%
                </span>
            </div>
        `).join("")
        : `<p class="empty-history">No quizzes yet. Your completed quizzes will appear here.</p>`;
}

// ==========================================
// MODALS, KEYBOARD SHORTCUTS & THEME
// ==========================================

function openModalById(id) {
    const modal = $(id);
    if (!modal) return;
    modal.classList.add("open");
    modal.setAttribute("aria-hidden", "false");
}

function closeModalById(id) {
    const modal = $(id);
    if (!modal) return;
    modal.classList.remove("open");
    modal.setAttribute("aria-hidden", "true");
}

function closeAllModals() {
    ["notes-modal", "api-modal", "subject-modal"].forEach(closeModalById);
}

$("preview-btn").addEventListener("click", () => {
    $("notes-preview").textContent = getActiveNotes();
    openModalById("notes-modal");
});

$("close-modal").addEventListener("click", () => closeModalById("notes-modal"));

["notes-modal", "api-modal", "subject-modal"].forEach(id => {
    $(id).addEventListener("click", event => {
        if (event.target === $(id)) closeModalById(id);
    });
});

document.addEventListener("keydown", event => {
    if (event.key === "Escape") {
        closeAllModals();
        return;
    }

    const activeTag = document.activeElement?.tagName;
    const modalOpen = document.querySelector(".modal.open");
    if (modalOpen || ["INPUT", "TEXTAREA", "SELECT"].includes(activeTag)) return;

    if (!questions.length || quizFinished) return;

    const keyUpper = event.key.toUpperCase();
    const keyMap = { "1": 0, "A": 0, "2": 1, "B": 1, "3": 2, "C": 2, "4": 3, "D": 3 };
    if (keyUpper in keyMap && userAnswers[currentQuestion] === null) {
        selectAnswer(keyMap[keyUpper]);
    } else if ((event.key === "ArrowRight" || event.key === "Enter") && userAnswers[currentQuestion] !== null) {
        nextQuestion();
    } else if (event.key === "ArrowLeft" && currentQuestion > 0) {
        previousQuestion();
    }
});

$("generate-btn").addEventListener("click", generateQuiz);

$("clear-history").addEventListener("click", () => {
    if (!getHistory().length) {
        showToast("History is already empty.", "info");
        return;
    }
    localStorage.removeItem("quizforgeHistory");
    updateDashboard();
    renderHistory();
    showToast("Quiz history cleared.", "info");
});

$("theme-toggle").addEventListener("click", () => {
    document.body.classList.toggle("dark-mode");
    const dark = document.body.classList.contains("dark-mode");
    localStorage.setItem("quizforgeDark", dark ? "1" : "0");
    $("theme-toggle").textContent = dark ? "☀️ Light" : "🌙 Dark";
});

if (localStorage.getItem("quizforgeDark") === "1") {
    document.body.classList.add("dark-mode");
    $("theme-toggle").textContent = "☀️ Light";
}

// ==========================================
// INITIALIZE APP
// ==========================================

setupCustomSubjects();
updateApiStatusUI();
updateDashboard();
renderHistory();
updateNotesStatusUI();
// MY TASKS FEATURE

let quizForgeTasks = JSON.parse(localStorage.getItem("quizforgeTasks") || "[]");

const tasksSection = document.getElementById("tasks-section");
const taskForm = document.getElementById("task-form");

function saveTasks() {
    localStorage.setItem("quizforgeTasks", JSON.stringify(quizForgeTasks));
    renderTasks();
}

function renderTasks() {
    const list = document.getElementById("tasks-list");

    const total = quizForgeTasks.length;
    const completed = quizForgeTasks.filter(task => task.completed).length;
    const pending = total - completed;
    const percentage = total ? Math.round((completed / total) * 100) : 0;

    document.getElementById("total-tasks").textContent = total;
    document.getElementById("completed-tasks").textContent = completed;
    document.getElementById("pending-tasks").textContent = pending;
    document.getElementById("task-progress-text").textContent = percentage + "%";
    document.getElementById("task-progress-bar").style.width = percentage + "%";

    if (total === 0) {
        list.innerHTML = "<p>No tasks yet. Add your first study task!</p>";
        return;
    }

    list.innerHTML = quizForgeTasks.map(task => `
        <div class="task-item ${task.completed ? "task-done" : ""}">
            <div>
                <div class="task-item-title">${escapeTaskText(task.title)}</div>
                <div>${escapeTaskText(task.description || "")}</div>
                <div class="task-item-info">
                    ${escapeTaskText(task.subject)} ·
                    <span class="task-priority ${task.priority}">
                        ${task.priority} Priority
                    </span>
                    ${task.date ? " · Due: " + task.date : ""}
                </div>
            </div>

            <div class="task-actions">
                <button onclick="toggleTask('${task.id}')">
                    ${task.completed ? "↩ Undo" : "✓ Complete"}
                </button>
                <button onclick="editTask('${task.id}')">Edit</button>
                <button onclick="deleteTask('${task.id}')">Delete</button>
            </div>
        </div>
    `).join("");
}

function escapeTaskText(value) {
    return String(value).replace(/[&<>"']/g, char => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
    })[char]);
}

taskForm.addEventListener("submit", function(event) {
    event.preventDefault();

    const editId = document.getElementById("task-edit-id").value;

    const taskData = {
        title: document.getElementById("task-title").value.trim(),
        description: document.getElementById("task-description").value.trim(),
        subject: document.getElementById("task-subject").value,
        priority: document.getElementById("task-priority").value,
        date: document.getElementById("task-date").value
    };

    if (!taskData.title) return;

    if (editId) {
        const task = quizForgeTasks.find(item => item.id === editId);

        if (task) {
            Object.assign(task, taskData);
        }
    } else {
        quizForgeTasks.push({
            id: Date.now().toString(),
            ...taskData,
            completed: false
        });
    }

    taskForm.reset();
    document.getElementById("task-edit-id").value = "";
    document.getElementById("task-form-heading").textContent = "Add a New Task";
    document.getElementById("save-task-btn").textContent = "＋ Add Task";
    document.getElementById("cancel-task-edit").hidden = true;

    saveTasks();
});

function toggleTask(id) {
    const task = quizForgeTasks.find(item => item.id === id);
    if (!task) return;

    task.completed = !task.completed;
    saveTasks();
}

function editTask(id) {
    const task = quizForgeTasks.find(item => item.id === id);
    if (!task) return;

    document.getElementById("task-edit-id").value = task.id;
    document.getElementById("task-title").value = task.title;
    document.getElementById("task-description").value = task.description;
    document.getElementById("task-subject").value = task.subject;
    document.getElementById("task-priority").value = task.priority;
    document.getElementById("task-date").value = task.date;

    document.getElementById("task-form-heading").textContent = "Edit Task";
    document.getElementById("save-task-btn").textContent = "Save Changes";
    document.getElementById("cancel-task-edit").hidden = false;

    document.getElementById("task-form").scrollIntoView({
        behavior: "smooth"
    });
}

function deleteTask(id) {
    if (!confirm("Are you sure you want to delete this task?")) return;

    quizForgeTasks = quizForgeTasks.filter(task => task.id !== id);
    saveTasks();
}

document.getElementById("cancel-task-edit").addEventListener("click", function() {
    taskForm.reset();
    document.getElementById("task-edit-id").value = "";
    document.getElementById("task-form-heading").textContent = "Add a New Task";
    document.getElementById("save-task-btn").textContent = "＋ Add Task";
    this.hidden = true;
});

document.getElementById("open-tasks-btn").addEventListener("click", function() {
    tasksSection.classList.add("show");
    renderTasks();
});

document.getElementById("close-tasks-btn").addEventListener("click", function() {
    tasksSection.classList.remove("show");
});

// Create study task suggestions from the currently uploaded/pasted notes.
// This is note-based generation, not an AI API call.
document.getElementById("suggest-tasks-btn").addEventListener("click", function() {
    const notes = typeof uploadedNotesText !== "undefined" ? uploadedNotesText : "";

    if (!notes || notes.trim().length < 30) {
        alert("Please upload or paste your study notes first.");
        return;
    }

    const sentences = notes
        .replace(/\s+/g, " ")
        .split(/[.!?]\s+/)
        .map(sentence => sentence.trim())
        .filter(sentence => sentence.length > 35);

    const suggestions = sentences.slice(0, 5);

    if (suggestions.length === 0) {
        alert("Not enough note content found to create study tasks.");
        return;
    }

    suggestions.forEach((sentence, index) => {
        quizForgeTasks.push({
            id: (Date.now() + index).toString(),
            title: "Study: " + sentence.slice(0, 65),
            description: sentence,
            subject: typeof selectedSubject !== "undefined" && selectedSubject
                ? selectedSubject
                : "General",
            priority: "Medium",
            date: "",
            completed: false
        });
    });

    saveTasks();
    alert(suggestions.length + " study tasks added!");
});

renderTasks();
