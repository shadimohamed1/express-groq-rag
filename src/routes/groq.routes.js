import { Router } from "express";

export function createGroqRouter(groqController) {
  const router = Router();

  router.get("/health", groqController.health);
  router.get("/models", groqController.getModels);
  router.post("/chat", groqController.streamChat);

  return router;
}
