import { supabase } from './supabase';
import type { Perfil } from './modulos';

export interface Vinculo {
  empresaId: string;
  empresaNome: string;
  unidadeId: string | null;
  unidadeNome: string;
  perfil: Perfil;
  pessoaId: string | null;
}

export const ROTULO_PERFIL: Record<string, string> = {
  admin: 'Administrador',
  gestor_administrativo: 'Gestor administrativo',
  operador_telemarketing: 'Operador de telemarketing',
  supervisor_telemarketing: 'Supervisor de telemarketing',
  coletor: 'Coletor',
  supervisor_coleta: 'Supervisor de coleta',
  profissional: 'Profissional',
  farmaceutico: 'Farmacêutico',
  financeiro: 'Financeiro',
  auditor: 'Auditor',
  suporte_tecnologico: 'Suporte tecnológico',
};

// Mesma consulta do desktop (uRepoSessao.CarregarVinculosSessao):
// vínculos ativos do usuário, com empresa/unidade embutidas.
export async function carregarVinculos(userId: string): Promise<Vinculo[]> {
  if (!supabase) return [];
  let { data, error } = await supabase
    .from('usuarios_empresas')
    .select('empresa_id, perfil, pessoa_id, unidade_id, empresas(nome), unidades(nome, codigo)')
    .eq('user_id', userId)
    .eq('ativo', true);
  if (error) {
    // Reserva igual à do desktop: consulta simples, nomes por id.
    const simples = await supabase
      .from('usuarios_empresas')
      .select('empresa_id, perfil, pessoa_id, unidade_id')
      .eq('user_id', userId)
      .eq('ativo', true);
    if (simples.error) throw new Error(`vínculo: ${simples.error.message}`);
    data = simples.data as typeof data;
  }
  type Linha = {
    empresa_id: string; perfil: Perfil; pessoa_id: string | null; unidade_id: string | null;
    empresas: { nome: string } | null; unidades: { nome: string; codigo: string } | null;
  };
  const linhas = (data ?? []) as unknown as Linha[];
  // Nomes por id quando o embed não veio (consulta reserva).
  for (const l of linhas) {
    if (!l.empresas?.nome) {
      const { data: emp } = await supabase.from('empresas').select('nome').eq('id', l.empresa_id).maybeSingle();
      if (emp) l.empresas = emp as { nome: string };
    }
    if (l.unidade_id && !l.unidades?.nome) {
      const { data: uni } = await supabase.from('unidades').select('nome, codigo').eq('id', l.unidade_id).maybeSingle();
      if (uni) l.unidades = uni as { nome: string; codigo: string };
    }
  }
  return linhas.map((l) => ({
    empresaId: l.empresa_id,
    empresaNome: l.empresas?.nome ?? 'Empresa',
    unidadeId: l.unidade_id,
    unidadeNome: l.unidades?.nome ?? '',
    perfil: l.perfil,
    pessoaId: l.pessoa_id,
  }));
}
