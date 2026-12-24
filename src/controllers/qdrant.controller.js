export class QdrantController {
  constructor(qdrantService) {
    this.qdrantService = qdrantService;
  }

  getCollections = async (_req, res) => {
    const collections = await this.qdrantService.listCollections();
    res.json({ collections });
  };

  createCollection = async (req, res) => {
    const result = await this.qdrantService.ensureCollection(req.body);
    res.status(result.created ? 201 : 200).json(result);
  };

  removeCollection = async (req, res) => {
    const result = await this.qdrantService.deleteCollection(req.params.name);
    res.json(result);
  };

  upsertPoints = async (req, res) => {
    const result = await this.qdrantService.upsert(req.body);
    res.status(201).json(result);
  };

  searchPoints = async (req, res) => {
    const results = await this.qdrantService.search(req.body);
    res.json({ results });
  };

  getPoints = async (req, res) => {
    const limit = req.query.limit ? Number(req.query.limit) : undefined;
    const collection = req.query.collection || undefined;
    const points = await this.qdrantService.listPoints({ limit, collection });
    res.json({ points });
  };

  removePoints = async (req, res) => {
    const result = await this.qdrantService.deletePoints(req.body);
    res.json(result);
  };
}
