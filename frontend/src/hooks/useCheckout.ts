import { useCallback, useRef, useState } from "react";
import { checkout, type ApiError, type CheckoutSuccess } from "../api/client";

export type CheckoutStatus = "idle" | "loading" | "success" | "error";

export function useCheckout(onSuccess?: () => void) {
  const [status, setStatus] = useState<CheckoutStatus>("idle");
  const [successData, setSuccessData] = useState<CheckoutSuccess | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const idempotencyKeyRef = useRef<string | null>(null);

  const resetMessages = useCallback(() => {
    setSuccessData(null);
    setError(null);
    setStatus("idle");
  }, []);

  const startNewAttempt = useCallback(() => {
    idempotencyKeyRef.current = crypto.randomUUID();
    resetMessages();
  }, [resetMessages]);

  const submitCheckout = useCallback(
    async (productId: string, quantity: number, isRetry = false) => {
      if (!isRetry || !idempotencyKeyRef.current) {
        idempotencyKeyRef.current = crypto.randomUUID();
      }

      setStatus("loading");
      setError(null);
      setSuccessData(null);

      const result = await checkout(
        productId,
        quantity,
        idempotencyKeyRef.current,
      );

      if (result.ok) {
        setStatus("success");
        setSuccessData(result.data);
        idempotencyKeyRef.current = null;
        onSuccess?.();
        return;
      }

      setStatus("error");
      setError(result.error);
    },
    [onSuccess],
  );

  return {
    status,
    successData,
    error,
    isLoading: status === "loading",
    submitCheckout,
    startNewAttempt,
    resetMessages,
  };
}
