import { Router } from "express";
import type { OrderService } from "../services/orderService.js";

export function createCheckoutRouter(orderService: OrderService) {
  const router = Router();

  router.post("/", async (req, res, next) => {
    try {
      const idempotencyKey = orderService.validateIdempotencyKey(
        req.header("Idempotency-Key") ?? undefined,
      );
      const input = orderService.validateCheckoutInput(req.body);
      const result = await orderService.checkout(input, idempotencyKey);

      const httpStatus = result.statusCode === 201 ? 201 : 200;
      res.status(httpStatus).json(result.body);
    } catch (err) {
      next(err);
    }
  });

  return router;
}
