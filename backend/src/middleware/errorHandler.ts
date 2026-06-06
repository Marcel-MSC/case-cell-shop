import type { Request, Response, NextFunction } from "express";
import { AppError } from "../errors/AppError.js";
import { logger } from "../logger.js";

export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction,
): void {
  if (err instanceof AppError) {
    logger.warn("Application error", {
      errorCode: err.errorCode,
      statusCode: err.statusCode,
      message: err.message,
    });
    res.status(err.statusCode).json(err.toJSON());
    return;
  }

  logger.error("Unexpected error", {
    message: err instanceof Error ? err.message : "Unknown error",
  });
  res.status(500).json({
    errorCode: "INTERNAL_ERROR",
    message: "Erro interno do servidor",
  });
}
