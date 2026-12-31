# SIGO WEB — Inventário e plano de migração atômica completa

**Data:** 31/12/2026  
**Base inventariada:** repositório `DecioEduardoDev/UberSys-ONG`, referência informada `45f4fb1`  
**Superfícies:** desktop Delphi VCL (28 units de tela), app coletor Android FMX, portal do doador web, Supabase/Postgres/Auth/RLS/Storage, 55 migrations versionadas e 4 Edge Functions (`criar-usuario`, `integracoes`, `portal-doador-admin`, `portal-pix`).  
**Natureza deste documento:** inventário e plano. Nada foi implementado e nada foi alterado em produção.

## 1. Resposta executiva

Sim, é viável construir uma versão WEB completa do SIGO e fazer a virada de forma atômica. A razão principal é que o sistema já nasceu orientado a backend compartilhado: desktop, coletor e portal consomem o mesmo Supabase, com Auth, RLS, RPCs e Edge Functions. Portanto, a migração WEB **não é uma migração de banco** e não exige converter dados; é a construção de um novo cliente completo sobre o backend existente, seguida de validação de paridade e troca única do cliente oficial.

“Atômica” aqui deve significar:

1. durante a construção, a WEB roda em endereço de homologação, sem substituir o desktop;
2. nenhum módulo é liberado oficialmente pela metade;
3. a paridade funcional, de perfis, regras, relatórios e integrações é assinada antes da virada;
4. numa janela curta e planejada, o endereço oficial passa a apontar para a WEB;
5. desktop e app atuais permanecem instalados e funcionais como rollback imediato;
6. como o banco é o mesmo, rollback não exige restaurar dados nem desfazer lançamentos feitos na WEB, salvo defeito de regra que exija correção pontual auditada.

O maior risco não é “fazer telas”. É reproduzir fielmente regras acumuladas, permissões por perfil, fluxos financeiros/de coleta, impressão, offline do coletor, relatórios customizados e comportamentos de erro/conflito. Por isso o plano abaixo trata paridade como produto, com matriz, testes automatizados e aceite módulo a módulo.

## 2. Escopo recomendado

### 2.1 Incluído na versão WEB completa

- Login, troca obrigatória de senha, recuperação, seleção empresa/unidade, sessão e menu por perfil.
- Todos os módulos administrativos hoje no desktop.
- Portal do doador incorporado como área pública/autenticada separada, mantendo isolamento de dados.
- Área do coletor responsiva/PWA, se a decisão for substituir também o app Android.
- Chat interno e canal Coletores, notificações no navegador e badges.
- Relatórios, BI, Fábrica de relatórios e relatórios customizados.
- Importação CSV, XML NF-e de entrada, exportações e downloads.
- Integrações existentes via servidor: Asaas/Pix, e-mail e WhatsApp quando ativados.
- Administração de usuários, onboarding, implantação de nova empresa somente pelo dono, backup/exportação e auditoria.
- Copyright © UberSys · ubersys.com.br em todas as superfícies.

### 2.2 Fora do escopo, salvo decisão contrária

- Telemedicina: continua excluída por decisão do usuário; tabelas/dados preservados, sem tela nova.
- Reescrever schema ou trocar Supabase.
- Criar novo modelo financeiro ou novas regras durante a migração. Mudança de regra no meio da paridade invalida testes e deve entrar como fase posterior.
- Aplicativo iOS nativo. PWA cobre iPhone com limitações de impressão/Bluetooth/offline descritas adiante.
- Conectar WhatsApp: permanece inativo até o usuário reabrir essa decisão.

## 3. Inventário atual e matriz de paridade

Legenda de esforço: **P** pequeno, **M** médio, **G** grande, **XG** muito grande. Risco considera regra, permissão, dinheiro, dados sensíveis e dependência de hardware/navegador.

