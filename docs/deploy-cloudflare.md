# Deploy homologação — Cloudflare Pages

Projeto: **sigo-web-homologacao** · Repositório: `DecioEduardoDev/SIGO-WEB`
Branch de produção (homologação): `main`

| Campo | Valor |
|---|---|
| Framework preset | Vite (ou None) |
| Build command | `npm run build` |
| Build output directory | `dist` |
| Root directory | (vazio) |

Variáveis de **build** (Settings → Environment variables → Production):

- `VITE_SUPABASE_URL` = URL do AcraacProject_2026
- `VITE_SUPABASE_ANON_KEY` = chave pública (publishable/anon) do mesmo projeto
- `VITE_APP_ENV` = `homologacao`

Nunca cadastrar `service_role`/secret. Variável de build só entra com novo deploy.
Endereço esperado: `sigo-web-homologacao.pages.dev` (sem domínio próprio por enquanto).
