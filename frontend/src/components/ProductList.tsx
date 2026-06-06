import type { Product } from "../api/client";

interface ProductListProps {
  products: Product[];
  selectedId: string | null;
  onSelect: (productId: string) => void;
}

export function ProductList({
  products,
  selectedId,
  onSelect,
}: ProductListProps) {
  return (
    <section className="product-list">
      <h2>Capinhas disponíveis</h2>
      <div className="product-grid">
        {products.map((product) => (
          <button
            key={product.id}
            type="button"
            className={`product-card ${selectedId === product.id ? "selected" : ""}`}
            onClick={() => onSelect(product.id)}
          >
            <h3>{product.name}</h3>
            <p>{product.description}</p>
            <p className="price">R$ {product.price.toFixed(2)}</p>
            <p className="stock">
              {product.stock > 0
                ? `${product.stock} em estoque`
                : "Sem estoque"}
            </p>
          </button>
        ))}
      </div>
    </section>
  );
}
