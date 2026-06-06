import type { ApiError, CheckoutSuccess } from "../api/client";
import type { CheckoutStatus } from "../hooks/useCheckout";

interface StatusMessageProps {
  status: CheckoutStatus;
  successData: CheckoutSuccess | null;
  error: ApiError | null;
  onRetry?: () => void;
}

export function StatusMessage({
  status,
  successData,
  error,
  onRetry,
}: StatusMessageProps) {
  if (status === "success" && successData) {
    return (
      <div className="status success" role="status">
        <strong>{successData.message}</strong>
        <p>Pedido #{successData.orderId}</p>
      </div>
    );
  }

  if (status === "error" && error) {
    return (
      <div className="status error" role="alert">
        <strong>{error.message}</strong>
        {error.errorCode === "INSUFFICIENT_STOCK" &&
          error.availableStock !== undefined && (
            <p>Estoque disponível: {error.availableStock}</p>
          )}
        {error.errorCode === "VALIDATION_ERROR" && error.details && (
          <ul>
            {error.details.map((d) => (
              <li key={d.field}>{d.message}</li>
            ))}
          </ul>
        )}
        {error.retryable && onRetry && (
          <button type="button" className="retry-btn" onClick={onRetry}>
            Tentar novamente
          </button>
        )}
      </div>
    );
  }

  return null;
}
