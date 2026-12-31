import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import type { Vinculo } from '../lib/sessao';
import { nomeExibicao } from './Pessoas';

type Aba = 'setores' | 'bairros' | 'cidades' | 'estados' | 'logradouros';
interface Linha { id: string; nome: string; extra: string; ativo: boolean; bruto: Record<string, unknown> }

const ABAS: [Aba, string][] = [
  ['setores', 'Setores'], ['bairros', 'Bairros'], ['cidades', 'Cidades'],
  ['estados', 'Estados'], ['logradouros', 'Logradouros'],
];

export default function Localidades({ vinculo }: { vinculo: Vinculo | null }) {
  const [aba, setAba] = useState<Aba>('setores');
  const [busca, setBusca] = useState('');
  const [lista, setLista] = useState<Linha[]>([]);
  const [novo, setNovo] = useState('');
  const [erro, setErro] = useState(''); const [msg, setMsg] = useState('');
  const [coletores, setColetores] = useState<{ pessoa_id: string; nome: string }[]>([]);
  const [editando, setEditando] = useState<{ id: string; nome: string;
    detalhe: string } | null>(null);

  async function carregar() {
    if (!supabase || !vinculo) return;
    setErro('');
    let q;
    if (aba === 'setores') q = supabase.from('setores').select('id,nome,ativo,coletor_pessoa_id')
      .eq('empresa_id', vinculo.empresaId).order('nome').limit(500);
    else if (aba === 'bairros') q = supabase.from('bairros')
      .select('id,nome,cidade,uf,ativo').order('nome').limit(500);
    else if (aba === 'cidades') q = supabase.from('cidades')
      .select('id,nome,codigo_ibge,ativo').order('nome').limit(500);
    else if (aba === 'estados') q = supabase.from('estados')
      .select('id,uf,nome,codigo_ibge,ativo').order('nome').limit(100);
    else q = supabase.from('logradouros').select('id,nome,cep,ativo')
      .order('nome').limit(500);
    const { data, error } = await q;
    if (error) { setErro(`Não foi possível carregar: ${error.message}`); setLista([]); return; }
    if (aba === 'setores') {
      const { data: cols } = await supabase.from('usuarios_empresas')
        .select('pessoa_id').eq('empresa_id', vinculo.empresaId).eq('ativo', true)
        .in('perfil', ['coletor', 'supervisor_coleta']);
      const ids = [...new Set((cols ?? []).map((c) => c.pessoa_id).filter(Boolean))] as string[];
      if (ids.length) {
        const { data: ps } = await supabase.from('pessoas')
          .select('id,nome,nome_social').in('id', ids);
        setColetores((ps ?? []).map((p) => ({ pessoa_id: p.id,
          nome: nomeExibicao(p as never) })));
      }
    }
    setLista((data ?? []).map((r: Record<string, unknown>) => ({
      id: String(r.id), nome: String(r.nome ?? ''),
      extra: aba === 'bairros' ? `${r.cidade ?? ''}/${r.uf ?? ''}`
        : aba === 'estados' ? `${r.uf ?? ''} · IBGE ${r.codigo_ibge ?? '—'}`
        : aba === 'cidades' ? `IBGE ${r.codigo_ibge ?? '—'}`
        : aba === 'logradouros' ? `CEP ${r.cep ?? '—'}`
        : aba === 'setores' ? String(r.coletor_pessoa_id ?? '') : '—',
      ativo: r.ativo !== false, bruto: r,
    })));
  }
  useEffect(() => { carregar(); }, [aba, vinculo]);

  const visiveis = lista.filter((l) =>
    `${l.nome} ${l.extra}`.toLowerCase().includes(busca.toLowerCase()));

  async function cadastrar() {
    if (!supabase || !vinculo || !novo.trim()) return;
    const nome = novo.trim().toUpperCase();
    const corpo: Record<string, unknown> = aba === 'setores'
      ? { nome, empresa_id: vinculo.empresaId, ativo: true }
      : { nome, ativo: true };
    const { error } = await supabase.from(aba).insert(corpo);
    if (error) { setErro(`Não foi possível cadastrar: ${error.message}`); return; }
    setNovo(''); setMsg('Cadastrado.'); carregar();
  }

  async function salvarEdicao() {
    if (!supabase || !editando || !editando.nome.trim()) return;
    const nome = editando.nome.trim().toUpperCase();
    const corpo: Record<string, unknown> = { nome };
    const d = editando.detalhe.trim();
    if (aba === 'bairros') {
      const [cidade, uf] = d.split('/').map((x) => x.trim().toUpperCase());
      corpo.cidade = cidade || null; corpo.uf = uf || null;
    } else if (aba === 'estados') {
      const [uf, ibge] = d.split('·').map((x) => x.replace('IBGE', '').trim());
      corpo.uf = (uf || '').toUpperCase() || null;
      corpo.codigo_ibge = ibge && ibge !== '—' ? ibge : null;
    } else if (aba === 'cidades') {
      const ibge = d.replace('IBGE', '').trim();
      corpo.codigo_ibge = ibge && ibge !== '—' ? ibge : null;
    } else if (aba === 'logradouros') {
      const cep = d.replace('CEP', '').trim();
      corpo.cep = cep && cep !== '—' ? cep : null;
    }
    const { error } = await supabase.from(aba).update(corpo).eq('id', editando.id);
    if (error) { setErro(`Não foi possível salvar: ${error.message}`); return; }
    setLista((x) => x.map((i) => i.id === editando.id ? { ...i, nome, extra: editando.detalhe } : i));
    setEditando(null); setMsg('Salvo.');
  }

  async function alternar(l: Linha) {
    if (!supabase) return;
    if (!window.confirm(`${l.ativo ? 'Inativar' : 'Reativar'} ${l.nome}?`)) return;
    const { error } = await supabase.from(aba).update({ ativo: !l.ativo }).eq('id', l.id);
    if (error) { setErro(`Não foi possível: ${error.message}`); return; }
    setLista((x) => x.map((i) => i.id === l.id ? { ...i, ativo: !i.ativo } : i));
  }

  return (
    <main className="pagina">
      <h2>Localidades</h2>
      <p className="subtitulo">Setores da empresa e catálogo global de localidades (compartilhado entre empresas).</p>
      <div className="abas">
        {ABAS.map(([k, v]) => (
          <button key={k} className={aba === k ? 'aba ativa' : 'aba'}
            onClick={() => setAba(k)}>{v}</button>
        ))}
      </div>
      <div className="painel">
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <input className="busca-grande" style={{ flex: 2 }} placeholder="Buscar…"
            value={busca} onChange={(e) => setBusca(e.target.value)} />
          <input className="busca-grande" style={{ flex: 2 }}
            placeholder={`Novo ${ABAS.find(([k]) => k === aba)?.[1].slice(0, -1).toLowerCase()}…`}
            value={novo} onChange={(e) => setNovo(e.target.value)} />
          <button className="btn-salvar" onClick={cadastrar}>＋ Cadastrar</button>
        </div>
        {erro && <p className="erro">{erro}</p>}
        {msg && <p className="delta">{msg}</p>}
        <div className="grade-wrap">
          <table className="grade">
            <thead><tr><th>Nome</th><th>{aba === 'setores' ? 'Coletor responsável' : 'Detalhe'}</th><th>Status</th><th></th></tr></thead>
            <tbody>
              {visiveis.map((l) => (
                <tr key={l.id}>
                  <td>{editando?.id === l.id
                    ? <input autoFocus value={editando.nome} style={{ width: '100%' }}
                        onChange={(e) => setEditando({ ...editando, nome: e.target.value })}
                        onKeyDown={(e) => { if (e.key === 'Enter') salvarEdicao();
                          if (e.key === 'Escape') setEditando(null); }} />
                    : <b>{l.nome}</b>}</td>
                  <td>{aba === 'setores' ? (
                    <select value={l.extra} title="Coletor responsável pelo setor"
                      onChange={async (e) => {
                        if (!supabase) return;
                        const { error } = await supabase.from('setores')
                          .update({ coletor_pessoa_id: e.target.value || null })
                          .eq('id', l.id);
                        if (error) { setErro(error.message); return; }
                        setMsg('Coletor responsável do setor salvo.');
                        setLista((x) => x.map((i) => i.id === l.id
                          ? { ...i, extra: e.target.value } : i));
                      }}>
                      <option value="">Coletor responsável…</option>
                      {coletores.map((c) =>
                        <option key={c.pessoa_id} value={c.pessoa_id}>{c.nome}</option>)}
                    </select>
                  ) : editando?.id === l.id
                    ? <input value={editando.detalhe} style={{ width: '100%' }}
                        onChange={(e) => setEditando({ ...editando, detalhe: e.target.value })}
                        onKeyDown={(e) => { if (e.key === 'Enter') salvarEdicao();
                          if (e.key === 'Escape') setEditando(null); }} />
                    : l.extra}</td>
                  <td><span className="selo-status">{l.ativo ? 'Ativo' : 'Inativo'}</span></td>
                  <td className="acoes">
                    {editando?.id === l.id ? (
                      <>
                        <button title="Salvar" onClick={salvarEdicao}>✓</button>
                        <button title="Cancelar" onClick={() => setEditando(null)}>✕</button>
                      </>
                    ) : (
                      <button title="Editar" onClick={() => setEditando({ id: l.id, nome: l.nome, detalhe: l.extra })}>✎</button>
                    )}
                    <button title={l.ativo ? 'Inativar' : 'Reativar'}
                      className={l.ativo ? 'perigo' : ''} onClick={() => alternar(l)}>
                      {l.ativo ? '🗑' : '✓'}</button>
                  </td>
                </tr>
              ))}
              {visiveis.length === 0 &&
                <tr><td colSpan={4} className="vazio">Nenhum registro encontrado.</td></tr>}
            </tbody>
          </table>
        </div>
        <p className="subtitulo">{visiveis.length} registro(s)</p>
      </div>
    </main>
  );
}
