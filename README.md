# 🛒 NexStore — E-commerce Full Stack com Painel Administrativo

Loja virtual de produtos de tecnologia com área do cliente e painel administrativo. O projeto cobre o fluxo completo de uma compra (catálogo, carrinho, checkout em etapas e acompanhamento do pedido) e a gestão da loja por um administrador (produtos, usuários e pedidos).

> O pagamento é **simulado**: não há integração com gateway. Veja [Limitações e próximos passos](#-limitações-e-próximos-passos).

<!--
SCREENSHOTS: salve as imagens em docs/screenshots/ e remova as marcas de comentário.

## 📸 Telas

| Home | Produto | Checkout |
|---|---|---|
| ![Home](docs/screenshots/home.png) | ![Produto](docs/screenshots/produto.png) | ![Checkout](docs/screenshots/checkout.png) |

| Dashboard: pedidos | Dashboard: produtos | Detalhe do pedido |
|---|---|---|
| ![Pedidos](docs/screenshots/dashboard-pedidos.png) | ![Produtos](docs/screenshots/dashboard-produtos.png) | ![Detalhe](docs/screenshots/modal-pedido.png) |
-->

---

## ✨ Funcionalidades

### Cliente
- Página inicial com departamentos e produtos em destaque
- Busca e listagem de produtos, com filtro por categoria
- Página de detalhes do produto
- Carrinho de compras
- Checkout em etapas: identificação (endereço e tipo de entrega), pagamento e confirmação
- Meus pedidos e detalhe de cada pedido, com status de pagamento e de entrega
- Cadastro, login e perfil, com edição de dados
- Gestão de endereços (até 5 por usuário, com um endereço principal)

### Administrador
- **Dashboard:** vendas, pedidos, usuários e produtos ativos, gráfico de vendas pagas dos últimos 7 dias, pedidos recentes, pedidos por status de entrega, produtos com estoque baixo e alertas (pagamentos atrasados, pedidos para enviar, produtos sem imagem)
- **Produtos:** cadastro com upload de imagem, edição e desativação
- **Usuários:** listagem, criação (inclusive de outros administradores), edição e exclusão (os dados do usuário são anonimizados)
- **Pedidos:** listagem com busca e filtros (status, pagamento e data), cards com totais e detalhe do pedido
- **Avanço de etapas:** o administrador avança o pedido por todo o fluxo, do pagamento até a entrega, com um clique

---

## 🧰 Tecnologias

**Front-end:** React 19, Vite, React Router, Bootstrap, CSS Modules, Context API

**Back-end:** Node.js, Express 5, JWT (cookie `httpOnly`), bcrypt, Multer (upload de imagens), CORS

**Banco de dados:** Microsoft SQL Server (driver `mssql`)

---

## 🔐 Destaques técnicos

**Segurança**
- Autenticação com JWT guardado em cookie `httpOnly` e `sameSite: strict`, com senhas protegidas por hash (bcrypt)
- Controle de acesso por perfil (`admin` e `user`) no servidor, com a verificação do token a cada requisição
- Cada cliente só acessa os próprios pedidos, endereços e dados de perfil
- Consultas parametrizadas e lista fixa de campos editáveis na atualização de produtos, contra SQL injection
- Segredos e credenciais fora do código, em variáveis de ambiente

**Pedidos**
- O servidor calcula o total e o frete. Preços e estoque vêm sempre do banco, nunca do navegador
- A criação do pedido (pedido, itens, pagamento e entrega) e cada avanço de etapa ocorrem em **transação**, com trava de linha para evitar cliques simultâneos e venda do mesmo estoque duas vezes

**Banco de dados**
- 11 tabelas, com chaves estrangeiras, índices e restrições `CHECK`
- Triggers para baixa automática de estoque (bloqueando venda sem saldo), histórico de status do pedido e auditoria de alterações em produtos

---

## 🔄 Fluxo de status do pedido

Cada clique em **Avançar status**, no painel, executa uma etapa:

| Etapa | Pagamento | Entrega | Pedido |
|---|---|---|---|
| Pedido criado | Aguardando pagamento | Preparando | Pendente |
| 1º avanço | **Pago** | Preparando | Pago |
| 2º avanço | Pago | **Enviado** | Enviado |
| 3º avanço | Pago | **Em trânsito** | Enviado |
| 4º avanço | Pago | **Entregue** | Entregue |

---

## 📁 Estrutura do projeto

```
├── README.md
└── e-commerce/
    ├── backend/src/
    │   ├── config/        # conexão com o SQL Server
    │   ├── controllers/   # regras de cada rota
    │   ├── middleware/    # autenticação (JWT), perfil admin e upload
    │   ├── models/        # consultas ao banco
    │   ├── routers/       # definição das rotas
    │   └── server.js
    ├── database/
    │   └── schema.sql     # criação do banco, tabelas e triggers
    └── src/               # front-end
        ├── componentes/   # componentes reutilizáveis e do dashboard
        ├── context/       # carrinho e checkout
        ├── pages/         # telas da loja
        ├── services/      # chamadas à API
        └── utils/
```

---

## 🚀 Como rodar

### Pré-requisitos
- Node.js 20.19 ou superior
- SQL Server (a edição Express serve) com **autenticação SQL** habilitada, TCP/IP ativo na porta 1433 e um login com permissão para criar bancos
- SSMS ou Azure Data Studio, para executar o script do banco

### 1. Clonar o repositório
```bash
git clone https://github.com/thbbsa/NexStore---Full-Stack-E-commerce-Platform-with-Admin-Dashboard.git
cd NexStore---Full-Stack-E-commerce-Platform-with-Admin-Dashboard/e-commerce
```

### 2. Criar o banco
Execute o arquivo `database/schema.sql` no SQL Server. Ele cria o banco `SistemaEcommerce`, as tabelas, os triggers e as categorias iniciais.

> ⚠️ O script começa com um `DROP DATABASE`. Se já existir um banco com esse nome, **ele será apagado**.

### 3. Backend
```bash
cd backend/src
npm install
```

Copie o arquivo `.env.example` para `.env` e preencha os valores (veja a tabela abaixo). Para gerar o `JWT_SECRET`:
```bash
node -e "console.log(require('crypto').randomBytes(64).toString('hex'))"
```

Crie a pasta de uploads, que não vai para o Git:
```bash
mkdir -p uploads/produtos
```

Inicie o servidor a partir de `backend/src`, porque o `.env` e a pasta `uploads` são lidos a partir da pasta atual:
```bash
node server.js
```
A API sobe em `http://localhost:3000`.

### 4. Front-end
Em outro terminal, na pasta `e-commerce`:
```bash
npm install
npm run dev
```
O site abre em `http://localhost:5173`.

### 5. Criar o primeiro administrador
1. Cadastre uma conta pelo site, na tela de cadastro.
2. Promova a conta no banco, trocando pelo seu e-mail:
   ```sql
   UPDATE Usuarios SET Role = 'admin' WHERE Email = 'seu@email.com';
   ```
3. Saia e entre de novo. O perfil fica gravado dentro do token, então a mudança só vale depois de um novo login.
4. Acesse `http://localhost:5173/dashboard`.

---

## ⚙️ Variáveis de ambiente (`backend/src/.env`)

| Variável | Descrição | Exemplo |
|---|---|---|
| `PORT` | Porta da API | `3000` |
| `JWT_SECRET` | Segredo para assinar os tokens | *(string aleatória longa)* |
| `DB_SERVER` | Endereço do SQL Server | `localhost` |
| `DB_NAME` | Nome do banco | `SistemaEcommerce` |
| `DB_USER` | Usuário do SQL Server | `sa` |
| `DB_PASSWORD` | Senha do usuário | *(sua senha)* |
| `FRONTEND_URL` | Origem do front-end liberada no CORS | `http://localhost:5173` |

---

## 🔌 Principais rotas da API

Todas ficam sob o prefixo `/api`.

| Método | Rota | Acesso |
|---|---|---|
| `POST` | `/register`, `/login`, `/logout` | Público |
| `GET` | `/produtos`, `/produtos/:id` | Público |
| `GET` | `/perfil` | Logado |
| `PATCH` | `/perfil/:id` | O próprio usuário ou admin |
| `POST` | `/criar-endereco` | Logado |
| `GET` | `/meu-endereco` | Logado |
| `PATCH` / `DELETE` | `/atualizar-endereco/:id`, `/endereco/:id` | Dono do endereço ou admin |
| `POST` | `/criar-pedido` | Logado |
| `GET` | `/meus-pedidos` | Logado |
| `GET` | `/pedidos/:id` | Dono do pedido ou admin |
| `GET` / `POST` / `PATCH` | `/produtos/admin`, `/produtos`, `/produtos/:id`, `/produtos/:id/desativar` | Admin |
| `GET` / `POST` / `DELETE` | `/usuarios`, `/user/:id`, `/:id` | Admin |
| `GET` | `/pedidos-info`, `/stats` | Admin |
| `PATCH` | `/pedidos/:pedidoId/avancar-status` | Admin |

---

## 🚧 Limitações e próximos passos

Este é um projeto de estudo e portfólio. Pontos conhecidos:

- **Pagamento simulado:** cartão, Pix e boleto são apenas opções de escolha, sem gateway real. O pagamento é aprovado manualmente pelo administrador.
- **Frete fixo:** entrega normal grátis e expressa a R$ 19,90, sem cálculo por CEP.
- **Sem cancelamento de pedido** (e a devolução do estoque correspondente).

**Próximos passos planejados**
- Integração com gateway de pagamento
- Cálculo de frete por CEP e rastreio da entrega
- Cancelamento de pedido com devolução de estoque
- Validação de tipo e tamanho no upload de imagens, e proteção contra excesso de tentativas de login (`helmet` e limite de requisições)
- Configuração da URL da API por variável de ambiente no front-end
- Paginação, recuperação de senha e testes automatizados

---

## 👨‍💻 Autor

Feito por **Thiago** — [@thbbsa](https://github.com/thbbsa)
