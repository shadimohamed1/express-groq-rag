export class RagService {
  constructor(qdrantService) {
    this.qdrantService = qdrantService;
  }

  async retrieve(query, { limit = 3, collection } = {}) {
    const points = await this.qdrantService.search({ query, limit, collection });

    return points
      .filter((p) => p.payload?.text)
      .map((p) => ({
        id: p.id,
        score: Number(p.score?.toFixed(3) ?? 0),
        text: p.payload.text,
        payload: p.payload,
      }));
  }

  buildSystemPrompt(basePrompt = "", sources = []) {
    if (sources.length === 0) return basePrompt;

    const contextBlock = sources
      .map((s, i) => `[${i + 1}] ${s.text}`)
      .join("\n\n");

    return [
      basePrompt.trim(),
      "Use the retrieved context below to answer the user's question accurately. If the context does not contain the answer, say so clearly.",
      `Retrieved Context:\n${contextBlock}`,
    ]
      .filter(Boolean)
      .join("\n\n");
  }
}
