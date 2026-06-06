import { describe, it, expect, beforeEach, vi } from "vitest";
import request from "supertest";
import { createApp } from "../src/app.js";
import { AppError, ErrorCode } from "../src/errors/AppError.js";
import { ErpSimulator } from "../src/services/erpSimulator.js";
import { InMemoryStore, SEED_PRODUCTS } from "../src/store/InMemoryStore.js";

function createTestApp(erpOverrides?: Partial<ErpSimulator>) {
  const testStore = new InMemoryStore(
    SEED_PRODUCTS.map((p) => ({ ...p })),
  );
  const erp = new ErpSimulator(0, 0);
  if (erpOverrides) {
    Object.assign(erp, erpOverrides);
  }
  return createApp({ store: testStore, erp });
}

describe("GET /products", () => {
  it("returns product list", async () => {
    const { app } = createTestApp();
    const res = await request(app).get("/products");

    expect(res.status).toBe(200);
    expect(res.body.products).toHaveLength(5);
    expect(res.body.products[0]).toHaveProperty("name");
    expect(res.body.products[0]).toHaveProperty("stock");
  });

  it("returns 404 for unknown product", async () => {
    const { app } = createTestApp();
    const res = await request(app).get("/products/produto-inexistente");

    expect(res.status).toBe(404);
    expect(res.body.errorCode).toBe(ErrorCode.NOT_FOUND);
    expect(res.body.message).toBe("Produto não encontrado");
  });
});

