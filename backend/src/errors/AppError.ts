export enum ErrorCode {
  VALIDATION_ERROR = "VALIDATION_ERROR",
  INSUFFICIENT_STOCK = "INSUFFICIENT_STOCK",
  ERP_UNAVAILABLE = "ERP_UNAVAILABLE",
  NOT_FOUND = "NOT_FOUND",
  IDEMPOTENCY_KEY_REQUIRED = "IDEMPOTENCY_KEY_REQUIRED",
}

export class AppError extends Error {
  constructor(
    public readonly statusCode: number,
    public readonly errorCode: ErrorCode,
    message: string,
    public readonly details?: Array<{ field: string; message: string }>,
    public readonly extra?: {
      availableStock?: number;
      retryable?: boolean;
      orderId?: string;
    },
  ) {
    super(message);
    this.name = "AppError";
  }

  toJSON() {
    return {
      errorCode: this.errorCode,
      message: this.message,
      ...(this.details ? { details: this.details } : {}),
      ...(this.extra?.availableStock !== undefined
        ? { availableStock: this.extra.availableStock }
        : {}),
      ...(this.extra?.retryable !== undefined
        ? { retryable: this.extra.retryable }
        : {}),
      ...(this.extra?.orderId ? { orderId: this.extra.orderId } : {}),
    };
  }
}
