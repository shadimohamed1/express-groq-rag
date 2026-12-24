import { Router } from "express";

export function createQdrantRouter(qdrantController) {
  const router = Router();

  router.get("/collections", qdrantController.getCollections);
  router.post("/collections", qdrantController.createCollection);
  router.delete("/collections/:name", qdrantController.removeCollection);

  router.get("/points", qdrantController.getPoints);
  router.post("/points", qdrantController.upsertPoints);
  router.delete("/points", qdrantController.removePoints);

  router.post("/search", qdrantController.searchPoints);

  return router;
}
