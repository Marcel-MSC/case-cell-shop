import { v4 as uuidv4 } from "uuid";
import { AppError, ErrorCode } from "../errors/AppError.js";
import { logger } from "../logger.js";
import type { InMemoryStore } from "../store/InMemoryStore.js";
import type {
  CheckoutRequest,
  CheckoutSuccessResponse,
  OrderStatusResponse,
} from "../types/index.js";
import { ErpSimulator } from "./erpSimulator.js";

const IDEMPOTENCY_TTL_MS = 24 * 60 * 60 * 1000;

export class OrderService {
  constructor(
    private readonly store: InMemoryStore,
    private readonly erp: ErpSimulator,
  ) {}

  validateCheckoutInput(body: unknown): CheckoutRequest {
    const details: Array<{ field: string; message: string }> = [];

    if (!body || typeof body !== "object") {
      throw new AppError(
        400,
        ErrorCode.VALIDATION_ERROR,
        "Payload inválido",
        [{ field: "body", message: "Corpo da requisição deve ser um objeto JSON" }],
      );
    }

    const { productId, quantity } = body as Record<string, unknown>;

    if (typeof productId !== "string" || productId.trim() === "") {
      details.push({ field: "productId", message: "productId é obrigatório" });
    }

    if (typeof quantity !== "number" || !Number.isInteger(quantity)) {
      details.push({
        field: "quantity",
        message: "Quantidade deve ser um número inteiro",
      });
    } else if (quantity <= 0) {
      details.push({
        field: "quantity",
        message: "Quantidade deve ser maior que zero",
      });
    } else if (quantity > 10) {
      details.push({
        field: "quantity",
        message: "Quantidade máxima permitida é 10 por pedido",
      });
    }

    if (details.length > 0) {
      throw new AppError(
        400,
        ErrorCode.VALIDATION_ERROR,
        "Dados de checkout inválidos",
        details,
      );
    }

    const product = this.store.getProduct(productId as string);
    if (!product) {
      throw new AppError(
        400,
        ErrorCode.VALIDATION_ERROR,
        "Produto não encontrado",
        [{ field: "productId", message: "Produto informado não existe" }],
      );
    }

    return { productId: productId as string, quantity: quantity as number };
  }

  validateIdempotencyKey(key: string | undefined): string {
    if (!key || key.trim() === "") {
      throw new AppError(
        400,
        ErrorCode.IDEMPOTENCY_KEY_REQUIRED,
        "Header Idempotency-Key é obrigatório",
      );
    }
    return key.trim();
  }

  getCachedIdempotencyResponse(key: string): {
    statusCode: number;
    body: unknown;
  } | null {
    const record = this.store.getIdempotencyRecord(key);
    if (!record) return null;

    if (Date.now() - record.createdAt > IDEMPOTENCY_TTL_MS) {
      return null;
    }

    return { statusCode: record.statusCode, body: record.body };
  }

  cacheIdempotencyResponse(
    key: string,
    statusCode: number,
    body: unknown,
  ): void {
    this.store.saveIdempotencyRecord(key, {
      statusCode,
      body,
      createdAt: Date.now(),
    });
  }

  async checkout(
    input: CheckoutRequest,
    idempotencyKey: string,
  ): Promise<{ statusCode: number; body: CheckoutSuccessResponse }> {
    const cached = this.getCachedIdempotencyResponse(idempotencyKey);
    if (cached) {
      logger.info("Returning cached idempotent response", { idempotencyKey });
      const statusCode =
        cached.statusCode === 201 ? 200 : cached.statusCode;
      return {
        statusCode,
        body: cached.body as CheckoutSuccessResponse,
      };
    }

    const mutex = this.store.getProductMutex(input.productId);
    return mutex.runExclusive(async () => {
      const cachedInsideLock = this.getCachedIdempotencyResponse(idempotencyKey);
      if (cachedInsideLock) {
        const statusCode =
          cachedInsideLock.statusCode === 201 ? 200 : cachedInsideLock.statusCode;
        return {
          statusCode,
          body: cachedInsideLock.body as CheckoutSuccessResponse,
        };
      }

      const product = this.store.getProduct(input.productId);
      if (!product || product.stock < input.quantity) {
        const availableStock = product?.stock ?? 0;
        throw new AppError(
          409,
          ErrorCode.INSUFFICIENT_STOCK,
          `Estoque insuficiente. Disponível: ${availableStock} unidade(s).`,
          undefined,
          { availableStock },
        );
      }

      const orderId = uuidv4();
      const now = new Date().toISOString();

      this.store.saveOrder({
        id: orderId,
        productId: input.productId,
        quantity: input.quantity,
        status: "pending",
        idempotencyKey,
        createdAt: now,
        updatedAt: now,
      });

      this.store.reserveStock(input.productId, input.quantity);
      logger.info("Stock reserved", {
        orderId,
        productId: input.productId,
        quantity: input.quantity,
      });

      const erpResult = await this.erp.processOrder(orderId);

      if (!erpResult.success) {
        this.store.releaseStock(input.productId, input.quantity);
        this.store.updateOrder(orderId, { status: "failed" });

        const error = new AppError(
          503,
          ErrorCode.ERP_UNAVAILABLE,
          "Não foi possível processar seu pedido agora. Tente novamente em instantes.",
          undefined,
          { retryable: true, orderId },
        );

        this.cacheIdempotencyResponse(idempotencyKey, 503, error.toJSON());
        throw error;
      }

      this.store.updateOrder(orderId, { status: "confirmed" });

      const response: CheckoutSuccessResponse = {
        orderId,
        status: "confirmed",
        productId: input.productId,
        quantity: input.quantity,
        message: "Pedido confirmado com sucesso!",
      };

      this.cacheIdempotencyResponse(idempotencyKey, 201, response);
      logger.info("Checkout completed", { orderId, idempotencyKey });

      return { statusCode: 201, body: response };
    });
  }

  getOrderStatus(orderId: string): OrderStatusResponse {
    const order = this.store.getOrder(orderId);
    if (!order) {
      throw new AppError(
        404,
        ErrorCode.NOT_FOUND,
        "Pedido não encontrado",
      );
    }

    return {
      orderId: order.id,
      status: order.status,
      productId: order.productId,
      quantity: order.quantity,
      createdAt: order.createdAt,
      updatedAt: order.updatedAt,
    };
  }
}
