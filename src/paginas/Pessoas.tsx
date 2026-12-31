import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import type { Vinculo } from '../lib/sessao';

interface Pessoa {
  id: string; nome: string; nome_social: string | null; tipos: string[];
  documento_mascara: string | null; email: string | null;
  telefone: string | null; celular: string | null; ativo: boolean; setor_id: string | null;
}

const TIPOS: [string, string][] = [
  ['', 'Todas'], ['doador', 'Doadores'], ['atendido', 'Atendidos'],
  ['funcionario', 'Funcionários'], ['voluntario', 'Voluntários'],
  ['prestador_fornecedor', 'Prestadores/Fornecedores'], ['profissional', 'Profissionais'],
];
const ROTULO: Record<string, string> = Object.fromEntries(TIPOS.slice(1).map(([k, v]) => [k, v.replace(/s$/, '')]));

const ROTULOS_CORROMPIDOS = ['cpf *', 'cnpj *', 'nome social', 'nome *', 'cpf', 'cnpj'];
export function nomeExibicao(p: Pessoa): string {
  const social = (p.nome_social ?? '').trim();
  if (social && !ROTULOS_CORROMPIDOS.includes(social.toLowerCase())) return social;
  const nome = (p.nome ?? '').trim();
  if (nome && !ROTULOS_CORROMPIDOS.includes(nome.toLowerCase())) return nome;
  return 'Nome a corrigir';
}

