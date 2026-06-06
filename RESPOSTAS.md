# CaseCellShop — Respostas Conceituais (Parte 1.A)

## Pergunta 1 — Diagnóstico e trade-offs

### 01 | Performance da vitrine

**Causa provável:** A loja consulta o ERP de forma síncrona a cada pageview. O ERP é monolito compartilhado (estoque, financeiro, contábil), provavelmente sobrecarregado e sem cache na borda. Cada requisição atravessa rede interna + query pesada no MySQL.

**Impacto:** Cliente abandona antes de ver produtos; queda de conversão; piora percepção da marca; ERP recebe tráfego desnecessário de leitura.

**Caminhos possíveis:**

| Caminho | Trade-offs |
|---------|------------|
| Cache (Redis/CDN) de catálogo com TTL curto | Rápido de implementar; risco de preço/estoque desatualizado no cache |
| Banco de leitura próprio da loja + sync assíncrona do ERP | Consistência eventual controlada; exige pipeline de sincronização |
| BFF com agregação e paginação | Reduz round-trips; ainda depende de fonte lenta se não houver cache |

**Priorização:** Cache + BFF na vitrine primeiro — maior ganho imediato com risco baixo, sem alterar o ERP.

---

### 02 | Consistência de estoque

**Causa provável:** Leitura de estoque sem reserva atômica; janela entre "consultar estoque" e "confirmar pedido" permite overselling; possível cache de estoque stale.

**Impacto:** Venda de produto inexistente; cancelamentos; insatisfação; custo operacional de estorno.

**Caminhos possíveis:**

| Caminho | Trade-offs |
|---------|------------|
| Reserva pessimista no checkout (decremento atômico) | Evita overselling; estoque "preso" se checkout abandonado — precisa TTL |
| Fila + processamento serial por SKU | Forte consistência; latência maior |
| Sync em tempo real ERP ↔ loja | Estoque sempre atualizado na leitura; ERP continua gargalo no write |

**Priorização:** Reserva atômica na loja com TTL — implementável sem reescrever ERP, alinhado ao mini-projeto.

---

### 03 | Resiliência do checkout

**Causa provável:** Checkout síncrono aguardando faturamento no ERP; timeout HTTP corta a operação enquanto o ERP pode processar ou não; cliente não sabe se pedido foi criado.

**Impacto:** Perda de venda; duplicidade se cliente tenta de novo; suporte sobrecarregado.

**Caminhos possíveis:**

| Caminho | Trade-offs |
|---------|------------|
| Checkout assíncrono (202 + polling/webhook) | Cliente não bloqueia; UX exige feedback de "processando" |
| Idempotency-Key + retry seguro | Evita pedido duplicado; exige storage de chaves |
| Circuit breaker + fila de retry para ERP | Resiliência alta; complexidade operacional |

**Priorização:** Idempotência + resposta assíncrona ou retry com mesma key — reduz perda e duplicidade rapidamente.

---

## Pergunta 2 — Arquitetura alvo incremental

```mermaid
flowchart TB
    subgraph client [Cliente]
        Browser[Loja Virtual React]
    end

    subgraph shop [Camada Loja]
        BFF[API BFF / Loja]
        Cache[(Redis Cache)]
        ShopDB[(PostgreSQL Loja)]
        Queue[Fila Checkout]
        Worker[Worker ERP Sync]
    end

    subgraph erp_side [ERP]
        ERP[ERP Monolito]
        ERPMySQL[(MySQL ERP - read only)]
    end

    Browser --> BFF
    BFF --> Cache
    BFF --> ShopDB
    BFF --> Queue
    Queue --> Worker
    Worker --> ERP
    Worker --> ShopDB
    ShopDB -. sync produtos/estoque .-> ERPMySQL
```

### Fluxo de dados

- **Produtos:** Job periódico lê ERP (read replica) → grava em `ShopDB` → cache Redis para vitrine.
- **Estoque:** Reserva na `ShopDB` no checkout; sync incremental reconcilia divergências.
- **Checkout:** BFF reserva estoque → enfileira pedido → Worker chama ERP → confirma ou libera reserva.

### Plano 30–90 dias

| Fase | Prazo | Entregas |
|------|-------|----------|
| Fase 1 | 0–30 dias | BFF, cache vitrine, reserva de estoque, idempotência |
| Fase 2 | 30–60 dias | Fila + worker checkout, endpoint status pedido, observabilidade |
| Fase 3 | 60–90 dias | Sync bidirecional estoque, reconciliação batch, circuit breaker ERP |