describe("POST /checkout", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("returns 400 for invalid quantity", async () => {
    const { app } = createTestApp();
    const res = await request(app)
      .post("/checkout")
      .set("Idempotency-Key", "key-invalid-qty")
      .send({ productId: "iphone-15-slim", quantity: 0 });

    expect(res.status).toBe(400);
    expect(res.body.errorCode).toBe(ErrorCode.VALIDATION_ERROR);
    expect(res.body.details).toBeDefined();
  });

  it("returns 400 when productId is empty", async () => {
    const { app } = createTestApp();
    const res = await request(app)
      .post("/checkout")
      .set("Idempotency-Key", "key-empty-product")
      .send({ productId: "", quantity: 1 });

    expect(res.status).toBe(400);
    expect(res.body.errorCode).toBe(ErrorCode.VALIDATION_ERROR);
    expect(res.body.details).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          field: "productId",
          message: "productId é obrigatório",
        }),
      ]),
    );
  });

  it("returns 400 when productId is missing", async () => {
    const { app } = createTestApp();
    const res = await request(app)
      .post("/checkout")
      .set("Idempotency-Key", "key-no-product")
      .send({ quantity: 1 });

    expect(res.status).toBe(400);
    expect(res.body.errorCode).toBe(ErrorCode.VALIDATION_ERROR);
    expect(res.body.details).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ field: "productId" }),
      ]),
    );
  });

  it("returns 400 when quantity is not an integer", async () => {
    const { app } = createTestApp();
    const res = await request(app)
      .post("/checkout")
      .set("Idempotency-Key", "key-non-integer-qty")
      .send({ productId: "iphone-15-slim", quantity: 1.5 });

    expect(res.status).toBe(400);
    expect(res.body.errorCode).toBe(ErrorCode.VALIDATION_ERROR);
    expect(res.body.details).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          field: "quantity",
          message: "Quantidade deve ser um número inteiro",
        }),
      ]),
    );
  });

  it("returns 400 when quantity exceeds max", async () => {
    const { app } = createTestApp();
    const res = await request(app)
      .post("/checkout")
      .set("Idempotency-Key", "key-qty-max")
      .send({ productId: "iphone-15-slim", quantity: 11 });

    expect(res.status).toBe(400);
    expect(res.body.errorCode).toBe(ErrorCode.VALIDATION_ERROR);
    expect(res.body.details).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          field: "quantity",
          message: "Quantidade máxima permitida é 10 por pedido",
        }),
      ]),
    );
  });

  it("returns 400 for unknown product", async () => {
    const { app } = createTestApp();
    const res = await request(app)
      .post("/checkout")
      .set("Idempotency-Key", "key-unknown-product")
      .send({ productId: "produto-inexistente", quantity: 1 });

    expect(res.status).toBe(400);
    expect(res.body.errorCode).toBe(ErrorCode.VALIDATION_ERROR);
    expect(res.body.message).toBe("Produto não encontrado");
    expect(res.body.details).toEqual([
      { field: "productId", message: "Produto informado não existe" },
    ]);
  });

  it("returns 400 when Idempotency-Key is missing", async () => {
    const { app } = createTestApp();
    const res = await request(app)
      .post("/checkout")
      .send({ productId: "iphone-15-slim", quantity: 1 });

    expect(res.status).toBe(400);
    expect(res.body.errorCode).toBe(ErrorCode.IDEMPOTENCY_KEY_REQUIRED);
    expect(res.body.message).toBe("Header Idempotency-Key é obrigatório");
  });

  it("returns 400 when Idempotency-Key is empty", async () => {
    const { app } = createTestApp();
    const res = await request(app)
      .post("/checkout")
      .set("Idempotency-Key", "   ")
      .send({ productId: "iphone-15-slim", quantity: 1 });

    expect(res.status).toBe(400);
    expect(res.body.errorCode).toBe(ErrorCode.IDEMPOTENCY_KEY_REQUIRED);
    expect(res.body.message).toBe("Header Idempotency-Key é obrigatório");
  });

  it("returns 409 for insufficient stock", async () => {
    const { app } = createTestApp();
    const res = await request(app)
      .post("/checkout")
      .set("Idempotency-Key", "key-no-stock")
      .send({ productId: "pixel-8-clear", quantity: 5 });

    expect(res.status).toBe(409);
    expect(res.body.errorCode).toBe(ErrorCode.INSUFFICIENT_STOCK);
    expect(res.body.message).toMatch(/Estoque insuficiente/);
    expect(res.body.availableStock).toBe(1);
  });

  it("completes checkout successfully", async () => {
    const { app, erp } = createTestApp();
    vi.spyOn(erp, "processOrder").mockResolvedValue({ success: true });

    const res = await request(app)
      .post("/checkout")
      .set("Idempotency-Key", "key-success")
      .send({ productId: "iphone-15-slim", quantity: 2 });

    expect(res.status).toBe(201);
    expect(res.body.status).toBe("confirmed");
    expect(res.body.orderId).toBeDefined();
  });

  it("returns 503 when ERP fails and releases stock", async () => {
    const { app, store, erp } = createTestApp();
    vi.spyOn(erp, "processOrder").mockResolvedValue({
      success: false,
      errorMessage: "timeout",
    });

    const before = store.getProduct("iphone-15-slim")!.stock;

    const res = await request(app)
      .post("/checkout")
      .set("Idempotency-Key", "key-erp-fail")
      .send({ productId: "iphone-15-slim", quantity: 2 });

    expect(res.status).toBe(503);
    expect(res.body.errorCode).toBe(ErrorCode.ERP_UNAVAILABLE);
    expect(res.body.message).toBe(
      "Não foi possível processar seu pedido agora. Tente novamente em instantes.",
    );
    expect(res.body.retryable).toBe(true);
    expect(res.body.orderId).toBeDefined();

    const after = store.getProduct("iphone-15-slim")!.stock;
    expect(after).toBe(before);
  });

  it("returns cached response for duplicate idempotency key", async () => {
    const { app, erp } = createTestApp();
    vi.spyOn(erp, "processOrder").mockResolvedValue({ success: true });

    const key = "key-idempotent";
    const first = await request(app)
      .post("/checkout")
      .set("Idempotency-Key", key)
      .send({ productId: "galaxy-s24-armor", quantity: 1 });

    const second = await request(app)
      .post("/checkout")
      .set("Idempotency-Key", key)
      .send({ productId: "galaxy-s24-armor", quantity: 1 });

    expect(first.status).toBe(201);
    expect(second.status).toBe(200);
    expect(second.body.orderId).toBe(first.body.orderId);
    expect(erp.processOrder).toHaveBeenCalledTimes(1);
  });
});

