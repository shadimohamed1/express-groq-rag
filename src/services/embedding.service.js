import { GoogleGenAI } from "@google/genai";

export class EmbeddingService {
  constructor({ apiKey, model, dimension }) {
    this.ai = new GoogleGenAI({ apiKey });
    this.model = model;
    this.dimension = dimension;
  }

  async embedTexts(texts, taskType) {
    const config = { outputDimensionality: this.dimension };
    if (taskType) config.taskType = taskType;

    const response = await this.ai.models.embedContent({
      model: this.model,
      contents: texts,
      config,
    });

    return response.embeddings.map((e) => e.values);
  }

  async embedText(text, taskType) {
    const [vector] = await this.embedTexts([text], taskType);
    return vector;
  }
}
