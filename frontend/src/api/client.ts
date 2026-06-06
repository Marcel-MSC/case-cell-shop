export interface Product {
  id: string;
  name: string;
  description: string;
  price: number;
  stock: number;
}

export interface CheckoutSuccess {
  orderId: string;
  status: "confirmed";
  productId: string;
  quantity: number;
  message: string;
}

export interface ApiError {
  errorCode: string;
  message: string;
  details?: Array<{ field: string; message: string }>;
  availableStock?: number;
  retryable?: boolean;
  orderId?: string;
}

export type CheckoutResult =
  | { ok: true; data: CheckoutSuccess }
  | { ok: false; error: ApiError; status: number };

const API_BASE = import.meta.env.VITE_API_URL ?? "/api";

async function parseJson<T>(response: Response): Promise<T> {
  return response.json() as Promise<T>;
}

export async function fetchProducts(): Promise<Product[]> {
  const response = await fetch(`${API_BASE}/products`);
  if (!response.ok) {
    throw new Error("Falha ao carregar produtos");
  }
  const data = await parseJson<{ products: Product[] }>(response);
  return data.products;
}

export async function checkout(
  productId: string,
  quantity: number,
  idempotencyKey: string,
): Promise<CheckoutResult> {
  const response = await fetch(`${API_BASE}/checkout`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Idempotency-Key": idempotencyKey,
    },
    body: JSON.stringify({ productId, quantity }),
  });

  if (response.ok) {
    const data = await parseJson<CheckoutSuccess>(response);
    return { ok: true, data };
  }

  const error = await parseJson<ApiError>(response);
  return { ok: false, error, status: response.status };
}
