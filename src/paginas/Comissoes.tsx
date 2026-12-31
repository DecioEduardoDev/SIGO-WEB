import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import type { Vinculo } from '../lib/sessao';
import { nomeExibicao } from './Pessoas';

interface Linha { nome: string; papel: string; base: number; qtd: number }
const brl = (v: number) => Number(v).toLocaleString('pt-BR',
  { style: 'currency', currency: 'BRL' });

export default function Comissoes({ vinculo }: { vinculo: Vinculo | null }) {
  const hoje = new Date();
  const [inicio, setInicio] = useState(
    new Date(hoje.getFullYear(), hoje.getMonth(), 1).toISOString().slice(0, 10));
  const [fim, setFim] = useState(hoje.toISOString().slice(0, 10));
  const [percentual, setPercentual] = useState('5');
  const [linhas, setLinhas] = useState<Linha[]>([]);
  const [erro, setErro] = useState('');

  async function carregar() {
    if (!supabase || !vinculo) return;
    const fimDia = `${fim}T23:59:59`;
    const [{ data: pagas, error }, { data: coletas }] = await Promise.all([
      supabase.from('doacoes').select('id,valor,operador_user_id')
        .eq('empresa_id', vinculo.empresaId).eq('status', 'pago')
        .gte('pago_em', inicio).lte('pago_em', fimDia).limit(10000),
      supabase.from('coletas').select('doacao_id,coletor_user_id,valor')
        .eq('empresa_id', vinculo.empresaId).eq('status', 'coletado')
        .gte('realizada_em', inicio).lte('realizada_em', fimDia).limit(10000),
    ]);
    if (error) { setErro(error.message); return; }
    const base: Record<string, Linha> = {};
    const somar = (userId: string | null, papel: string, valor: number) => {
      if (!userId) return;
      const chave = `${papel}:${userId}`;
      base[chave] = base[chave] ?? { nome: userId, papel, base: 0, qtd: 0 };
      base[chave].base += Number(valor); base[chave].qtd += 1;
    };
    for (const d of pagas ?? []) somar(d.operador_user_id, 'Telemarketing', d.valor);
    for (const c of coletas ?? []) somar(c.coletor_user_id, 'Coleta', c.valor);
    // Supervisores também comissionam: base da equipe inteira
    const { data: sups } = await supabase.from('usuarios_empresas')
      .select('user_id,perfil').eq('empresa_id', vinculo.empresaId)
      .eq('ativo', true)
      .in('perfil', ['supervisor_telemarketing', 'supervisor_coleta']);
    const totalTele = (pagas ?? []).reduce((s2, d) => s2 + Number(d.valor), 0);
    const totalColeta = (coletas ?? []).reduce((s2, c) => s2 + Number(c.valor), 0);
    for (const sup of sups ?? []) {
      if (sup.perfil === 'supervisor_telemarketing' && totalTele > 0) {
        base[`Supervisor telemarketing:${sup.user_id}`] = {
          nome: sup.user_id, papel: 'Supervisor telemarketing',
          base: totalTele, qtd: (pagas ?? []).length };
      }
      if (sup.perfil === 'supervisor_coleta' && totalColeta > 0) {
        base[`Supervisor coleta:${sup.user_id}`] = {
          nome: sup.user_id, papel: 'Supervisor coleta',
          base: totalColeta, qtd: (coletas ?? []).length };
      }
    }
    const userIds = [...new Set(Object.keys(base).map((k) => k.split(':')[1]))];
    if (userIds.length) {
      const { data: vincs } = await supabase.from('usuarios_empresas')
        .select('user_id,pessoa_id').eq('empresa_id', vinculo.empresaId)
        .in('user_id', userIds);
      const pessoaIds = [...new Set((vincs ?? []).map((v) => v.pessoa_id).filter(Boolean))] as string[];
      let nomes: Record<string, string> = {};
      if (pessoaIds.length) {
        const { data: ps } = await supabase.from('pessoas')
          .select('id,nome,nome_social').in('id', pessoaIds);
        const porPessoa = Object.fromEntries((ps ?? [])
          .map((p) => [p.id, nomeExibicao(p as never)]));
        nomes = Object.fromEntries((vincs ?? [])
          .map((v) => [v.user_id, v.pessoa_id ? (porPessoa[v.pessoa_id] ?? '—') : '—']));
      }
      for (const [chave, linha] of Object.entries(base))
        linha.nome = nomes[chave.split(':')[1]] ?? '—';
    }
    setLinhas(Object.values(base).sort((a, b) => b.base - a.base));
  }
  useEffect(() => { carregar(); }, [inicio, fim, vinculo]);

  const pct = Number(percentual.replace(',', '.')) || 0;

  return (
    <main className="pagina">
      <h2>Comissões</h2>
      <p className="subtitulo">Apuração sobre doações recebidas no período (simulação; fechamento pelas regras/faixas).</p>
      <div className="painel">
        <div className="campos" style={{ gridTemplateColumns: '1fr 1fr 1fr' }}>
          <label>Início<input type="date" value={inicio}
            onChange={(e) => setInicio(e.target.value)} /></label>
          <label>Fim<input type="date" value={fim}
            onChange={(e) => setFim(e.target.value)} /></label>
          <label>Percentual (%)<input value={percentual}
            onChange={(e) => setPercentual(e.target.value)} /></label>
        </div>
        {erro && <p className="erro">{erro}</p>}
        <div className="grade-wrap">
          <table className="grade">
            <thead><tr><th>Beneficiário</th><th>Papel</th><th>Doações</th>
              <th>Base recebida</th><th>Comissão ({pct}%)</th></tr></thead>
            <tbody>
              {linhas.map((l, i) => (
                <tr key={i}><td><b>{l.nome}</b></td>
                  <td><span className="selo-tipo">{l.papel}</span></td>
                  <td>{l.qtd}</td><td>{brl(l.base)}</td>
                  <td><b>{brl(l.base * pct / 100)}</b></td></tr>
              ))}
              {linhas.length === 0 &&
                <tr><td colSpan={5} className="vazio">Nenhuma doação recebida no período.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>
    </main>
  );
}
