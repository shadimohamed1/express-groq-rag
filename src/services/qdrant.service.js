import crypto from "node:crypto";
import { QdrantClient } from "@qdrant/js-client-rest";
import { AppError } from "../utils/app-error.js";

export class QdrantService {
  constructor({ url, apiKey, collection, vectorSize }, embeddingService) {
    this.client = new QdrantClient({ url, apiKey });
    this.defaultCollection = collection;
    this.vectorSize = vectorSize;
    this.embeddingService = embeddingService;
  }

  async listCollections() {
    const { collections } = await this.client.getCollections();
    return collections;
  }

  async ensureCollection({ name = this.defaultCollection, size = this.vectorSize } = {}) {
    const { exists } = await this.client.collectionExists(name);
    if (exists) return { name, created: false };

    await this.client.createCollection(name, {
      vectors: { size, distance: "Cosine" },
    });

    return { name, size, created: true };
  }

  async deleteCollection(name = this.defaultCollection) {
    await this.client.deleteCollection(name);
    return { name, deleted: true };
  }

  async upsert({ text, metadata, id, documents, points, collection = this.defaultCollection } = {}) {
    let pointsToStore = points;

    if (!pointsToStore) {
      const docs = documents ?? (text ? [{ id, text, metadata }] : null);
      if (!Array.isArray(docs) || docs.length === 0) {
        throw new AppError("Provide 'text', 'documents', or 'points'", 400);
      }

      const vectors = await this.embeddingService.embedTexts(
        docs.map((d) => d.text),
        "RETRIEVAL_DOCUMENT"
      );

      pointsToStore = docs.map((doc, i) => ({
        id: doc.id ?? crypto.randomUUID(),
        vector: vectors[i],
        payload: { text: doc.text, ...doc.metadata },
      }));
    }

    const result = await this.client.upsert(collection, {
      wait: true,
      points: pointsToStore,
    });

    return {
      count: pointsToStore.length,
      ids: pointsToStore.map((p) => p.id),
      result,
    };
  }

  async search({ query, vector, limit = 5, filter, collection = this.defaultCollection } = {}) {
    if (!vector && !query) {
      throw new AppError("Provide 'query' or 'vector'", 400);
    }

    const searchVector =
      vector ?? (await this.embeddingService.embedText(query, "RETRIEVAL_QUERY"));

    const { points } = await this.client.query(collection, {
      query: searchVector,
      limit,
      filter,
      with_payload: true,
    });

    return points;
  }

  async listPoints({ limit = 20, collection = this.defaultCollection } = {}) {
    const { points } = await this.client.scroll(collection, {
      limit,
      with_payload: true,
    });
    return points;
  }

  async deletePoints({ ids, collection = this.defaultCollection } = {}) {
    if (!Array.isArray(ids) || ids.length === 0) {
      throw new AppError("Provide a non-empty 'ids' array", 400);
    }

    const result = await this.client.delete(collection, { wait: true, points: ids });
    return { deleted: ids, result };
  }
}
