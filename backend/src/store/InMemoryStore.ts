import { Mutex } from "async-mutex";
import type {
  IdempotencyRecord,
  Order,
  Product,
} from "../types/index.js";

const SEED_PRODUCTS: Product[] = [
  {
    id: "iphone-15-slim",
    name: "Capinha Slim iPhone 15",
    description: "Proteção fina com acabamento fosco",
    price: 49.9,
    stock: 25,
  },
  {
    id: "galaxy-s24-armor",
    name: "Capinha Armor Galaxy S24",
    description: "Proteção reforçada nas quinas",
    price: 59.9,
    stock: 12,
  },
  {
    id: "pixel-8-clear",
    name: "Capinha Clear Pixel 8",
    description: "Transparente anti-amarelamento",
    price: 44.9,
    stock: 1,
  },
  {
    id: "iphone-14-leather",
    name: "Capinha Leather iPhone 14",
    description: "Textura couro sintético premium",
    price: 69.9,
    stock: 8,
  },
  {
    id: "xiaomi-13-sport",
    name: "Capinha Sport Xiaomi 13",
    description: "Antiderrapante para uso diário",
    price: 39.9,
    stock: 30,
  },
];

export class InMemoryStore {
  private products = new Map<string, Product>();
  private orders = new Map<string, Order>();
  private idempotencyRecords = new Map<string, IdempotencyRecord>();
  private productMutexes = new Map<string, Mutex>();

  constructor(seedProducts: Product[] = SEED_PRODUCTS) {
    for (const product of seedProducts) {
      this.products.set(product.id, { ...product });
      this.productMutexes.set(product.id, new Mutex());
    }
  }

  getProducts(): Product[] {
    return Array.from(this.products.values()).map((p) => ({ ...p }));
  }

  getProduct(productId: string): Product | undefined {
    const product = this.products.get(productId);
    return product ? { ...product } : undefined;
  }

  getProductMutex(productId: string): Mutex {
    let mutex = this.productMutexes.get(productId);
    if (!mutex) {
      mutex = new Mutex();
      this.productMutexes.set(productId, mutex);
    }
    return mutex;
  }

  reserveStock(productId: string, quantity: number): number | null {
    const product = this.products.get(productId);
    if (!product || product.stock < quantity) {
      return product?.stock ?? 0;
    }
    product.stock -= quantity;
    return product.stock;
  }

  releaseStock(productId: string, quantity: number): void {
    const product = this.products.get(productId);
    if (product) {
      product.stock += quantity;
    }
  }

  saveOrder(order: Order): void {
    this.orders.set(order.id, { ...order });
  }

  getOrder(orderId: string): Order | undefined {
    const order = this.orders.get(orderId);
    return order ? { ...order } : undefined;
  }

  updateOrder(orderId: string, updates: Partial<Order>): Order | undefined {
    const order = this.orders.get(orderId);
    if (!order) return undefined;
    const updated = { ...order, ...updates, updatedAt: new Date().toISOString() };
    this.orders.set(orderId, updated);
    return { ...updated };
  }

  getIdempotencyRecord(key: string): IdempotencyRecord | undefined {
    return this.idempotencyRecords.get(key);
  }

  saveIdempotencyRecord(key: string, record: IdempotencyRecord): void {
    this.idempotencyRecords.set(key, record);
  }

  reset(seedProducts: Product[] = SEED_PRODUCTS): void {
    this.products.clear();
    this.orders.clear();
    this.idempotencyRecords.clear();
    this.productMutexes.clear();
    for (const product of seedProducts) {
      this.products.set(product.id, { ...product });
      this.productMutexes.set(product.id, new Mutex());
    }
  }
}

export const store = new InMemoryStore();

export { SEED_PRODUCTS };
