import { Router } from "express";
import type { OrderService } from "../services/orderService.js";

export function createOrdersRouter(orderService: OrderService) {
  const router = Router();

  router.get("/:id", (req, res, next) => {
    try {
      const order = orderService.getOrderStatus(req.params.id);
      res.json(order);
    } catch (err) {
      next(err);
    }
  });

  return router;
}
