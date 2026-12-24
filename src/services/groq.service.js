import Groq from "groq-sdk";
import { AppError } from "../utils/app-error.js";

const DEFAULT_MODELS = [
  { id: "openai/gpt-oss-20b", owned_by: "OpenAI" },
  { id: "openai/gpt-oss-120b", owned_by: "OpenAI" },
  { id: "llama-3.3-70b-versatile", owned_by: "Meta" },
  { id: "llama-3.1-8b-instant", owned_by: "Meta" },
  { id: "meta-llama/llama-4-scout-17b-16e-instruct", owned_by: "Meta" },
  { id: "qwen/qwen3-32b", owned_by: "Alibaba Cloud" },
];

export class GroqService {
  constructor({ apiKey, models = DEFAULT_MODELS }) {
    this.hasApiKey = Boolean(apiKey);
    this.client = new Groq({ apiKey });
    this.models = models;
  }

  getModels() {
    return {
      models: this.models,
      defaultModel: this.models[0].id,
    };
  }

  streamChat({
    messages,
    model = this.models[0].id,
    systemPrompt = "",
    temperature = 0.7,
    max_completion_tokens = 1024,
  } = {}) {
    if (!Array.isArray(messages) || messages.length === 0) {
      throw new AppError("messages must be a non-empty array", 400);
    }

    return this.#streamEvents({
      messages,
      model,
      systemPrompt,
      temperature,
      max_completion_tokens,
    });
  }

  async *#streamEvents({ messages, model, systemPrompt, temperature, max_completion_tokens }) {
    const allMessages = systemPrompt
      ? [{ role: "system", content: systemPrompt }, ...messages]
      : messages;

    const startedAt = Date.now();
    const stream = await this.client.chat.completions.create({
      model,
      messages: allMessages,
      temperature,
      max_completion_tokens,
      stream: true,
    });

    let usage = null;

    for await (const chunk of stream) {
      const delta = chunk.choices[0]?.delta;
      if (chunk.x_groq?.usage) usage = chunk.x_groq.usage;

      if (delta?.content || delta?.reasoning) {
        yield {
          type: "delta",
          content: delta.content || "",
          reasoning: delta.reasoning || "",
        };
      }
    }

    yield {
      type: "done",
      model,
      usage,
      elapsedMs: Date.now() - startedAt,
    };
  }
}
