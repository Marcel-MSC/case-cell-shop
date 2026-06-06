import type { Product } from "../api/client";
import type { ApiError, CheckoutSuccess } from "../api/client";
import type { CheckoutStatus } from "../hooks/useCheckout";
import { StatusMessage } from "./StatusMessage";

interface CheckoutPanelProps {
  product: Product | null;
  quantity: number;
  onQuantityChange: (quantity: number) => void;
  onSubmit: () => void;
  onRetry: () => void;
  isLoading: boolean;
  status: CheckoutStatus;
  successData: CheckoutSuccess | null;
  error: ApiError | null;
}

export function CheckoutPanel({
  product,
  quantity,
  onQuantityChange,
  onSubmit,
  onRetry,
  isLoading,
  status,
  successData,
  error,
}: CheckoutPanelProps) {
  const hasValidationError = error?.errorCode === "VALIDATION_ERROR";

  return (
    <section className="checkout-panel">
      <h2>Finalizar compra</h2>
      {!product ? (
        <p className="hint">Selecione um produto para continuar.</p>
      ) : (
        <>
          <p>
            <strong>{product.name}</strong> — R$ {product.price.toFixed(2)}
          </p>
          <label htmlFor="quantity">Quantidade</label>
          <input
            id="quantity"
            type="number"
            
            value={quantity}
            disabled={isLoading}
            className={hasValidationError ? "input-error" : ""}
            onChange={(e) => onQuantityChange(Number(e.target.value))}
          />
          <button
            type="button"
            className="checkout-btn"
            disabled={!product || isLoading || product.stock === 0}
            onClick={onSubmit}
          >
            {isLoading ? "Processando..." : "Finalizar compra"}
          </button>
          {isLoading && (
            <p className="loading-hint" role="status">
              Aguardando confirmação do pedido...
            </p>
          )}
          <StatusMessage
            status={status}
            successData={successData}
            error={error}
            onRetry={onRetry}
          />
        </>
      )}
    </section>
  );
}