| # | Módulo / tela atual | Funções e regras a preservar | Perfis principais | Reuso backend | Esforço WEB | Risco |
|---|---|---|---|---|---|---|
| 1 | Login e sessão | e-mail/senha, troca obrigatória 1º acesso, lembrar acesso, expiração/refresh, mensagens em pt-BR, MFA quando aplicável | todos | Auth + vínculos | M | Alto: sessão no navegador |
| 2 | Principal/Início | menu por perfil, busca, abas internas equivalentes, seletor unidade, recolher menu, status conexão, nome saneado, copyright | todos | sessão/vínculos | M | Médio |
| 3 | Dashboard BI / Painel | indicadores, filtros período/unidade, gráficos, drill-down quando existir | admin, gestor, financeiro, auditor, suporte | consultas/RPCs | G | Médio: números precisam bater |
| 4 | Pessoas | lista/busca incremental, documento mascarado/hash, PF/PJ, especializações, dependentes, LGPD, somente leitura/F3 equivalente, maiúsculas, CEP, endereço normalizado só IDs | admin, gestor, telemarketing, supervisão, suporte | tabelas + RPC endereço | XG | Alto: dado pessoal e endereço |
| 5 | Unidades / Minha unidade | cadastro, endereço, parâmetros, vínculo empresa/unidade | admin, gestor, suporte | tabelas/RLS | M | Médio |
| 6 | Usuários da unidade | criar login sem página pública de senha, senha inicial admin, troca obrigatória, ativar/desativar, perfil/vínculo | admin, suporte | Edge `criar-usuario` | G | Alto: privilégio |
| 7 | Onboarding implantação | checklist, bootstrap empresa/unidade/admin, validações | dono/admin/suporte conforme trava | RPCs/pacote | G | Alto |
| 8 | Cargos, tipos contrato, jornadas | cadastros auxiliares e combos | admin, gestor, suporte | tabelas | P | Baixo |
| 9 | Localidades | estados/cidades/bairros/logradouros globais, busca, importação IBGE/Uberlândia | admin, suporte; leitura ampla | tabelas globais | M | Médio: volume |
| 10 | Telemarketing / Promessas | fila, contato, promessa `doacoes.status='aberto'`, edição/exclusão admin com log/motivo, filtros e histórico | operador, supervisor telemarketing, admin/gestor | tabelas/RPCs | XG | Alto: núcleo captação |
| 11 | Supervisão telemarketing | indicadores, filtros, acompanhamento operadores, qualidade/conversão | supervisor, admin/gestor | consultas | G | Médio |
| 12 | Coleta (gestão) | agenda, atribuição, resultado, nenhum resultado sem coletor exceto cancelar, reagendamento, supervisão filtros período/coletor/setor/bairro/status | supervisor coleta, admin/gestor, coletor limitado | RPCs coleta | XG | Alto |
| 13 | Rota/mapa gestão | pins na ordem do operador, reordenar, rota visitas, geocodificação confirmada, OSM/Google externo | supervisor coleta, admin/gestor | endereços/coordenadas | G | Alto: mapa/ordem |
| 14 | Recebidas | doações pagas, baixa, divergência prometido×recebido sem apagar valor original, recibos | financeiro, admin/gestor, supervisão | doações/recibos | G | Alto: dinheiro |
| 15 | Conciliação | conferência, divergências, confirmação por perfil autorizado, trilha | financeiro, admin | tabelas/RPCs | G | Alto |
| 16 | Borderô/depósito | agrupar coletas, fechar, depósito, CSV, travas cross-company | financeiro, supervisor coleta, admin | tabelas/RPCs | G | Alto |
| 17 | Comissões | percentual, meta mensal, faixas, apuração e conferência | financeiro, admin/gestor | tabelas/cálculos | G | Alto: cálculo |
| 18 | Financeiro | contas, movimentos, vencimentos, categorias, saldos e relatórios | financeiro, admin/gestor, auditor leitura | tabelas | XG | Alto |
| 19 | Fiscal / notas | notas fiscais, XML NF-e entrada, itens, IBS/CBS por item CST/cClassTrib, validações | financeiro, admin, suporte | tabelas/importação | XG | Alto: arquivo/regra fiscal |
| 20 | Produtos e estoque | produtos, bens, entradas/saídas, saldos, inventário | admin/gestor, financeiro, farmácia conforme item | tabelas | G | Médio/alto |
| 21 | Agenda e prontuário | agenda profissionais, atendimento, prontuário restrito, sem exposição em listagens/BI | profissional, admin/gestor limitado | tabelas/RLS | XG | Muito alto: saúde/LGPD |
| 22 | Farmácia | medicamentos, estoque, dispensação e controles | farmacêutico, profissional, admin | tabelas | G | Alto: saúde/estoque |
| 23 | Portal do doador (admin) | acessos doadores, convites/gestão, recibos, Pix e acompanhamento | admin, financeiro, suporte | Edge portal | G | Alto |
| 24 | Portal do doador (público) | login separado, só próprios dados, doar Pix Asaas, recibo nome+CPF truncado, informe anual, validação pública sem documento/contato | doador | Edge `portal-pix`, RPCs | G | Alto: pagamento/privacidade |
| 25 | Relatórios/BI | relatórios padrão, filtros, impressão/PDF/CSV, totais conferíveis | conforme perfil | consultas/RPCs | G | Médio/alto |
| 26 | Fábrica de relatórios | montar sem SQL, tabelas/relações/campos, apresentação impressa, salvar e executar em Relatórios customizados | admin/gestor/suporte e perfis autorizados | migrations 0040–0042 | XG | Muito alto: construtor genérico |
| 27 | Importação CSV | modelos, prévia, validação, lote, erros, idempotência/retry | admin/suporte/gestor | tabelas/RPCs | G | Alto: duplicidade |
| 28 | Migração legada | análise/exportação segura PostgreSQL antigo, deduplicação pessoas/endereços/doações | dono/suporte | processo separado | G | Alto; pode ficar fora da virada |
| 29 | Integrações | Asaas Pix, e-mail, WhatsApp inativo, filas, status, segredos só servidor | admin/suporte | Edge `integracoes` | G | Alto: segredo/webhook |
| 30 | Chat interno | conversas, citação estilo WhatsApp, não lidas, pop-up login/nova mensagem, canal Coletores restrito | perfis participantes | tabelas/polling ou Realtime | G | Alto: permissão |
| 31 | Logs e auditoria | eventos, filtros, antes/depois quando aplicável, exportação controlada | admin, auditor, suporte | tabelas | M/G | Alto: dado sensível |
| 32 | Configurações | parâmetros empresa/unidade, integrações, preferências | admin/suporte | tabelas | M | Médio |
| 33 | Backup | estrutura/dados conforme permissão, pacote nova empresa, restauração guiada | dono/admin/suporte | scripts/RPCs | G | Muito alto |
| 34 | Implantação nova empresa | somente dono do sistema, trava servidor, schema/bootstrap/Edge/portal, sem entregar migrations ao cliente | dono | pacote + Edge | XG | Muito alto |
| 35 | App coletor | login, Hoje/Amanhã, mapa OSM, cartão visita, Navegar/Ligar/Chat, Cheguei GPS gestão, resultado, offline fila idempotente, Pendências/conflito, recibo nome+CPF truncado, térmica/WhatsApp | coletor; gestão vê chegada/chat | RPCs 0049–0059 | XG | Muito alto: offline/hardware |
| 36 | Recibos | oficial numerado, validação, reimpressão, provisório offline, eventos, nome e documento truncado em todas superfícies | financeiro, coletor, doador próprio | RPCs recibo | G | Alto |

