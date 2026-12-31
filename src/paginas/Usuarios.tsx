import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { ROTULO_PERFIL, type Vinculo } from '../lib/sessao';
import { nomeExibicao } from './Pessoas';

interface Usuario {
  id: string; user_id: string; pessoa_id: string | null; perfil: string;
  unidade_id: string | null; ativo: boolean;
  pessoaNome: string; pessoaEmail: string; unidadeNome: string;
}
const PERFIS = Object.keys(ROTULO_PERFIL);

export default function Usuarios({ vinculo }: { vinculo: Vinculo | null }) {
  const [busca, setBusca] = useState('');
  const [lista, setLista] = useState<Usuario[]>([]);
  const [unidades, setUnidades] = useState<{ id: string; nome: string }[]>([]);
  const [meuId, setMeuId] = useState('');
  const [sel, setSel] = useState<Usuario | null>(null);
  const [editando, setEditando] = useState<Usuario | null>(null);
  const [form, setForm] = useState({ perfil: 'admin', unidade_id: '' });
  const [erro, setErro] = useState(''); const [msg, setMsg] = useState('');

  useEffect(() => {
    if (!supabase || !vinculo) return;
    (async () => {
      const { data: sess } = await supabase!.auth.getSession();
      setMeuId(sess.session?.user.id ?? '');
      const [{ data: vinculos, error }, { data: unis }] = await Promise.all([
        supabase!.from('usuarios_empresas')
          .select('id,user_id,pessoa_id,perfil,unidade_id,ativo')
          .eq('empresa_id', vinculo.empresaId).order('perfil').limit(200),
        supabase!.from('unidades').select('id,nome')
          .eq('empresa_id', vinculo.empresaId).eq('ativo', true).order('nome'),
      ]);
      if (error) { setErro(`Não foi possível carregar usuários: ${error.message}`); return; }
      setUnidades(unis ?? []);
      const uniNome = Object.fromEntries((unis ?? []).map((u) => [u.id, u.nome]));
      const pessoaIds = [...new Set((vinculos ?? []).map((v) => v.pessoa_id).filter(Boolean))] as string[];
      let pessoas: Record<string, { nome: string; nome_social: string | null; email: string | null }> = {};
      if (pessoaIds.length) {
        const { data } = await supabase!.from('pessoas')
          .select('id,nome,nome_social,email').in('id', pessoaIds);
        pessoas = Object.fromEntries((data ?? []).map((p) => [p.id, p]));
      }
      setLista((vinculos ?? []).map((v) => {
        const p = v.pessoa_id ? pessoas[v.pessoa_id] : undefined;
        return { ...v,
          pessoaNome: p ? nomeExibicao(p as never) : 'Sem pessoa vinculada',
          pessoaEmail: p?.email ?? '—',
          unidadeNome: v.unidade_id ? (uniNome[v.unidade_id] ?? '—') : 'Todas' };
      }));
    })();
  }, [vinculo]);

  const visiveis = lista.filter((u) =>
    `${u.pessoaNome} ${u.pessoaEmail} ${ROTULO_PERFIL[u.perfil] ?? u.perfil}`
      .toLowerCase().includes(busca.toLowerCase()));

  function abrirEdicao(u: Usuario) {
    setEditando(u); setSel(null); setErro(''); setMsg('');
    setForm({ perfil: u.perfil, unidade_id: u.unidade_id ?? '' });
  }

  async function salvar() {
    if (!supabase || !editando) return;
    if (editando.user_id === meuId && form.perfil !== 'admin') {
      setErro('Você não pode tirar seu próprio perfil de administrador.'); return;
    }
    const { error } = await supabase.from('usuarios_empresas')
      .update({ perfil: form.perfil, unidade_id: form.unidade_id || null })
      .eq('id', editando.id);
    if (error) { setErro(`Não foi possível salvar: ${error.message}`); return; }
    setLista((l) => l.map((u) => u.id === editando.id
      ? { ...u, perfil: form.perfil, unidade_id: form.unidade_id || null,
          unidadeNome: unidades.find((x) => x.id === form.unidade_id)?.nome ?? 'Todas' } : u));
    setEditando(null); setMsg('Usuário salvo.');
  }

  async function alternarAtivo(u: Usuario) {
    if (!supabase) return;
    if (u.user_id === meuId && u.ativo) { setErro('Você não pode bloquear seu próprio acesso.'); return; }
    const acao = u.ativo ? 'Bloquear' : 'Desbloquear';
    if (!window.confirm(`${acao} o acesso de ${u.pessoaNome}?`)) return;
    const { error } = await supabase.from('usuarios_empresas')
      .update({ ativo: !u.ativo }).eq('id', u.id);
    if (error) { setErro(`Não foi possível ${acao.toLowerCase()}: ${error.message}`); return; }
    setLista((l) => l.map((x) => x.id === u.id ? { ...x, ativo: !x.ativo } : x));
    setMsg(u.ativo ? 'Acesso bloqueado.' : 'Acesso desbloqueado.');
  }

  if (editando) return (
    <main className="pagina">
      <div className="visao-topo">
        <div><h2>Editar Usuário</h2>
          <p className="subtitulo">{editando.pessoaNome} — perfil e unidade do vínculo.</p></div>
        <div className="filtros">
          <button className="btn-exportar" onClick={() => setEditando(null)}>← Voltar</button>
          <button className="btn-salvar" onClick={salvar}>▣ Salvar Alterações</button>
        </div>
      </div>
      {erro && <p className="erro">{erro}</p>}
      <div className="painel" style={{ maxWidth: 640 }}>
        <div className="grafico-titulo">Vínculo</div>
        <div className="campos" style={{ gridTemplateColumns: '1fr' }}>
          <label>Pessoa<input readOnly value={editando.pessoaNome} /></label>
          <label>E-mail<input readOnly value={editando.pessoaEmail} /></label>
          <label>Perfil
            <select value={form.perfil} onChange={(e) => setForm({ ...form, perfil: e.target.value })}>
              {PERFIS.map((p) => <option key={p} value={p}>{ROTULO_PERFIL[p]}</option>)}
            </select></label>
          <label>Unidade
            <select value={form.unidade_id} onChange={(e) => setForm({ ...form, unidade_id: e.target.value })}>
              <option value="">Todas as unidades</option>
              {unidades.map((u) => <option key={u.id} value={u.id}>{u.nome}</option>)}
            </select></label>
        </div>
      </div>
    </main>
  );

  return (
    <main className="pagina">
      <h2>Usuários</h2>
      <p className="subtitulo">Vínculos de acesso à empresa — perfil e unidade de cada login.</p>
      <div className="painel">
        <input className="busca-grande" placeholder="Buscar por nome, e-mail ou perfil…"
          value={busca} onChange={(e) => setBusca(e.target.value)} autoFocus />
        {erro && <p className="erro">{erro}</p>}
        {msg && <p className="delta">{msg}</p>}
        <div className="grade-wrap">
          <table className="grade">
            <thead><tr><th>Nome</th><th>E-mail</th><th>Perfil</th><th>Unidade</th><th>Status</th><th></th></tr></thead>
            <tbody>
              {visiveis.map((u) => (
                <tr key={u.id} onClick={() => setSel(u)}>
                  <td><b>{u.pessoaNome}</b>{u.user_id === meuId ? ' (você)' : ''}</td>
                  <td>{u.pessoaEmail}</td>
                  <td><span className="selo-tipo">{ROTULO_PERFIL[u.perfil] ?? u.perfil}</span></td>
                  <td>{u.unidadeNome}</td>
                  <td><span className="selo-status">{u.ativo ? 'Ativo' : 'Bloqueado'}</span></td>
                  <td className="acoes">
                    <button title="Editar" onClick={(e) => { e.stopPropagation(); abrirEdicao(u); }}>✎</button>
                    <button title={u.ativo ? 'Bloquear' : 'Desbloquear'} className={u.ativo ? 'perigo' : ''}
                      onClick={(e) => { e.stopPropagation(); alternarAtivo(u); }}>{u.ativo ? '⦸' : '✓'}</button>
                  </td>
                </tr>
              ))}
              {visiveis.length === 0 && <tr><td colSpan={6} className="vazio">Nenhum usuário encontrado.</td></tr>}
            </tbody>
          </table>
        </div>
        <p className="subtitulo">{visiveis.length} registro(s) · criar login novo entra na próxima etapa (Edge Function criar-usuario)</p>
      </div>
      {sel && (
        <div className="modal-fundo" onClick={() => setSel(null)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="grafico-titulo">{sel.pessoaNome} <span className="selo">somente leitura</span>
              <button className="modal-fechar" onClick={() => setSel(null)}>✕</button></div>
            <div className="campos">
              <label>E-mail<input readOnly value={sel.pessoaEmail} /></label>
              <label>Perfil<input readOnly value={ROTULO_PERFIL[sel.perfil] ?? sel.perfil} /></label>
              <label>Unidade<input readOnly value={sel.unidadeNome} /></label>
              <label>Status<input readOnly value={sel.ativo ? 'Ativo' : 'Bloqueado'} /></label>
            </div>
            <div style={{ display: 'flex', gap: 10 }}>
              <button className="btn-salvar" onClick={() => abrirEdicao(sel)}>✎ Editar</button>
              <button className="btn-exportar" onClick={() => setSel(null)}>Fechar</button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
