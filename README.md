# SIGO WEB

Versão WEB completa do SIGO — Sistema Integrado de Gestão de ONGs.
Reutiliza o Supabase/Auth/RLS/Edge Functions existentes. Desktop Delphi e app
coletor Android continuam oficiais até a virada atômica após paridade assinada.

- Homologação primeiro, sem tocar produção.
- Só URL + chave pública no frontend. Segredos só nas Edge Functions.
- Copyright © UberSys · ubersys.com.br em todas as superfícies.

## Rodar local

```bash
npm install
cp .env.example .env   # preencher homologação
npm run dev
```

Plano completo: `docs/inventario-plano-web.md` · Fase 0: `docs/fase-0.md`
