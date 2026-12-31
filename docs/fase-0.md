# SIGO WEB — Fase 0 + Fundação (31/12/2026)

Aprovado pelo usuário em 31/12/2026. Projeto isolado neste chat/repositório.
Produção intocada: homologação primeiro, virada atômica só após paridade assinada.

## Recomendação adotada (aguardando confirmação dos itens marcados)

1. WEB administrativa substitui o desktop; **coletor Android mantido** inicialmente.
2. Repositório WEB separado (sugerido: `DecioEduardoDev/SIGO-Web`, privado).
3. Mesmo Supabase/Auth/RLS/Edge na virada; homologação como **empresa de teste
   no projeto atual** (decisão do usuário, 31/12/2026) — ver
   `docs/homologacao-empresa-teste.md`.
4. Portal do doador absorvido depois, sem quebrar o endereço atual.
5. Telemedicina continua excluída. WhatsApp continua desconectado.
6. Copyright © UberSys · ubersys.com.br em login, menu e rodapé.

## Fundação entregue localmente

- React + TypeScript + Vite, React Router, TanStack Query, Supabase JS (só chave pública).
- Login pt-BR, menu lateral recolhível (Ctrl+B), busca de módulo, logo → Início.
- Matriz inicial módulos × perfis em `src/lib/modulos.ts` (menu não é segurança; RLS nega).
- Build stamp visível no login e no topo.
- `.env.example` de homologação, sem nenhum segredo.

## Primeiro passo executável (usuário)

1. Criar no GitHub o repositório privado `SIGO-Web` (conta DecioEduardoDev).
2. Selecionar `SIGO-Web` no app do Muse no GitHub (Settings → Applications → Muse).
3. Avisar "feito" — aí eu verifico acesso, faço o primeiro push e confiro o build.

## Decisões que travam as próximas fases

- ~~Homologação~~ decidida: empresa de teste no projeto atual, com as travas de
  `docs/homologacao-empresa-teste.md`.
- Fábrica de relatórios: paridade total na virada ou exceção assinada temporária?
- Domínio futuro: um só ou `app`/`portal`/`coletor`?
- Quem aceita cada módulo além do dono?