### 3.1 Perfis que a matriz de testes deve cobrir

`admin`, `gestor_administrativo`, `operador_telemarketing`, `supervisor_telemarketing`, `coletor`, `supervisor_coleta`, `profissional`, `farmaceutico`, `financeiro`, `auditor`, `suporte_tecnologico`, além de **doador** no portal e **dono do sistema** como trava separada de admin. Perfil desconhecido ou vínculo inativo não vê módulos.

Para cada módulo, o aceite precisa registrar: ver menu, listar, abrir detalhe, criar, editar, excluir/cancelar, exportar/imprimir e executar ação privilegiada — permitido ou negado — por perfil e por empresa/unidade. Esconder botão não é segurança; RLS/RPC/Edge precisam negar no servidor.

## 4. O que já pode ser reaproveitado

### 4.1 Reuso direto

- **Banco e regras:** schema Postgres, constraints, índices, RLS, RPCs de coleta/recibo/endereço/portal/fábrica e migrations até 0059, respeitando quais já foram aplicadas em produção.
- **Auth e vínculos:** usuários, empresa/unidade/perfil, troca obrigatória e dono do sistema.
- **Edge Functions:** criação de usuário, portal admin, Pix Asaas e integrações, com segredos somente em Supabase Secrets.
- **Portal atual:** regras, textos, validações, Pix, recibo e testes de utilidades; a implementação visual pode ser absorvida no novo frontend ou mantida temporariamente sob o mesmo domínio.
- **Regras de negócio documentadas:** datas `dd/mm/aaaa`, telefones, dinheiro R$, maiúsculas, somente leitura antes de editar, busca incremental, endereço normalizado, documento truncado, coleta sem coletor, comissões por meta/faixas e travas do dono.
- **Materiais de treinamento:** manuais/vídeos servem como especificação de comportamento, mas precisarão de novas capturas após a WEB.
- **Dados de teste:** doadores fictícios de Uberlândia e roteiros existentes ajudam nos testes de paridade.

