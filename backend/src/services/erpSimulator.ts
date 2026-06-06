import { logger } from "../logger.js";

export interface ErpProcessResult {
  success: boolean;
  errorMessage?: string;
}

export class ErpSimulator {
  constructor(
    private readonly delayMs: number = Number(process.env.ERP_DELAY_MS ?? 2000),
    private readonly failRate: number = Number(process.env.ERP_FAIL_RATE ?? 0.3),
  ) {}

  async processOrder(orderId: string): Promise<ErpProcessResult> {
    const actualDelay = this.delayMs + Math.floor(Math.random() * 1000);
    logger.info("ERP processing started", { orderId, delayMs: actualDelay });

    await new Promise((resolve) => setTimeout(resolve, actualDelay));

    const shouldFail = Math.random() < this.failRate;
    if (shouldFail) {
      logger.warn("ERP processing failed", { orderId });
      return {
        success: false,
        errorMessage: "ERP timeout or temporary failure",
      };
    }

    logger.info("ERP processing completed", { orderId });
    return { success: true };
  }
}

export const erpSimulator = new ErpSimulator();
