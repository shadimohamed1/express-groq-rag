const $ = (id) => document.getElementById(id);

const els = {
  sidebar: $("sidebar"),
  openSidebarBtn: $("openSidebarBtn"),
  closeSidebarBtn: $("closeSidebarBtn"),
  statusDot: $("statusDot"),
  statusText: $("statusText"),
  modelSelect: $("modelSelect"),
  modelMeta: $("modelMeta"),
  systemPrompt: $("systemPrompt"),
  temperatureRange: $("temperatureRange"),
  temperatureValue: $("temperatureValue"),
  maxTokensInput: $("maxTokensInput"),
  maxTokensValue: $("maxTokensValue"),
  ragToggle: $("ragToggle"),
  topKRange: $("topKRange"),
  topKValue: $("topKValue"),
  topKField: $("topKField"),
  modeBadge: $("modeBadge"),
  activeModelBadge: $("activeModelBadge"),
  clearChatBtn: $("clearChatBtn"),
  topClearBtn: $("topClearBtn"),
  messages: $("messages"),
  emptyState: $("emptyState"),
  chatForm: $("chatForm"),
  promptInput: $("promptInput"),
  sendBtn: $("sendBtn"),
};

let chatHistory = [];
let models = [];
let abortController = null;

function escapeHtml(str) {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function renderMarkdown(raw) {
  if (!raw) return "";
  const codeBlocks = [];

  // Pull out fenced code blocks first so we don't format inside them
  const text = raw.replace(/```(\w*)\n?([\s\S]*?)```/g, (_m, lang, code) => {
    const i = codeBlocks.length;
    codeBlocks.push({ lang: lang || "code", code: code.replace(/\n$/, "") });
    return `@@CODE_${i}@@`;
  });

  const html = escapeHtml(text)
    .replace(/`([^`]+)`/g, "<code>$1</code>")
    .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
    .replace(/\*([^*]+)\*/g, "<em>$1</em>")
    .split(/\n{2,}/)
    .map((p) => `<p>${p.replace(/\n/g, "<br />")}</p>`)
    .join("");

  return html.replace(/@@CODE_(\d+)@@/g, (_m, i) => {
    const { lang, code } = codeBlocks[i];
    return `<div class="code-block"><div class="code-header"><span>${escapeHtml(
      lang
    )}</span><button type="button" class="copy-code-btn">Copy</button></div><pre><code>${escapeHtml(
      code
    )}</code></pre></div>`;
  });
}

function addMessageBubble(role) {
  els.emptyState.style.display = "none";

  const wrapper = document.createElement("article");
  wrapper.className = `message ${role}`;
  wrapper.innerHTML = `
    <div class="message-role">${role === "user" ? "You" : "Groq"}</div>
    <div class="bubble"></div>
    ${role === "assistant" ? '<div class="message-meta"></div>' : ""}
  `;

  els.messages.appendChild(wrapper);
  els.messages.scrollTop = els.messages.scrollHeight;

  return {
    wrapper,
    bubble: wrapper.querySelector(".bubble"),
    meta: wrapper.querySelector(".message-meta"),
  };
}

function renderAssistant(bubble, content, reasoning, sources, isStreaming) {
  let html = "";
  if (sources && sources.length > 0) {
    const items = sources
      .map(
        (s, i) =>
          `<div class="source-item"><span class="source-score">#${i + 1} · score ${s.score}</span><div>${escapeHtml(
            s.text
          )}</div></div>`
      )
      .join("");
    html += `<details class="sources-box"><summary>Retrieved context (${sources.length} ${
      sources.length === 1 ? "match" : "matches"
    })</summary><div class="sources-list">${items}</div></details>`;
  }
  if (reasoning) {
    html += `<details class="reasoning-box"><summary>Model reasoning</summary><div class="reasoning-content">${escapeHtml(
      reasoning
    )}</div></details>`;
  }
  const body = content ? renderMarkdown(content) : "<p>Thinking…</p>";
  html += `<div class="${isStreaming ? "typing-cursor" : ""}">${body}</div>`;
  bubble.innerHTML = html;
}

function renderMetrics(metaEl, { model, usage, elapsedMs }) {
  const chips = [model, `${elapsedMs}ms`];
  if (usage?.total_tokens) chips.push(`${usage.total_tokens} tok`);
  if (usage?.completion_tokens && usage?.completion_time > 0) {
    chips.push(`${Math.round(usage.completion_tokens / usage.completion_time)} tok/s`);
  }
  metaEl.innerHTML = chips.map((c) => `<span class="meta-chip">${escapeHtml(c)}</span>`).join("");
}

function setStreamingUI(active) {
  els.sendBtn.textContent = active ? "Stop" : "Send";
  els.sendBtn.classList.toggle("is-stop", active);
  els.sendBtn.type = active ? "button" : "submit";
  els.promptInput.disabled = active;
}

// Core SSE client: sends POST /api/chat and reads "data: {...}\n\n" events as they arrive
async function sendPrompt(text) {
  const prompt = text.trim();
  if (!prompt || abortController) return;

  chatHistory.push({ role: "user", content: prompt });
  addMessageBubble("user").bubble.textContent = prompt;

  const assistant = addMessageBubble("assistant");
  renderAssistant(assistant.bubble, "", "", [], true);

  abortController = new AbortController();
  setStreamingUI(true);

  let content = "";
  let reasoning = "";
  let sources = [];

  try {
    const res = await fetch("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: abortController.signal,
      body: JSON.stringify({
        model: els.modelSelect.value,
        systemPrompt: els.systemPrompt.value,
        temperature: Number(els.temperatureRange.value),
        max_completion_tokens: Number(els.maxTokensInput.value),
        useRag: els.ragToggle.checked,
        topK: Number(els.topKRange.value),
        messages: chatHistory,
      }),
    });

    // Read the HTTP response body as a live stream of text chunks
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });

      // SSE events are separated by a blank line ("\n\n")
      const events = buffer.split("\n\n");
      buffer = events.pop(); // keep any incomplete event for the next chunk

      for (const rawEvent of events) {
        if (!rawEvent.startsWith("data: ")) continue;
        const event = JSON.parse(rawEvent.slice(6));

        if (event.type === "sources") {
          sources = event.sources || [];
          renderAssistant(assistant.bubble, content, reasoning, sources, true);
        } else if (event.type === "delta") {
          content += event.content;
          reasoning += event.reasoning;
          renderAssistant(assistant.bubble, content, reasoning, sources, true);
          els.messages.scrollTop = els.messages.scrollHeight;
        } else if (event.type === "done") {
          renderMetrics(assistant.meta, event);
        } else if (event.type === "error") {
          throw new Error(event.error);
        }
      }
    }

    renderAssistant(assistant.bubble, content || "(Empty response)", reasoning, sources, false);
    if (content) chatHistory.push({ role: "assistant", content });
  } catch (err) {
    if (err.name === "AbortError") {
      renderAssistant(assistant.bubble, content || "_Stopped._", reasoning, sources, false);
      if (content) chatHistory.push({ role: "assistant", content });
    } else {
      assistant.wrapper.classList.add("is-error");
      assistant.bubble.textContent = err.message;
      chatHistory.pop();
    }
  } finally {
    abortController = null;
    setStreamingUI(false);
    els.promptInput.focus();
  }
}

async function init() {
  try {
    const health = await fetch("/api/health").then((r) => r.json());
    els.statusDot.className = `status-dot ${health.hasApiKey ? "ok" : "warn"}`;
    els.statusText.textContent = health.hasApiKey
      ? "Server ready · API key loaded"
      : "Missing GROQ_API_KEY in .env";
  } catch {
    els.statusDot.className = "status-dot error";
    els.statusText.textContent = "Cannot reach server";
  }

  const data = await fetch("/api/models").then((r) => r.json());
  models = data.models;
  els.modelSelect.innerHTML = models
    .map((m) => `<option value="${m.id}">${m.id}</option>`)
    .join("");
  els.modelSelect.value = data.defaultModel;
  updateModelLabel();
}

function updateModelLabel() {
  const current = models.find((m) => m.id === els.modelSelect.value);
  els.activeModelBadge.textContent = els.modelSelect.value;
  els.modelMeta.textContent = current ? `Provider: ${current.owned_by}` : "";
}

function clearChat() {
  abortController?.abort();
  chatHistory = [];
  els.messages.querySelectorAll(".message").forEach((el) => el.remove());
  els.emptyState.style.display = "";
  els.promptInput.focus();
}

// UI event listeners
els.modelSelect.addEventListener("change", updateModelLabel);
els.temperatureRange.addEventListener("input", () => {
  els.temperatureValue.textContent = Number(els.temperatureRange.value).toFixed(1);
});
els.maxTokensInput.addEventListener("input", () => {
  els.maxTokensValue.textContent = els.maxTokensInput.value;
});
els.ragToggle.addEventListener("change", () => {
  els.modeBadge.textContent = els.ragToggle.checked ? "SSE · RAG ON" : "SSE Streaming";
  els.topKField.style.opacity = els.ragToggle.checked ? "1" : "0.45";
});
els.topKRange.addEventListener("input", () => {
  els.topKValue.textContent = els.topKRange.value;
});

els.clearChatBtn.addEventListener("click", clearChat);
els.topClearBtn.addEventListener("click", clearChat);
els.openSidebarBtn.addEventListener("click", () => els.sidebar.classList.add("open"));
els.closeSidebarBtn.addEventListener("click", () => els.sidebar.classList.remove("open"));

els.promptInput.addEventListener("input", () => {
  els.promptInput.style.height = "auto";
  els.promptInput.style.height = `${Math.min(els.promptInput.scrollHeight, 180)}px`;
});
els.promptInput.addEventListener("keydown", (e) => {
  if (e.key === "Enter" && !e.shiftKey) {
    e.preventDefault();
    els.chatForm.requestSubmit();
  }
});

els.chatForm.addEventListener("submit", (e) => {
  e.preventDefault();
  const text = els.promptInput.value;
  els.promptInput.value = "";
  els.promptInput.style.height = "auto";
  sendPrompt(text);
});

els.sendBtn.addEventListener("click", () => abortController?.abort());

els.messages.addEventListener("click", async (e) => {
  const chip = e.target.closest(".starter-chip");
  if (chip) return sendPrompt(chip.dataset.prompt);

  const copyBtn = e.target.closest(".copy-code-btn");
  if (copyBtn) {
    const code = copyBtn.closest(".code-block").querySelector("pre code").textContent;
    await navigator.clipboard.writeText(code);
    copyBtn.textContent = "Copied!";
    setTimeout(() => (copyBtn.textContent = "Copy"), 1200);
  }
});

init();