### 4.2 Reuso parcial, com adaptação

- Consultas montadas no Delphi: viram camada de API tipada no frontend ou RPCs quando houver transação, cálculo ou permissão complexa.
- Relatórios Fortes/impressões desktop: viram HTML de impressão + PDF gerado no navegador ou serviço servidor, com conferência visual.
- Mapa desktop/coletor: vira mapa web OSM com pins, linha, ordem e atribuição visível.
- Chat por polling: pode migrar para Supabase Realtime, mantendo fallback e regras de canal.
- Backup/pacote implantação: scripts continuam, mas a WEB precisa orquestrar passos e validações sem expor segredos.

### 4.3 Não reaproveitar como está

- Código VCL/FMX, DPAPI, `config.ini`, SQLite do coletor e impressão ESC/POS nativa.
- Qualquer segredo em cliente, `service_role`, senha de banco ou token Meta/Asaas no navegador.
- Regras escondidas só na tela Delphi. Se uma regra crítica só existe no cliente, ela deve descer para RPC/RLS/Edge antes da virada, para desktop, WEB e coletor obedecerem ao mesmo servidor.

## 5. Arquitetura WEB proposta

### 5.1 Stack

- **Frontend:** React + TypeScript + Vite, PWA instalável.
- **Roteamento:** rotas por módulo com guarda de perfil; abas internas podem ser reproduzidas como estado de workspace, sem perder URL compartilhável.
- **Dados:** Supabase JS com URL + chave pública; TanStack Query para cache/invalidação; camada `api/` tipada por domínio.
- **Formulários/validação:** React Hook Form + Zod, máscaras pt-BR próprias para data, telefone, CPF/CNPJ e moeda.
- **UI:** design system SIGO/UberSys, responsivo desktop/tablet/celular, menu lateral recolhível, tabelas densas com rolagem e cartões no móvel.
- **Mapas:** biblioteca web com tiles OSM e atribuição; geocodificação somente com confirmação e respeito aos limites do provedor.
- **Relatórios:** HTML print-first, PDF no cliente para relatórios simples e geração servidor para documentos longos/oficiais quando necessário.
- **Hospedagem:** Cloudflare Pages/Workers, domínio próprio, ambientes homologação e produção separados.
- **Backend:** Supabase existente; novas RPCs/Edge somente para lacunas de transação, permissão ou integração.
- **Testes:** Vitest, Testing Library, Playwright, testes de contrato RPC/RLS e testes visuais de telas críticas.

### 5.2 Organização sugerida

Repositório separado para a WEB, por exemplo `SIGO-Web`, para não misturar com desktop/app e permitir deploy/rollback independentes. Estrutura por domínio: `auth`, `pessoas`, `captacao`, `coleta`, `financeiro`, `fiscal`, `saude`, `estoque`, `relatorios`, `fabrica`, `portal`, `coletor`, `admin`. Componentes compartilhados: grade, filtros, formulário somente leitura, máscaras, seletor localidade, endereço, impressão, confirmação destrutiva e tratamento de erro.

### 5.3 Ambientes

- **Desenvolvimento:** dados fictícios.
- **Homologação:** projeto Supabase separado ou, no mínimo, empresa de teste isolada com usuários por perfil. Para paridade séria, projeto separado é o correto.
- **Produção:** AcraacProject_2026 atual na virada, depois Supabase Pro e domínio próprio quando houver empresa real, conforme decisão já tomada.
- Variáveis públicas por ambiente; nenhum segredo em build. Segredos só Supabase Secrets/Cloudflare secrets de servidor.

