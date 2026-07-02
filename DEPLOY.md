# Deploy na Vercel

Este projeto agora tem frontend Vite + backend serverless em `api/` + banco Postgres.

## Banco de dados

A Vercel não oferece mais o antigo produto "Vercel Postgres" para novos projetos. O caminho atual é conectar um Postgres pelo Marketplace da Vercel, como Neon ou Supabase.

Opção simples:

1. Na Vercel, abra seu projeto.
2. Vá em `Storage` ou `Marketplace`.
3. Escolha `Neon` ou `Supabase`.
4. Conecte ao projeto.
5. Copie a variável `DATABASE_URL` gerada.

## Variáveis obrigatórias

Configure no projeto:

```bash
DATABASE_URL=postgres://USER:PASSWORD@HOST:5432/DATABASE?sslmode=require
JWT_SECRET=uma-frase-bem-grande-e-aleatoria
```

Na Vercel:

1. Abra o projeto.
2. Vá em `Settings` > `Environment Variables`.
3. Adicione `DATABASE_URL`.
4. Adicione `JWT_SECRET`.
5. Marque para `Production`, `Preview` e `Development`, se quiser testar em todos.
6. Faça redeploy.

## Como funciona

- `POST /api/auth/register`: cria usuário e conta vazia.
- `POST /api/auth/login`: valida senha e cria sessão em cookie HttpOnly.
- `POST /api/auth/logout`: encerra sessão.
- `GET /api/me`: restaura usuário logado.
- `GET /api/data`: carrega dados financeiros.
- `PUT /api/data`: salva o estado financeiro no Postgres.

As tabelas são criadas automaticamente no primeiro uso.

## Teste local com backend

Use:

```bash
npm install
npm run build
npx vercel dev
```

Com um arquivo `.env.local` contendo `DATABASE_URL` e `JWT_SECRET`.

Se rodar apenas `npm run dev`, o frontend funciona em modo local no navegador, mas sem backend.

## Deploy rápido

Pelo site:

1. Suba este projeto para um repositório no GitHub.
2. Entre em `vercel.com`.
3. Clique em `Add New` > `Project`.
4. Importe o repositório.
5. Framework: Vite.
6. Build command: `npm run build`.
7. Output directory: `dist`.
8. Adicione as variáveis `DATABASE_URL` e `JWT_SECRET`.
9. Clique em `Deploy`.

Pelo terminal:

```bash
npm i -g vercel
vercel login
vercel
vercel env add DATABASE_URL
vercel env add JWT_SECRET
vercel --prod
```
