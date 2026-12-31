// Matriz inicial de módulos x perfis (Fase 0). Esconder menu não é segurança:
// RLS/RPC/Edge negam no servidor. Ajustar na assinatura da matriz de paridade.
export type Perfil =
  | 'admin' | 'gestor_administrativo' | 'operador_telemarketing'
  | 'supervisor_telemarketing' | 'coletor' | 'supervisor_coleta'
  | 'profissional' | 'farmaceutico' | 'financeiro' | 'auditor'
  | 'suporte_tecnologico';

export interface Modulo { rota: string; nome: string; grupo: string; perfis: Perfil[]; fase: number }

const TODOS: Perfil[] = ['admin','gestor_administrativo','operador_telemarketing','supervisor_telemarketing','coletor','supervisor_coleta','profissional','farmaceutico','financeiro','auditor','suporte_tecnologico'];
const GESTAO: Perfil[] = ['admin','gestor_administrativo','suporte_tecnologico'];

export const MODULOS: Modulo[] = [
  { rota: '/', nome: 'Dashboard', grupo: 'Geral', perfis: TODOS, fase: 1 },
  { rota: '/dashboard', nome: 'Relatórios', grupo: 'Geral', perfis: [...GESTAO,'financeiro','auditor'], fase: 7 },
  { rota: '/pessoas', nome: 'Pessoas', grupo: 'Cadastros', perfis: [...GESTAO,'operador_telemarketing','supervisor_telemarketing','supervisor_coleta'], fase: 2 },
  { rota: '/unidades', nome: 'Unidades', grupo: 'Cadastros', perfis: GESTAO, fase: 2 },
  { rota: '/usuarios', nome: 'Usuários', grupo: 'Cadastros', perfis: ['admin','suporte_tecnologico'], fase: 2 },
  { rota: '/localidades', nome: 'Localidades', grupo: 'Cadastros', perfis: ['admin','suporte_tecnologico'], fase: 2 },
  { rota: '/telemarketing', nome: 'Telemarketing', grupo: 'Captação', perfis: [...GESTAO,'operador_telemarketing','supervisor_telemarketing'], fase: 3 },
  { rota: '/promessas', nome: 'Promessas', grupo: 'Captação', perfis: [...GESTAO,'operador_telemarketing','supervisor_telemarketing'], fase: 3 },
  { rota: '/recebidas', nome: 'Recebidas', grupo: 'Captação', perfis: [...GESTAO,'financeiro','supervisor_telemarketing'], fase: 3 },
  { rota: '/coleta', nome: 'Coleta', grupo: 'Coleta', perfis: [...GESTAO,'supervisor_coleta','coletor'], fase: 4 },
  { rota: '/rota', nome: 'Rota / Mapa', grupo: 'Coleta', perfis: [...GESTAO,'supervisor_coleta','coletor'], fase: 4 },
  { rota: '/vales', nome: 'Vales', grupo: 'Coleta', perfis: [...GESTAO,'supervisor_coleta','coletor','financeiro'], fase: 4 },
  { rota: '/bordero', nome: 'Borderô / Depósito', grupo: 'Coleta', perfis: [...GESTAO,'financeiro','supervisor_coleta'], fase: 4 },
  { rota: '/financeiro', nome: 'Financeiro', grupo: 'Financeiro', perfis: [...GESTAO,'financeiro','auditor'], fase: 5 },
  { rota: '/comissoes', nome: 'Comissões', grupo: 'Financeiro', perfis: [...GESTAO,'financeiro'], fase: 5 },
  { rota: '/fiscal', nome: 'Fiscal / NF-e', grupo: 'Financeiro', perfis: [...GESTAO,'financeiro'], fase: 5 },
  { rota: '/estoque', nome: 'Produtos e Estoque', grupo: 'Operação', perfis: [...GESTAO,'financeiro','farmaceutico'], fase: 5 },
  { rota: '/agenda', nome: 'Agenda e Prontuário', grupo: 'Saúde', perfis: [...GESTAO,'profissional'], fase: 6 },
  { rota: '/farmacia', nome: 'Farmácia', grupo: 'Saúde', perfis: [...GESTAO,'farmaceutico','profissional'], fase: 6 },
  { rota: '/relatorios', nome: 'Relatórios', grupo: 'Relatórios', perfis: [...GESTAO,'financeiro','auditor','supervisor_coleta','supervisor_telemarketing'], fase: 7 },
  { rota: '/fabrica', nome: 'Fábrica de Relatórios', grupo: 'Relatórios', perfis: GESTAO, fase: 7 },
  { rota: '/portal-admin', nome: 'Portal do Doador', grupo: 'Portal', perfis: [...GESTAO,'financeiro'], fase: 8 },
  { rota: '/chat', nome: 'Chat Interno', grupo: 'Comunicação', perfis: TODOS, fase: 9 },
  { rota: '/importacao', nome: 'Importação CSV', grupo: 'Administração', perfis: GESTAO, fase: 9 },
  { rota: '/logs', nome: 'Logs e Auditoria', grupo: 'Administração', perfis: ['admin','auditor','suporte_tecnologico'], fase: 9 },
  { rota: '/configuracoes', nome: 'Configurações', grupo: 'Administração', perfis: ['admin','suporte_tecnologico'], fase: 2 },
];
