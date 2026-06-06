import { Router } from "express";
import { AppError, ErrorCode } from "../errors/AppError.js";
import type { InMemoryStore } from "../store/InMemoryStore.js";

export function createProductsRouter(store: InMemoryStore) {
  const router = Router();

  router.get("/", (_req, res) => {
    const products = store.getProducts();
    res.json({ products });
  });

  router.get("/:id", (req, res, next) => {
    try {
      const product = store.getProduct(req.params.id);
      if (!product) {
        throw new AppError(404, ErrorCode.NOT_FOUND, "Produto não encontrado");
      }
      res.json({ product });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
