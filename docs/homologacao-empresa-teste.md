# Homologação — empresa de teste no projeto atual

Decisão do usuário em 31/12/2026: homologar como **empresa de teste no
AcraacProject_2026 atual**, sem projeto Supabase separado.

## Travas obrigatórias

1. Empresa com nome inequívoco: **SIGO WEB — HOMOLOGAÇÃO** (nunca nome de cliente).
2. Usuários de teste por perfil, vinculados **só** à empresa de teste.
   Nenhum usuário de teste com vínculo na empresa real.
3. Só dados fictícios. Nada de pessoa, documento, telefone ou e-mail real.
4. Sem Pix/Asaas real, sem e-mail e sem WhatsApp a partir da homologação.
5. Banner visível "Homologação" em toda tela da WEB.
6. Teste negativo de RLS por perfil: usuário da empresa de teste não lê nem
   grava nada da empresa real, nem pela tela nem pela API.
7. Backup manual antes de criar a empresa e antes de qualquer migration nova.
8. Limpeza periódica dos dados de teste; empresa de teste nunca vira produção.

## Criação (quando autorizado, pelo dono)

A criação de empresa é só do dono do sistema (trava servidor, migration 0048).
Roteiro: backup → criar empresa SIGO WEB — HOMOLOGAÇÃO → unidade de teste →
usuários de teste por perfil (senha inicial definida pelo admin, troca
obrigatória) → conferir vínculos → teste negativo RLS → registrar evidência.

Nada disso foi executado ainda; aguarda o passo do dono no sistema.
