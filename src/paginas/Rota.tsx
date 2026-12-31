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
  const [chegadas, setChegadas] = useState<{ id: string; coleta_id: string;
    clicado_em: string; latitude: number | null; longitude: number | null;
    precisao_metros: number | null; fonte_localizacao: string }[]>([]);
  const [chegadaSel, setChegadaSel] = useState<string>('');

  async function carregar() {
    if (!supabase || !vinculo) return;
    let consulta = supabase.from('coletas')
      .select('id,doador_pessoa_id,coletor_user_id,valor,status,agendada_para')
      .eq('empresa_id', vinculo.empresaId)
      .in('status', ['pendente', 'em_rota'])
      .lte('agendada_para', data);
    if (vinculo.perfil === 'coletor') {
      const { data: sess } = await supabase.auth.getSession();
      consulta = consulta.eq('coletor_user_id', sess.session?.user.id ?? '');
    }
    const { data: cols, error } = await consulta
      .order('agendada_para').limit(300);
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
    const ordemSalva: string[] = JSON.parse(
      localStorage.getItem(`sigo-rota-${data}`) ?? '[]');
    setParadas((cols ?? []).map((c) => ({
      id: c.id, valor: c.valor, status: c.status,
      doadorNome: pessoas[c.doador_pessoa_id]?.nome ?? '—',
      endereco: pessoas[c.doador_pessoa_id]?.endereco ?? '—',
      coletorNome: c.coletor_user_id ? (colNomes[c.coletor_user_id] ?? '—') : 'Sem coletor',
    })).sort((a, b) => {
      const ia = ordemSalva.indexOf(a.id); const ib = ordemSalva.indexOf(b.id);
      if (ia >= 0 || ib >= 0) return (ia < 0 ? 999 : ia) - (ib < 0 ? 999 : ib);
      return a.coletorNome.localeCompare(b.coletorNome)
        || a.endereco.localeCompare(b.endereco);
    }));
  }
  useEffect(() => { carregar(); }, [data, vinculo]);
  useEffect(() => {
    if (!supabase || !vinculo) return;
    if (!['admin', 'gestor_administrativo', 'supervisor_coleta',
      'suporte_tecnologico'].includes(vinculo.perfil)) return;
    supabase.from('coletor_chegadas')
      .select('id,coleta_id,clicado_em,latitude,longitude,precisao_metros,fonte_localizacao')
      .eq('empresa_id', vinculo.empresaId)
      .gte('clicado_em', data).lte('clicado_em', `${data}T23:59:59`)
      .order('clicado_em', { ascending: false }).limit(200)
      .then(({ data: chs }) => setChegadas(chs ?? []));
  }, [data, vinculo]);

  function abrirRota(coletor: string) {
    const enderecos = paradas.filter((p) => p.coletorNome === coletor)
      .map((p) => encodeURIComponent(p.endereco));
    if (!enderecos.length) return;
    window.open(`https://www.google.com/maps/dir/${enderecos.join('/')}`, '_blank');
  }

  const coletores = [...new Set(paradas.map((p) => p.coletorNome))];

  function reordenar(de: number, para: number) {
    if (de === para || para < 0 || para >= paradas.length) return;
    const nova = [...paradas];
    const [item] = nova.splice(de, 1);
    nova.splice(para, 0, item);
    setParadas(nova);
    localStorage.setItem(`sigo-rota-${data}`,
      JSON.stringify(nova.map((p) => p.id)));
    const sb = supabase;
    if (sb) nova.forEach((p, idx) => {
      sb.from('coletas').update({ ordem_rota: idx + 1 })
        .eq('id', p.id).then(() => undefined);
    });
  }

  function mover(i: number, direcao: -1 | 1) {
    const j = i + direcao;
    if (j < 0 || j >= paradas.length) return;
    const nova = [...paradas];
    [nova[i], nova[j]] = [nova[j], nova[i]];
    setParadas(nova);
    localStorage.setItem(`sigo-rota-${data}`,
      JSON.stringify(nova.map((p) => p.id)));
    // Persiste ordem_rota quando a coluna existir (0034)
    const sb = supabase;
    if (sb) {
      nova.forEach((p, idx) => {
        sb.from('coletas').update({ ordem_rota: idx + 1 })
          .eq('id', p.id).then(() => undefined);
      });
    }
  }

  return (
    <main className="pagina">
      <h2>Rota / Mapa</h2>
      <p className="subtitulo">Coletas pendentes até a data. Arraste as linhas (⠿) para movimentar e customizar a ordem da rota.</p>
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
              <th>Valor</th><th>Status</th><th>Ordem</th></tr></thead>
            <tbody>
              {paradas.map((p, i) => (
                <tr key={p.id} draggable
                  onDragStart={(e) => e.dataTransfer.setData('text/plain', String(i))}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault();
                    reordenar(Number(e.dataTransfer.getData('text/plain')), i);
                  }}
                  style={{ cursor: 'grab' }}
                  title="Arraste para movimentar na rota">
                  <td>⠿ {i + 1}</td><td>{p.coletorNome}</td>
                  <td><b>{p.doadorNome}</b></td><td>{p.endereco}</td>
                  <td>{brl(p.valor)}</td>
                  <td><span className="selo-status">{p.status.replace('_', ' ')}</span></td>
                  <td className="acoes">
                    <button title="Subir na rota" onClick={() => mover(i, -1)}>↑</button>
                    <button title="Descer na rota" onClick={() => mover(i, 1)}>↓</button>
                  </td></tr>
              ))}
              {paradas.length === 0 &&
                <tr><td colSpan={7} className="vazio">Nenhuma coleta pendente até esta data.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>
      {['admin', 'gestor_administrativo', 'supervisor_coleta',
        'suporte_tecnologico'].includes(vinculo?.perfil ?? '') && (
        <div className="painel" style={{ marginTop: 14 }}>
          <h3>Mapa da chegada (Cheguei)</h3>
          <p className="subtitulo">Horário e GPS do clique do coletor — só gestão.</p>
          {!chegadas.length && <p>Nenhuma chegada registrada nesta data.</p>}
          <table className="grade">
            <thead><tr><th>Horário</th><th>Precisão</th><th>Fonte</th>
              <th>Mapa</th></tr></thead>
            <tbody>
              {chegadas.map((ch) => (
                <tr key={ch.id}>
                  <td>{new Date(ch.clicado_em).toLocaleString('pt-BR')}</td>
                  <td>{ch.precisao_metros != null
                    ? `${Math.round(ch.precisao_metros)} m` : '—'}</td>
                  <td>{ch.fonte_localizacao}</td>
                  <td>{ch.latitude != null && ch.longitude != null ? (<>
                    <button className="btn-claro"
                      onClick={() => setChegadaSel(
                        chegadaSel === ch.id ? '' : ch.id)}>🗺 Ver no mapa</button>{' '}
                    <a target="_blank" rel="noreferrer"
                      href={`https://www.google.com/maps/search/?api=1&query=${ch.latitude},${ch.longitude}`}>
                      Abrir no Google Maps</a>
                  </>) : 'sem coordenadas'}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {chegadas.filter((ch) => ch.id === chegadaSel
            && ch.latitude != null && ch.longitude != null).map((ch) => (
            <iframe key={ch.id} title="Mapa da chegada"
              style={{ width: '100%', height: 360, border: 0, marginTop: 12 }}
              src={`https://www.openstreetmap.org/export/embed.html?bbox=${(ch.longitude! - 0.005)},${(ch.latitude! - 0.003)},${(ch.longitude! + 0.005)},${(ch.latitude! + 0.003)}&layer=mapnik&marker=${ch.latitude},${ch.longitude}`} />
          ))}
        </div>
      )}
    </main>
  );
}
