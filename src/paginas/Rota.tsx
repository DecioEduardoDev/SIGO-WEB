import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import type { Vinculo } from '../lib/sessao';
import { nomeExibicao } from './Pessoas';

interface Parada { id: string; doadorNome: string; endereco: string;
  valor: number; status: string; coletorNome: string }
const brl = (v: number) => Number(v).toLocaleString('pt-BR',
  { style: 'currency', currency: 'BRL' });

export default function Rota({ vinculo }: { vinculo: Vinculo | null }) {
  const [data, setData] = useState(new Date().toISOString().slice(0, 10));
  const [paradas, setParadas] = useState<Parada[]>([]);
  const [erro, setErro] = useState('');

  async function carregar() {
    if (!supabase || !vinculo) return;
    const { data: cols, error } = await supabase.from('coletas')
      .select('id,doador_pessoa_id,coletor_user_id,valor,status,agendada_para')
      .eq('empresa_id', vinculo.empresaId)
      .in('status', ['pendente', 'em_rota'])
      .lte('agendada_para', data).order('agendada_para').limit(300);
    if (error) { setErro(error.message); return; }
    const pessoaIds = [...new Set((cols ?? []).map((c) => c.doador_pessoa_id))];
    let pessoas: Record<string, { nome: string; endereco: string }> = {};
    if (pessoaIds.length) {
      const { data: ps } = await supabase.from('pessoas')
        .select('id,nome,nome_social,endereco').in('id', pessoaIds);
      pessoas = Object.fromEntries((ps ?? []).map((p) => {
        const e = (p.endereco ?? {}) as Record<string, string>;
        return [p.id, { nome: nomeExibicao(p as never),
          endereco: [e.logradouro, e.numero, e.bairro,
            e.cidade && e.uf ? `${e.cidade}/${e.uf}` : e.cidade]
            .filter(Boolean).join(', ') || 'Endereço não cadastrado' }];
      }));
    }
    const { data: vincs } = await supabase.from('usuarios_empresas')
      .select('user_id,pessoa_id').eq('empresa_id', vinculo.empresaId)
      .in('perfil', ['coletor', 'supervisor_coleta']);
    const colPessoaIds = [...new Set((vincs ?? []).map((v) => v.pessoa_id).filter(Boolean))] as string[];
    let colNomes: Record<string, string> = {};
    if (colPessoaIds.length) {
      const { data: ps } = await supabase.from('pessoas')
        .select('id,nome,nome_social').in('id', colPessoaIds);
      const porPessoa = Object.fromEntries((ps ?? [])
        .map((p) => [p.id, nomeExibicao(p as never)]));
      colNomes = Object.fromEntries((vincs ?? [])
        .map((v) => [v.user_id, v.pessoa_id ? (porPessoa[v.pessoa_id] ?? '—') : '—']));
    }
    setParadas((cols ?? []).map((c) => ({
      id: c.id, valor: c.valor, status: c.status,
      doadorNome: pessoas[c.doador_pessoa_id]?.nome ?? '—',
      endereco: pessoas[c.doador_pessoa_id]?.endereco ?? '—',
      coletorNome: c.coletor_user_id ? (colNomes[c.coletor_user_id] ?? '—') : 'Sem coletor',
    })).sort((a, b) => a.coletorNome.localeCompare(b.coletorNome)
      || a.endereco.localeCompare(b.endereco)));
  }
  useEffect(() => { carregar(); }, [data, vinculo]);

  function abrirRota(coletor: string) {
    const enderecos = paradas.filter((p) => p.coletorNome === coletor)
      .map((p) => encodeURIComponent(p.endereco));
    if (!enderecos.length) return;
    window.open(`https://www.google.com/maps/dir/${enderecos.join('/')}`, '_blank');
  }

  const coletores = [...new Set(paradas.map((p) => p.coletorNome))];

  return (
    <main className="pagina">
      <h2>Rota / Mapa</h2>
      <p className="subtitulo">Coletas pendentes até a data, agrupadas por coletor e ordenadas por endereço.</p>
      <div className="painel">
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'end' }}>
          <label style={{ display: 'grid', gap: 4, fontWeight: 600 }}>Data
            <input type="date" className="busca-grande" value={data}
              onChange={(e) => setData(e.target.value)} /></label>
          {coletores.filter((c) => c !== 'Sem coletor').map((c) => (
            <button key={c} className="btn-salvar" onClick={() => abrirRota(c)}>
              🗺 Rota de {c}</button>
          ))}
        </div>
        {erro && <p className="erro">{erro}</p>}
        <div className="grade-wrap">
          <table className="grade">
            <thead><tr><th>#</th><th>Coletor</th><th>Doador</th><th>Endereço</th>
              <th>Valor</th><th>Status</th></tr></thead>
            <tbody>
              {paradas.map((p, i) => (
                <tr key={p.id}><td>{i + 1}</td><td>{p.coletorNome}</td>
                  <td><b>{p.doadorNome}</b></td><td>{p.endereco}</td>
                  <td>{brl(p.valor)}</td>
                  <td><span className="selo-status">{p.status.replace('_', ' ')}</span></td></tr>
              ))}
              {paradas.length === 0 &&
                <tr><td colSpan={6} className="vazio">Nenhuma coleta pendente até esta data.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>
    </main>
  );
}