describe("Concurrency", () => {
  it("allows only one checkout when stock is 1", async () => {
    const { app, erp } = createTestApp();
    vi.spyOn(erp, "processOrder").mockResolvedValue({ success: true });

    const requests = Array.from({ length: 5 }, (_, i) =>
      request(app)
        .post("/checkout")
        .set("Idempotency-Key", `concurrent-key-${i}`)
        .send({ productId: "pixel-8-clear", quantity: 1 }),
    );

    const results = await Promise.all(requests);
    const successes = results.filter((r) => r.status === 201);
    const conflicts = results.filter((r) => r.status === 409);

    expect(successes).toHaveLength(1);
    expect(conflicts).toHaveLength(4);
    expect(conflicts[0].body.errorCode).toBe(ErrorCode.INSUFFICIENT_STOCK);
  });
});

describe("OrderService.validateCheckoutInput", () => {
  it("throws when body is null", () => {
    const { orderService } = createTestApp();

    expect(() => orderService.validateCheckoutInput(null)).toThrow(AppError);
    try {
      orderService.validateCheckoutInput(null);
    } catch (error) {
      expect(error).toMatchObject({
        statusCode: 400,
        errorCode: ErrorCode.VALIDATION_ERROR,
        message: "Payload inválido",
        details: [
          { field: "body", message: "Corpo da requisição deve ser um objeto JSON" },
        ],
      });
    }
  });

  it("throws when body is a string", () => {
    const { orderService } = createTestApp();

    expect(() => orderService.validateCheckoutInput("texto")).toThrow(AppError);
    try {
      orderService.validateCheckoutInput("texto");
    } catch (error) {
      expect(error).toMatchObject({
        statusCode: 400,
        errorCode: ErrorCode.VALIDATION_ERROR,
        message: "Payload inválido",
      });
    }
  });
});

describe("GET /orders/:id", () => {
  it("returns order status", async () => {
    const { app, erp } = createTestApp();
    vi.spyOn(erp, "processOrder").mockResolvedValue({ success: true });

    const checkout = await request(app)
      .post("/checkout")
      .set("Idempotency-Key", "key-order-status")
      .send({ productId: "xiaomi-13-sport", quantity: 1 });

    const res = await request(app).get(`/orders/${checkout.body.orderId}`);

    expect(res.status).toBe(200);
    expect(res.body.status).toBe("confirmed");
  });

  it("returns 404 for unknown order", async () => {
    const { app } = createTestApp();
    const res = await request(app).get("/orders/unknown-id");

    expect(res.status).toBe(404);
    expect(res.body.errorCode).toBe(ErrorCode.NOT_FOUND);
    expect(res.body.message).toBe("Pedido não encontrado");
  });
});

describe("AppError contract", () => {
  it("returns each ErrorCode via HTTP with expected shape", async () => {
    const { app, erp } = createTestApp();
    vi.spyOn(erp, "processOrder").mockResolvedValue({
      success: false,
      errorMessage: "timeout",
    });

    const cases = await Promise.all([
      request(app)
        .post("/checkout")
        .set("Idempotency-Key", "contract-validation")
        .send({ productId: "iphone-15-slim", quantity: 0 }),
      request(app)
        .post("/checkout")
        .send({ productId: "iphone-15-slim", quantity: 1 }),
      request(app)
        .post("/checkout")
        .set("Idempotency-Key", "contract-stock")
        .send({ productId: "pixel-8-clear", quantity: 5 }),
      request(app)
        .post("/checkout")
        .set("Idempotency-Key", "contract-erp")
        .send({ productId: "iphone-15-slim", quantity: 1 }),
      request(app).get("/orders/unknown-id"),
      request(app).get("/products/produto-inexistente"),
    ]);

    expect(cases[0].body.errorCode).toBe(ErrorCode.VALIDATION_ERROR);
    expect(cases[0].body.details).toBeDefined();

    expect(cases[1].body.errorCode).toBe(ErrorCode.IDEMPOTENCY_KEY_REQUIRED);
    expect(cases[1].body.message).toBeDefined();

    expect(cases[2].body.errorCode).toBe(ErrorCode.INSUFFICIENT_STOCK);
    expect(cases[2].body.availableStock).toBeDefined();

    expect(cases[3].body.errorCode).toBe(ErrorCode.ERP_UNAVAILABLE);
    expect(cases[3].body.retryable).toBe(true);

    expect(cases[4].body.errorCode).toBe(ErrorCode.NOT_FOUND);
    expect(cases[5].body.errorCode).toBe(ErrorCode.NOT_FOUND);
  });
});
