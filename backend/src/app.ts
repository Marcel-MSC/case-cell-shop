import cors from "cors";
import express from "express";
import { errorHandler } from "./middleware/errorHandler.js";
import { createCheckoutRouter } from "./routes/checkout.js";
import { createOrdersRouter } from "./routes/orders.js";
import { createProductsRouter } from "./routes/products.js";
import { ErpSimulator } from "./services/erpSimulator.js";
import { OrderService } from "./services/orderService.js";
import { InMemoryStore, store } from "./store/InMemoryStore.js";

export interface AppDependencies {
  store: InMemoryStore;
  erp: ErpSimulator;
}

export function createApp(deps?: Partial<AppDependencies>) {
  const appStore = deps?.store ?? store;
  const appErp = deps?.erp ?? new ErpSimulator();
  const orderService = new OrderService(appStore, appErp);

  const app = express();

  app.use(cors());
  app.use(express.json());

  app.get("/health", (_req, res) => {
    res.json({ status: "ok" });
  });

  app.use("/products", createProductsRouter(appStore));
  app.use("/checkout", createCheckoutRouter(orderService));
  app.use("/orders", createOrdersRouter(orderService));

  app.use(errorHandler);

  return { app, store: appStore, orderService, erp: appErp };
}
