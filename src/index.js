import express from "express";
import { config } from "./config/env.js";
import { GroqService } from "./services/groq.service.js";
import { EmbeddingService } from "./services/embedding.service.js";
import { QdrantService } from "./services/qdrant.service.js";
import { RagService } from "./services/rag.service.js";
import { GroqController } from "./controllers/groq.controller.js";
import { QdrantController } from "./controllers/qdrant.controller.js";
import { createGroqRouter } from "./routes/groq.routes.js";
import { createQdrantRouter } from "./routes/qdrant.routes.js";
import { notFoundHandler, errorHandler } from "./middleware/error.middleware.js";

const app = express();

// Composition root: pass config into services, inject services into controllers
const groqService = new GroqService(config.groq);
const embeddingService = new EmbeddingService(config.embedding);
const qdrantService = new QdrantService(
  {
    ...config.qdrant,
    vectorSize: config.embedding.dimension,
  },
  embeddingService
);
const ragService = new RagService(qdrantService);

const groqController = new GroqController(groqService, ragService);
const qdrantController = new QdrantController(qdrantService);

app.use(express.json());
app.use(express.static("public"));

app.use("/api", createGroqRouter(groqController));
app.use("/api/qdrant", createQdrantRouter(qdrantController));

// Global error handling (Express 5 catches async controller errors automatically)
app.use("/api", notFoundHandler);
app.use(errorHandler);

app.listen(config.port, () => {
  console.log(`Server running at http://localhost:${config.port}`);
});