export default function Pessoas({ vinculo }: { vinculo: Vinculo | null }) {
  const [busca, setBusca] = useState('');
  const [tipo, setTipo] = useState('');
  const [lista, setLista] = useState<Pessoa[]>([]);
  const [sel, setSel] = useState<Pessoa | null>(null);
  const [erro, setErro] = useState('');
  const [carregando, setCarregando] = useState(false);
  const [setores, setSetores] = useState<Record<string, string>>({});
  const [editando, setEditando] = useState<Pessoa | null>(null);
  const [form, setForm] = useState({ nome: '', nome_social: '', email: '', celular: '', telefone: '' });
  const [msg, setMsg] = useState('');

  useEffect(() => {
    if (!supabase || !vinculo) return;
    supabase.from('setores').select('id,nome').eq('empresa_id', vinculo.empresaId)
      .then(({ data }) => setSetores(Object.fromEntries((data ?? []).map((x) => [x.id, x.nome]))));
  }, [vinculo]);

  function abrirEdicao(p: Pessoa) {
    setEditando(p); setSel(null);
    setForm({ nome: nomeExibicao(p) === 'Nome a corrigir' ? '' : p.nome,
      nome_social: ROTULOS_CORROMPIDOS.includes((p.nome_social ?? '').trim().toLowerCase()) ? '' : (p.nome_social ?? ''),
      email: p.email ?? '', celular: p.celular ?? '', telefone: p.telefone ?? '' });
  }

  async function salvar() {
    if (!supabase || !editando) return;
    if (!form.nome.trim()) { setErro('Informe o nome.'); return; }
    const { error } = await supabase.from('pessoas').update({
      nome: form.nome.trim().toUpperCase(),
      nome_social: form.nome_social.trim() ? form.nome_social.trim().toUpperCase() : null,
      email: form.email.trim() || null,
      celular: form.celular.trim() || null,
      telefone: form.telefone.trim() || null,
    }).eq('id', editando.id);
    if (error) { setErro(`Não foi possível salvar: ${error.message}`); return; }
    setLista((l) => l.map((p) => p.id === editando.id ? { ...p, nome: form.nome.trim().toUpperCase(),
      nome_social: form.nome_social.trim().toUpperCase() || null, email: form.email || null,
      celular: form.celular || null, telefone: form.telefone || null } : p));
    setEditando(null); setErro(''); setMsg('Pessoa salva.');
  }

  async function inativar(p: Pessoa) {
    if (!supabase) return;
    if (!window.confirm(`Inativar ${nomeExibicao(p)}? Ela sai das listas, sem apagar o histórico.`)) return;
    const { error } = await supabase.from('pessoas').update({ ativo: false }).eq('id', p.id);
    if (error) { setErro(`Não foi possível inativar: ${error.message}`); return; }
    setLista((l) => l.filter((x) => x.id !== p.id));
    setMsg('Pessoa inativada.');
  }

  useEffect(() => {
    if (!supabase || !vinculo) return;
    const t = setTimeout(async () => {
      setCarregando(true);
      let q = supabase!.from('pessoas')
        .select('id,nome,nome_social,tipos,documento_mascara,email,telefone,celular,ativo,setor_id')
        .eq('empresa_id', vinculo.empresaId).eq('ativo', true)
        .order('nome').limit(100);
      if (tipo) q = q.contains('tipos', [tipo]);
      const termo = busca.trim();
      if (termo) q = q.or(`nome.ilike.*${termo}*,nome_social.ilike.*${termo}*,email.ilike.*${termo}*`);
      const { data, error } = await q;
      setCarregando(false);
      if (error) { setErro(`Não foi possível carregar pessoas: ${error.message}`); return; }
      setErro('');
      setLista((data ?? []) as Pessoa[]);
    }, 300);
    return () => clearTimeout(t);
  }, [vinculo, busca, tipo]);

  return (
    <main className="pagina">
      <h2>Pessoas</h2>
      <p className="subtitulo">Cadastro da empresa — somente leitura nesta etapa. Edição entra com a paridade do desktop.</p>
      <div className="abas">
        {TIPOS.map(([k, v]) => (
          <button key={k} className={tipo === k ? 'aba ativa' : 'aba'} onClick={() => setTipo(k)}>{v}</button>
        ))}
      </div>
      <div className="painel">
        <input className="busca-grande" placeholder="Buscar por nome, nome social ou e-mail…"
          value={busca} onChange={(e) => setBusca(e.target.value)} autoFocus />
        {erro && <p className="erro">{erro}</p>}
        {msg && <p className="delta">{msg}</p>}
        <div className="grade-wrap">
          <table className="grade">
            <thead><tr><th>Nome</th><th>Documento</th><th>Tipos</th><th>Setor</th><th>Contato</th><th>Status</th><th></th></tr></thead>
            <tbody>
              {lista.map((p) => (
                <tr key={p.id} className={sel?.id === p.id ? 'selecionada' : ''} onClick={() => setSel(p)}>
                  <td><b>{nomeExibicao(p)}</b></td>
                  <td>{p.documento_mascara ?? '—'}</td>
                  <td>{(p.tipos ?? []).map((t) => <span key={t} className="selo-tipo">{ROTULO[t] ?? t}</span>)}</td>
                  <td>{p.setor_id ? (setores[p.setor_id] ?? '—') : 'Sem setor'}</td>
                  <td>{p.email ?? p.celular ?? p.telefone ?? '—'}</td>
                  <td><span className="selo-status">{p.ativo ? 'Ativo' : 'Inativo'}</span></td>
                  <td className="acoes">
                    <button title="Editar" onClick={(e) => { e.stopPropagation(); abrirEdicao(p); }}>✎</button>
                    <button title="Inativar" className="perigo" onClick={(e) => { e.stopPropagation(); inativar(p); }}>🗑</button>
                  </td>
                </tr>
              ))}
              {lista.length === 0 && (
                <tr><td colSpan={7} className="vazio">{carregando ? 'Carregando…' : 'Nenhuma pessoa encontrada.'}</td></tr>
              )}
            </tbody>
          </table>
        </div>
        <p className="subtitulo">{lista.length} registro(s){lista.length === 100 ? ' (primeiros 100 — refine a busca)' : ''}</p>
      </div>
      {sel && (
        <div className="painel detalhe">
          <div className="grafico-titulo">{nomeExibicao(sel)} <span className="selo">somente leitura</span></div>
          <div className="campos">
            <label>Nome<input readOnly value={sel.nome} /></label>
            <label>Nome social<input readOnly value={sel.nome_social ?? ''} /></label>
            <label>Documento<input readOnly value={sel.documento_mascara ?? ''} /></label>
            <label>Tipos<input readOnly value={(sel.tipos ?? []).map((t) => ROTULO[t] ?? t).join(', ')} /></label>
            <label>Celular<input readOnly value={sel.celular ?? ''} /></label>
            <label>Telefone<input readOnly value={sel.telefone ?? ''} /></label>
            <label>E-mail<input readOnly value={sel.email ?? ''} /></label>
          </div>
          <button className="btn-exportar" onClick={() => setSel(null)}>Fechar</button>
        </div>
      )}
      {editando && (
        <div className="painel detalhe">
          <div className="grafico-titulo">Editar pessoa</div>
          <div className="campos">
            <label>Nome *<input value={form.nome} onChange={(e) => setForm({ ...form, nome: e.target.value })} /></label>
            <label>Nome social<input value={form.nome_social} onChange={(e) => setForm({ ...form, nome_social: e.target.value })} /></label>
            <label>Celular<input value={form.celular} onChange={(e) => setForm({ ...form, celular: e.target.value })} /></label>
            <label>Telefone<input value={form.telefone} onChange={(e) => setForm({ ...form, telefone: e.target.value })} /></label>
            <label>E-mail<input value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></label>
          </div>
          <div style={{ display: 'flex', gap: 10 }}>
            <button className="btn-entrar" style={{ width: 'auto', padding: '9px 22px' }} onClick={salvar}>Gravar</button>
            <button className="btn-exportar" onClick={() => setEditando(null)}>Cancelar</button>
          </div>
        </div>
      )}
    </main>
  );
}
