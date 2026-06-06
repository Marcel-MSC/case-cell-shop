import { useCallback, useEffect, useState } from "react";
import { fetchProducts, type Product } from "./api/client";
import { CheckoutPanel } from "./components/CheckoutPanel";
import { ProductList } from "./components/ProductList";
import { useCheckout } from "./hooks/useCheckout";
import "./App.css";

export default function App() {
  const [products, setProducts] = useState<Product[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [quantity, setQuantity] = useState(1);
  const [loadError, setLoadError] = useState<string | null>(null);

  const reloadProducts = useCallback(async () => {
    try {
      const data = await fetchProducts();
      setProducts(data);
      setLoadError(null);
    } catch {
      setLoadError("Não foi possível carregar os produtos.");
    }
  }, []);

  const {
    status,
    successData,
    error,
    isLoading,
    submitCheckout,
    startNewAttempt,
  } = useCheckout(reloadProducts);

  useEffect(() => {
    reloadProducts();
  }, [reloadProducts]);

  const selectedProduct =
    products.find((p) => p.id === selectedId) ?? null;

  const handleSelect = (productId: string) => {
    setSelectedId(productId);
    setQuantity(1);
    startNewAttempt();
  };

  const handleSubmit = () => {
    if (!selectedId) return;
    submitCheckout(selectedId, quantity);
  };

  const handleRetry = () => {
    if (!selectedId) return;
    submitCheckout(selectedId, quantity, true);
  };

  return (
    <div className="app">
      <header>
        <h1>CaseCellShop</h1>
        <p>Capinhas para celular — checkout simplificado</p>
      </header>

      {
        loadError && (
          <div className="status error" role="alert">
            {loadError}
          </div>
        )
      }


      {!loadError && (
        <main className="layout">
          <ProductList
            products={products}
            selectedId={selectedId}
            onSelect={handleSelect}
          />
          <CheckoutPanel
            product={selectedProduct}
            quantity={quantity}
            onQuantityChange={setQuantity}
            onSubmit={handleSubmit}
            onRetry={handleRetry}
            isLoading={isLoading}
            status={status}
            successData={successData}
            error={error}
          />
        </main>
      )}
    </div>
  );
}
