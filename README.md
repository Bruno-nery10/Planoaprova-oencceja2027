# Plano Aprovação — ENCCEJA 2027

Plataforma completa de estudos para estudantes que se preparam para o **ENCCEJA 2027** (Ensino Fundamental e Ensino Médio), com salas de estudo por área, simulados cronometrados, correção de redação, mapa de aprovação, desafios diários, conquistas, ranking, Professor IA e painel administrativo.

## Tecnologias

- **Frontend:** React 19, Vite 7, Tailwind CSS 4, shadcn/ui, Wouter, React Query
- **Backend:** Express 5, TypeScript, Drizzle ORM, Pino
- **Banco de Dados:** PostgreSQL (Neon, Supabase ou local)
- **Autenticação:** Clerk (`@clerk/react` + `@clerk/express`)
- **IA (opcional):** OpenAI API (Professor IA e correção de redações)
- **Monorepo:** pnpm workspaces (Node.js 24+)

## Pré-requisitos

- [Node.js 24+](https://nodejs.org/)
- [pnpm 9+](https://pnpm.io/) (`npm install -g pnpm`)
- Uma conta gratuita de banco PostgreSQL no [Neon](https://neon.tech) ou [Supabase](https://supabase.com)
- Uma conta gratuita no [Clerk](https://clerk.com) para autenticação

## Como rodar localmente

### 1. Instalar dependências

```bash
pnpm install
```

### 2. Configurar variáveis de ambiente

Copie o arquivo `.env.example` para `.env` na raiz do projeto:

```powershell
Copy-Item .env.example .env
```

Preencha no `.env`:

- `DATABASE_URL` — string de conexão do seu banco PostgreSQL (Neon ou Supabase)
- `VITE_CLERK_PUBLISHABLE_KEY` — chave pública (`pk_test_...`) do seu app no Clerk
- `CLERK_PUBLISHABLE_KEY` — a mesma chave pública (`pk_test_...`)
- `CLERK_SECRET_KEY` — chave secreta (`sk_test_...`) do seu app no Clerk
- `OPENAI_API_KEY` *(opcional)* — necessária apenas para o Professor IA e correção de redação via IA

### 3. Criar as tabelas e popular o banco de dados

```bash
pnpm db:push
pnpm db:seed
pnpm db:seed:content
```

### 4. Iniciar em modo de desenvolvimento

Para rodar **API + Frontend** juntos:

```bash
pnpm dev
```

Ou separadamente em dois terminais:

```bash
pnpm dev:api   # API na porta 8080
pnpm dev:web   # Frontend na porta 5173 (com proxy automático para /api)
```

Acesse **`http://localhost:5173`** no navegador.

## Scripts úteis

| Comando | Descrição |
| --- | --- |
| `pnpm dev` | Inicia API (8080) e Frontend (5173) em paralelo |
| `pnpm dev:api` | Inicia apenas o servidor da API com hot-reload |
| `pnpm dev:web` | Inicia apenas o frontend Vite |
| `pnpm db:push` | Sincroniza o schema Drizzle no PostgreSQL |
| `pnpm db:seed` | Popula salas, questões, conquistas e desafio inicial |
| `pnpm db:seed:content` | Popula os materiais de estudo das salas |
| `pnpm typecheck` | Verifica tipos TypeScript em todo o monorepo |
| `pnpm build` | Executa `typecheck` + build de produção de todos os pacotes |
| `pnpm start` | Inicia o servidor compilado (em `NODE_ENV=production` serve também o frontend) |

## Deploy a partir do GitHub

Em serviços como **Railway** ou **Render** (Web Service único):

- **Build command:** `pnpm install && pnpm run build`
- **Start command:** `NODE_ENV=production pnpm start`
- **Variáveis de ambiente:** configure `DATABASE_URL`, `VITE_CLERK_PUBLISHABLE_KEY`, `CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY` (e opcionais `OPENAI_API_KEY`, `ADMIN_KEY`, `WIAPY_WEBHOOK_SECRET`).

Em produção (`NODE_ENV=production`), o servidor Express em `artifacts/api-server` serve automaticamente tanto `/api` quanto os arquivos estáticos compilados do frontend em `artifacts/plano-aprovacao/dist/public`.
