import { AppError } from "../utils/app-error.js";

export class GroqController {
  constructor(groqService, ragService) {
    this.groqService = groqService;
    this.ragService = ragService;
  }

  health = (_req, res) => {
    res.json({ ok: true, hasApiKey: this.groqService.hasApiKey });
  };

  getModels = (_req, res) => {
    res.json(this.groqService.getModels());
  };

  streamChat = async (req, res) => {
    const {
      messages,
      model,
      systemPrompt = "",
      temperature,
      max_completion_tokens,
      useRag = false,
      topK = 3,
    } = req.body ?? {};

    if (!Array.isArray(messages) || messages.length === 0) {
      throw new AppError("messages must be a non-empty array", 400);
    }

    res.setHeader("Content-Type", "text/event-stream");
    const send = (data) => res.write(`data: ${JSON.stringify(data)}\n\n`);

    try {
      let finalSystemPrompt = systemPrompt;

      if (useRag && this.ragService) {
        const lastUserMessage = [...messages].reverse().find((m) => m.role === "user")?.content;
        if (lastUserMessage) {
          const sources = await this.ragService.retrieve(lastUserMessage, {
            limit: Number(topK) || 3,
          });
          send({ type: "sources", sources });
          finalSystemPrompt = this.ragService.buildSystemPrompt(systemPrompt, sources);
        }
      }

      const events = this.groqService.streamChat({
        messages,
        model,
        systemPrompt: finalSystemPrompt,
        temperature,
        max_completion_tokens,
      });

      for await (const event of events) {
        send(event);
      }
    } catch (err) {
      send({ type: "error", error: err.message });
    } finally {
      res.end();
    }
  };
}
