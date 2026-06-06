# CaseCellShop

Mini-projeto fullstack do desafio técnico CaseCellShop: vitrine de capinhas com fluxo de checkout, controle de estoque, idempotência e simulação de ERP lento/instável.

## Pré-requisitos

- Node.js 20+ (testado com v22)
- npm 10+

## Como rodar

```bash
# Instalar dependências (na raiz do monorepo)
npm install

# Se o npm pedir aprovação de scripts do esbuild:
npm approve-scripts esbuild --yes

# Subir API (porta 3001) + front-end (porta 5173)
npm run dev
```

Acesse http://localhost:5173 no navegador.

### Variáveis de ambiente (opcionais)

| Variável | Padrão | Descrição |
|----------|--------|-----------|
| `PORT` | `3001` | Porta da API |
| `ERP_DELAY_MS` | `2000` | Delay base do ERP simulado (ms) |
| `ERP_FAIL_RATE` | `0.3` | Taxa de falha do ERP (0–1) |
| `VITE_API_URL` | `/api` | URL base da API no front-end |

Exemplo para ERP mais lento e instável:

```bash
ERP_DELAY_MS=4000 ERP_FAIL_RATE=0.5 npm run dev -w backend
```

```powershell
$env:ERP_DELAY_MS=4000; $env:ERP_FAIL_RATE=0.5; npm run dev -w backend
```

## Testes

```bash
npm test
```

Inclui testes de integração da API (validação, estoque, idempotência, concorrência) e testes de UI (loading, mensagens de erro/sucesso, retry).

## Arquitetura

```mermaid
sequenceDiagram
    participant UI as ReactFrontend
    participant API as ExpressAPI
    participant Store as InMemoryStore
    participant ERP as ErpSimulator

    UI->>API: GET /products
    API->>Store: listar produtos
    API-->>UI: produtos + estoque

    UI->>API: POST /checkout + Idempotency-Key
    API->>Store: reservar estoque (mutex por SKU)
    alt estoque insuficiente
        API-->>UI: 409 INSUFFICIENT_STOCK
    else ERP falha
        API->>ERP: processar
        ERP-->>API: erro/timeout
        API->>Store: liberar reserva
        API-->>UI: 503 ERP_UNAVAILABLE
    else sucesso
        ERP-->>API: confirmado
        API-->>UI: 201 + orderId
    end
```

## Endpoints

| Método | Rota | Descrição |
|--------|------|-----------|
| GET | `/products` | Lista produtos com estoque |
| GET | `/products/:id` | Detalhe de um produto |
| POST | `/checkout` | Cria pedido (header `Idempotency-Key` obrigatório) |
| GET | `/orders/:id` | Status do pedido |
| GET | `/health` | Health check |

## Decisões técnicas

- **Monorepo npm workspaces** com `backend` (Express + TypeScript) e `frontend` (React + Vite).
- **Dados em memória** para simplicidade; reiniciar o servidor reseta estoque e pedidos.
- **Reserva de estoque** com mutex por `productId` (`async-mutex`) para evitar overselling em concorrência.
- **Idempotência** via header `Idempotency-Key`; retries com a mesma key retornam a mesma resposta (HTTP 200).
- **ERP simulado** com delay e falha aleatória; em falha, a reserva de estoque é revertida.
- **Logs estruturados** em JSON para rastreabilidade básica.

## Limitações

- Sem persistência, autenticação ou pagamento real.
- Idempotência e estoque vivem apenas em memória (não sobrevivem a restart).
- ERP é mock local, não representa integração real.

## Próximos passos

- Banco próprio da loja (PostgreSQL) + cache Redis para vitrine.
- Fila assíncrona (SQS/RabbitMQ) para checkout com workers.
- Idempotência persistente e TTL configurável.
- Observabilidade: trace por pedido, métricas de falha do ERP.

## Documentação complementar

- [`RESPOSTAS.md`](RESPOSTAS.md) — respostas conceituais (Parte 1.A)
