export type OrderStatus = "pending" | "confirmed" | "failed";

export interface Product {
  id: string;
  name: string;
  description: string;
  price: number;
  stock: number;
}

export interface Order {
  id: string;
  productId: string;
  quantity: number;
  status: OrderStatus;
  idempotencyKey: string;
  createdAt: string;
  updatedAt: string;
}

export interface CheckoutRequest {
  productId: string;
  quantity: number;
}

export interface IdempotencyRecord {
  statusCode: number;
  body: unknown;
  createdAt: number;
}

export interface CheckoutSuccessResponse {
  orderId: string;
  status: "confirmed";
  productId: string;
  quantity: number;
  message: string;
}

export interface OrderStatusResponse {
  orderId: string;
  status: OrderStatus;
  productId: string;
  quantity: number;
  createdAt: string;
  updatedAt: string;
}

export interface ApiErrorResponse {
  errorCode: string;
  message: string;
  details?: Array<{ field: string; message: string }>;
  availableStock?: number;
  retryable?: boolean;
  orderId?: string;
}
