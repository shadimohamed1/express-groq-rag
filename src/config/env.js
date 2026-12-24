import "dotenv/config";
import { AppError } from "../utils/app-error.js";

function requireEnv(name) {
  const value = process.env[name]?.trim();
  if (!value) {
    throw new AppError(`Missing required environment variable: ${name}`, 500);
  }
  return value;
}

export const config = {
  port: Number(process.env.PORT) || 3000,

  groq: {
    apiKey: requireEnv("GROQ_API_KEY"),
  },

  embedding: {
    apiKey: requireEnv("GEMINI_API_KEY"),
    model: process.env.EMBEDDING_MODEL?.trim() || "gemini-embedding-001",
    dimension: Number(process.env.EMBEDDING_DIMENSION) || 768,
  },

  qdrant: {
    url: requireEnv("QDRANT_URL"),
    apiKey: process.env.QDRANT_API_KEY?.trim(),
    collection: process.env.QDRANT_COLLECTION_NAME?.trim() || "documents",
  },
};