---

## Pergunta 3 — Estoque, concorrência e idempotência

### Evitar venda duplicada

Mutex/lock por `productId` + decremento atômico de estoque **antes** de chamar o ERP. Apenas quem passa na verificação reserva unidades.

### Reserva de estoque

- **Criada:** no início do `POST /checkout`, após validação e dentro do lock.
- **Confirmada:** quando ERP retorna sucesso.
- **Liberada:** quando ERP falha ou pedido expira (TTL, ex.: 15 min em produção).
- **Expira:** job periódico libera reservas `pending` antigas.

### Retry, timeout e duplo clique

- Front-end desabilita botão durante loading.
- Header `Idempotency-Key` (UUID) gerado por tentativa; **retry manual reutiliza a mesma key**.
- Timeout HTTP não implica falha de negócio — cliente consulta `GET /orders/:id` ou retry idempotente.

### Idempotência

Servidor armazena `(idempotencyKey → resposta)` por 24h. Requisição repetida retorna mesma resposta (HTTP 200) sem reprocessar estoque/ERP.

### Reconciliação loja ↔ ERP

- Job noturno compara estoque ERP vs loja.
- Divergências geradas por falha parcial entram em fila de correção manual ou auto-ajuste conservador (nunca aumentar estoque vendável sem confirmação ERP).

---

## Pergunta 4 — Contrato de API (POST /checkout)

### Request

```http
POST /checkout
Content-Type: application/json
Idempotency-Key: <uuid>

{
  "productId": "iphone-15-slim",
  "quantity": 2
}
```

### Respostas

| HTTP | errorCode | Quando | Body exemplo |
|------|-----------|--------|--------------|
| 201 | — | Sucesso (primeira vez) | `{ "orderId", "status": "confirmed", "productId", "quantity", "message" }` |
| 200 | — | Retry idempotente (mesma key) | Mesmo body de sucesso |
| 400 | `VALIDATION_ERROR` | Payload inválido | `{ "errorCode", "message", "details": [{ "field", "message" }] }` |
| 400 | `IDEMPOTENCY_KEY_REQUIRED` | Header ausente | `{ "errorCode", "message" }` |
| 409 | `INSUFFICIENT_STOCK` | Estoque insuficiente | `{ "errorCode", "message", "availableStock" }` |
| 503 | `ERP_UNAVAILABLE` | ERP lento/falhou | `{ "errorCode", "message", "retryable": true, "orderId" }` |

### Reação do front-end

| errorCode | Comportamento UI |
|-----------|------------------|
| Sucesso | Banner verde + orderId; recarrega estoque |
| `VALIDATION_ERROR` | Destaca campo quantidade; exibe detalhes |
| `INSUFFICIENT_STOCK` | Mensagem + estoque disponível |
| `ERP_UNAVAILABLE` | Mensagem amigável + botão "Tentar novamente" (mesma idempotency key) |
| Duplo clique | Botão desabilitado + loading |

---

## Pergunta 5 — Testes e estratégia de validação

### Automatizado agora

| Camada | O quê |
|--------|-------|
| Back-end unit/integration | Validação, estoque insuficiente, ERP failure, idempotência, concorrência (Vitest + supertest) |
| Front-end | Render produtos, loading, mensagens por errorCode, retry preservando estado (RTL) |

### Próximo passo (documentado)

- Testes E2E (Playwright) fluxo completo browser → API.
- Testes de contrato (Pact) front ↔ back.
- Testes de carga na reserva de estoque.
- Chaos testing no simulador ERP (taxa de falha variável).

---

## Pergunta 6 — Uso de IA no desenvolvimento

### Tipos de prompt usados

- Análise de requisitos e plano de arquitetura.
- Geração de boilerplate (monorepo, rotas, componentes).
- Rascunho de testes e documentação conceitual.

### Delegado vs. não delegado

| Delegado | Não delegado (revisão humana) |
|----------|-------------------------------|
| Scaffold, componentes UI, testes base | Lógica de concorrência e idempotência |
| README e respostas conceituais | Contrato de erros e comportamento de retry |
| | Execução e validação (`npm test`, teste manual) |

### Verificação

- Rodar testes automatizados.
- Testar manualmente cenários de falha ERP e estoque = 1.
- Revisar se respostas conceituais refletem o código.