## 6. Lacunas do navegador e soluções

| Lacuna | Impacto | Solução proposta | Limite que precisa aceite |
|---|---|---|---|
| Impressora térmica Bluetooth | Recibo do coletor | Web Bluetooth em Chrome/Edge Android/desktop compatível, ESC/POS 58mm, pareamento guiado | Safari/iOS não oferece o mesmo caminho; manter app Android ou impressão PDF/compartilhar como fallback |
| Impressora USB/rede | Recibo/relatório | WebUSB/Web Serial quando suportado; impressão do navegador; PDF | Permissões variam; impressora de rede pode exigir serviço local |
| Offline do coletor | Rota, resultado, chegada, chat, recibo provisório | PWA + Service Worker + IndexedDB, fila com `client_uuid`, sync idempotente, conflito em Pendências | Navegador pode limpar armazenamento; instalação PWA e testes reais obrigatórios |
| GPS Cheguei | Horário/localização gestão | Geolocation API com permissão precisa, timeout e precisão real | Usuário pode negar; sem GPS grava só horário, como hoje |
| Arquivos CSV/XML | Importação fiscal/cadastros | Upload com prévia, validação, hash, lote e relatório de erros; XML grande processado em partes/servidor | Limites de tamanho e antivírus/validação no servidor |
| Downloads/exportações | CSV, PDF, backup | Blob/download assinado e expiração para arquivo sensível | Backup completo não deve ser download comum de navegador sem trava forte |
| Notificações chat | Pop-up nova mensagem | Notification API + badge PWA + Realtime/polling | Permissão do usuário; aba fechada depende push e chaves VAPID servidor |
| Ligações/navegação | Coletor | links `tel:` e mapas externos | Comportamento varia por aparelho |
| Sessão/token | Segurança | Supabase Auth, expiração curta, refresh rotativo, logout, CSP rígida, sem segredo no cliente | Token em armazenamento do navegador exige defesa forte contra XSS |
| Impressão A4 | Relatórios/recibos | CSS print, cabeçalho/rodapé, quebra página, PDF conferido | Diferenças entre navegadores; padronizar Chrome/Edge |
| Acessibilidade/teclado | Operação rápida | Atalhos equivalentes F3/F5/ESC/Ctrl+B/Ctrl+F quando navegador permitir, foco visível | Algumas teclas são do navegador; documentar equivalentes |

**Recomendação:** a WEB administrativa pode substituir o desktop. Para o coletor, só aposentar o Android depois de prova real de offline, GPS e térmica no aparelho/modelo usado. Se térmica Bluetooth for indispensável em iPhone ou aparelhos variados, manter app nativo é tecnicamente mais seguro.

## 7. Segurança e conformidade

- RLS como fronteira real; menu/botão apenas experiência do usuário.
- Auditoria de policies por tabela/coluna/perfil, especialmente pessoas, prontuário, farmácia, financeiro, chat Coletores, chegadas GPS e recibos.
- Documento nunca puro em listagem, log, URL, analytics ou erro; nome + truncado somente onde a regra permite.
- Prontuário/diagnóstico fora de listagens, BI, auditoria comum e backup padrão.
- Edge Functions conferem perfil ativo no banco, não confiam em perfil enviado pelo cliente.
- CSP, `X-Content-Type-Options`, `Referrer-Policy`, proteção contra clickjacking, sanitização de HTML e dependências travadas/auditadas.
- MFA para admin/dono/suporte e recuperação fora de e-mail comum.
- Sessões: expiração, revogação, troca obrigatória, bloqueio de vínculo inativo e registro de login/ações sensíveis.
- LGPD: minimização, finalidade, retenção GPS 365 dias já documentada, exportação/exclusão conforme regra, logs sem dado excessivo.
- Backups testados com restauração em ambiente descartável antes da virada; backup sem teste não conta.
- Webhooks Asaas/e-mail/WhatsApp com assinatura/validação, idempotência e fila de reprocessamento.

## 8. Plano de construção por fases

As estimativas são **faixas de esforço de desenvolvimento + testes**, não promessa de calendário. Com um desenvolvedor/agente dedicado e validações rápidas do usuário, o caminho completo tende a **12–20 semanas corridas**; só WEB administrativa sem substituir coletor, **9–15 semanas**. A Fábrica de relatórios, saúde/prontuário, fiscal e coletor offline são os itens que mais esticam prazo.

