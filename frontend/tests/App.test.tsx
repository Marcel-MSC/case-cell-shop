import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import App from "../src/App";
import * as api from "../src/api/client";
import React from "react";

const mockProducts = [
  {
    id: "iphone-15-slim",
    name: "Capinha Slim iPhone 15",
    description: "Proteção fina",
    price: 49.9,
    stock: 25,
  },
  {
    id: "pixel-8-clear",
    name: "Capinha Clear Pixel 8",
    description: "Transparente",
    price: 44.9,
    stock: 1,
  },
];

describe("App", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(api, "fetchProducts").mockResolvedValue(mockProducts);
  });

  it("renders products", async () => {
    render(<App />);

    expect(await screen.findByText("Capinha Slim iPhone 15")).toBeInTheDocument();
    expect(screen.getByText("Capinha Clear Pixel 8")).toBeInTheDocument();
  });

  it("disables checkout button during loading", async () => {
    vi.spyOn(api, "checkout").mockImplementation(
      () =>
        new Promise(() => {
          /* pending */
        }),
    );

    const user = userEvent.setup();
    render(<App />);

    await screen.findByText("Capinha Slim iPhone 15");
    await user.click(screen.getByText("Capinha Slim iPhone 15"));
    await user.click(screen.getByRole("button", { name: "Finalizar compra" }));

    expect(screen.getByRole("button", { name: "Processando..." })).toBeDisabled();
    expect(screen.getByText("Aguardando confirmação do pedido...")).toBeInTheDocument();
  });

  it("shows success message", async () => {
    vi.spyOn(api, "checkout").mockResolvedValue({
      ok: true,
      data: {
        orderId: "order-123",
        status: "confirmed",
        productId: "iphone-15-slim",
        quantity: 1,
        message: "Pedido confirmado com sucesso!",
      },
    });

    const user = userEvent.setup();
    render(<App />);

    await screen.findByText("Capinha Slim iPhone 15");
    await user.click(screen.getByText("Capinha Slim iPhone 15"));
    await user.click(screen.getByRole("button", { name: "Finalizar compra" }));

    expect(await screen.findByText("Pedido confirmado com sucesso!")).toBeInTheDocument();
    expect(screen.getByText(/order-123/)).toBeInTheDocument();
  });

  it("shows validation error details", async () => {
    vi.spyOn(api, "checkout").mockResolvedValue({
      ok: false,
      status: 400,
      error: {
        errorCode: "VALIDATION_ERROR",
        message: "Dados de checkout inválidos",
        details: [
          { field: "quantity", message: "Quantidade deve ser maior que zero" },
        ],
      },
    });

    const user = userEvent.setup();
    render(<App />);

    await screen.findByText("Capinha Slim iPhone 15");
    await user.click(screen.getByText("Capinha Slim iPhone 15"));
    await user.click(screen.getByRole("button", { name: "Finalizar compra" }));

    expect(await screen.findByText("Dados de checkout inválidos")).toBeInTheDocument();
    expect(
      screen.getByText("Quantidade deve ser maior que zero"),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("Quantidade")).toHaveClass("input-error");
  });

  it("shows insufficient stock message", async () => {
    vi.spyOn(api, "checkout").mockResolvedValue({
      ok: false,
      status: 409,
      error: {
        errorCode: "INSUFFICIENT_STOCK",
        message: "Estoque insuficiente. Disponível: 1 unidade(s).",
        availableStock: 1,
      },
    });

    const user = userEvent.setup();
    render(<App />);

    await screen.findByText("Capinha Slim iPhone 15");
    await user.click(screen.getByText("Capinha Slim iPhone 15"));
    await user.click(screen.getByRole("button", { name: "Finalizar compra" }));

    expect(await screen.findByText(/Estoque insuficiente/)).toBeInTheDocument();
    expect(screen.getByText("Estoque disponível: 1")).toBeInTheDocument();
  });

  it("shows ERP error with retry and preserves state", async () => {
    vi.spyOn(api, "checkout")
      .mockResolvedValueOnce({
        ok: false,
        status: 503,
        error: {
          errorCode: "ERP_UNAVAILABLE",
          message: "Não foi possível processar seu pedido agora.",
          retryable: true,
        },
      })
      .mockResolvedValueOnce({
        ok: true,
        data: {
          orderId: "order-retry",
          status: "confirmed",
          productId: "iphone-15-slim",
          quantity: 2,
          message: "Pedido confirmado com sucesso!",
        },
      });

    const user = userEvent.setup();
    render(<App />);

    await screen.findByText("Capinha Slim iPhone 15");
    await user.click(screen.getByText("Capinha Slim iPhone 15"));

    const quantityInput = screen.getByLabelText("Quantidade");
    await user.clear(quantityInput);
    await user.type(quantityInput, "2");

    await user.click(screen.getByRole("button", { name: "Finalizar compra" }));

    expect(
      await screen.findByText("Não foi possível processar seu pedido agora."),
    ).toBeInTheDocument();

    expect(quantityInput).toHaveValue(2);

    await user.click(screen.getByRole("button", { name: "Tentar novamente" }));

    await waitFor(() => {
      expect(screen.getByText("Pedido confirmado com sucesso!")).toBeInTheDocument();
    });
  });
});