| Fase | Entregas | Aceite | Esforço |
|---|---|---|---|
| 0. Congelamento e especificação | matriz paridade assinada, inventário RPC/RLS/Edge, dados teste por perfil, decisões seção 11 | nenhuma regra crítica só na tela sem dono | 1–2 sem |
| 1. Fundação | repo, design system, login/sessão, empresa/unidade, menu/perfis, erros, auditoria cliente, CI/deploy homologação | login todos perfis; negado não vaza menu/dado | 1–2 sem |
| 2. Cadastros base | pessoas/endereço/localidades, unidades, usuários, cargos/contratos/jornadas, configurações | CRUD e permissões iguais; endereço normalizado | 2–3 sem |
| 3. Captação | telemarketing, promessas, supervisão, recebidas, conciliação inicial | fluxo promessa→recebida confere valores/status | 2–3 sem |
| 4. Coleta gestão | agenda/atribuição/resultado/supervisão, rota/mapa, borderô/depósito, recibos gestão | coleta→borderô→depósito ponta a ponta | 2–3 sem |
| 5. Financeiro/comissões/fiscal | financeiro, comissões, notas/XML IBS/CBS, produtos/estoque | totais e XML conferidos com casos reais anonimizados | 2–4 sem |
| 6. Saúde/farmácia | agenda, prontuário restrito, farmácia | teste negativo de perfil e privacidade | 1–3 sem |
| 7. Relatórios e Fábrica | BI, relatórios padrão, construtor, customizados, impressão/PDF | mesmos totais e layout aprovado | 2–4 sem |
| 8. Portal e integrações | portal doador, Pix, recibos, e-mail, filas, WhatsApp inativo | Pix teste, recibo truncado, webhook idempotente | 1–2 sem |
| 9. Chat/admin | chat/citação/notificação, logs, importação CSV, onboarding, backup/implantação dono | permissões e travas servidor | 2–3 sem |
| 10. Coletor PWA (se incluído) | Hoje/Amanhã, mapa, Cheguei GPS, offline fila/conflito, recibo/térmica/chat | teste rua real online/offline | 2–4 sem |
| 11. Paridade e endurecimento | Playwright, RLS negativo, carga, acessibilidade, segurança, treinamento, ensaio virada/rollback | checklist 100% ou exceções assinadas | 2–3 sem |

Fases podem sobrepor parcialmente, mas a virada não pode. O gargalo real será validação do usuário por módulo e correção de divergências.

## 9. Testes de paridade

1. **Matriz viva:** cada linha da seção 3 vira casos com perfil, entrada, resultado esperado, evidência e responsável pelo aceite.
2. **Comparação desktop × WEB:** mesmo dado de teste, mesmos totais, status, mensagens e permissões.
3. **Testes negativos RLS:** usuário de outra empresa/unidade/perfil tenta ler/gravar por tela e por API; tudo negado.
4. **Dinheiro:** promessa, coleta divergente, recebida, conciliação, borderô, depósito, comissão, Pix e recibo com repetição/idempotência.
5. **Concorrência:** dois usuários alteram o mesmo registro; segundo recebe conflito claro, sem sobrescrever.
6. **Offline:** modo avião, fechar/reabrir PWA, fila, conflito, recibo provisório→oficial, chegada sem GPS.
7. **Arquivos:** CSV válido/inválido/duplicado, XML NF-e com/sem IBS/CBS, arquivo grande e encoding acentuado.
8. **Impressão:** A4, PDF, térmica 58mm, nome/CPF truncado, acentos e reimpressão.
9. **Navegadores/aparelhos:** Chrome/Edge desktop, Chrome Android do coletor, Safari/iOS se houver uso real.
10. **Recuperação:** backup restaurado, deploy revertido, Edge indisponível, Supabase pausado/lento e mensagens compreensíveis.

## 10. Virada atômica e rollback

### 10.1 Pré-condições

- Matriz de paridade assinada, sem defeito bloqueante aberto.
- Migrations necessárias aplicadas e conferidas; nenhuma migration destrutiva na janela.
- Backup recente e restauração testada.
- Domínio, TLS, Auth redirects, Edge Functions, webhooks e e-mails apontando para produção.
- Usuários treinados e desktop/app atuais ainda instalados.
- Janela fora de coleta/fechamento financeiro, com responsável e canal de suporte.

### 10.2 Janela de virada

1. Congelar mudanças de regra e deploy.
2. Backup final e conferência de contagens/totais críticos.
3. Publicar WEB produção e executar smoke test por perfil.
4. Trocar DNS/rota oficial e redirects Auth/portal.
5. Validar login, pessoas, promessa, coleta, recebida, borderô, Pix teste controlado, recibo, chat e relatório.
6. Liberar usuários e monitorar erros, filas, webhooks e logs.
7. Manter desktop/app como contingência por período definido, sem operação paralela rotineira para não criar dois hábitos.

### 10.3 Rollback

- **Cliente:** voltar DNS/rota para portal/desktop oficial; usuários reabrem desktop/app.
- **Dados:** como o banco é o mesmo, não restaurar backup por rollback de cliente. Lançamentos válidos feitos na WEB permanecem.
- **Defeito de regra:** pausar módulo/ação por feature flag, corrigir via RPC/Edge e reconciliar registros afetados com auditoria.
- **Defeito grave de segurança:** revogar sessões/chaves públicas afetadas, tirar WEB do ar, preservar logs e só retornar após correção e novo aceite.
- Critérios objetivos de rollback devem ser definidos antes: login impossível, vazamento entre empresas, total financeiro divergente, coleta/recibo quebrado ou erro repetido sem contorno.

## 11. Decisões do usuário

1. A WEB substitui só o desktop ou também o app do coletor?
2. Portal do doador entra no mesmo domínio/app ou continua separado visualmente?
3. Domínio oficial e subdomínios: `app`, `portal`, `coletor` ou um só?
4. Navegadores/aparelhos obrigatórios, incluindo iPhone?
5. Impressora térmica: modelo, Bluetooth/USB/rede e se é requisito bloqueante.
6. Offline do coletor é bloqueante ou a gestão WEB pode vir primeiro com app Android mantido?
7. Supabase Pro e projeto de homologação entram no orçamento antes da virada?
8. Repositório WEB separado e nome oficial.
9. Quem aceita cada módulo além do dono: financeiro, supervisão coleta, telemarketing, saúde/farmácia?
10. Janela de virada, período de contingência desktop e critério para aposentar Delphi/Android.
11. Fábrica de relatórios precisa paridade total na virada ou pode ser exceção assinada temporária?
12. Migração legada PostgreSQL entra antes, depois ou fora da virada WEB?

## 12. Riscos principais

| Risco | Prob. | Impacto | Mitigação |
|---|---|---|---|
| Regra escondida no Delphi divergir na WEB | Alta | Alto | matriz, testes comparativos, descer regra para servidor |
| RLS permissiva demais para cliente web | Média | Muito alto | auditoria policies e testes negativos por API |
| Fábrica de relatórios virar consulta insegura/lenta | Média | Alto | lista branca tabelas/campos, limites, timeout, perfis |
| Offline PWA perder fila | Média | Alto | IndexedDB, instalação, testes aparelho, manter Android até prova |
| Térmica não funcionar no aparelho | Alta | Médio/alto | prova hardware fase 0; fallback PDF/app |
| Totais BI/financeiro divergirem | Média | Alto | casos dourados e reconciliação automática |
| Sessão web/XSS | Baixa/média | Muito alto | CSP, sanitização, dependências, MFA, expiração |
| Escopo crescer durante migração | Alta | Alto | congelar regras; novidades pós-virada |
| Validação do usuário virar gargalo | Alta | Médio | aceite por fase, roteiros curtos e dados teste prontos |

## 13. Recomendação

Aprovar primeiro a **Fase 0 + fundação**, sem prometer aposentar desktop/app. Ao fim da fundação, revisar estimativa com telas reais de pessoas e captação. A decisão mais importante é o coletor: manter Android reduz risco e prazo; PWA completo é possível, mas exige prova de offline/GPS/térmica no aparelho real.

A migração atômica é recomendada como **virada única após paridade**, não como reescrita apressada. O backend compartilhado torna isso seguro; a disciplina de testes é o que torna a virada realmente atômica.
