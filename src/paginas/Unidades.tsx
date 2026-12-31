import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import type { Vinculo } from '../lib/sessao';
import { mascaraTelefone, mascaraTelefoneDigitando } from '../lib/formato';

interface Unidade {
  id: string; nome: string; codigo: string | null; cnpj: string | null;
  matriz: boolean; ativo: boolean; telefone: string | null; email: string | null;
  endereco: Record<string, string> | null;
}
const mascaraCnpj = (v: string | null) => {
  const d = (v ?? '').replace(/\D/g, '');
  return d.length === 14 ? `**.${d.slice(2, 5)}.***/****-${d.slice(12)}` : (v ?? '—');
};

export default function Unidades({ vinculo }: { vinculo: Vinculo | null }) {
  const [busca, setBusca] = useState('');
  const [lista, setLista] = useState<Unidade[]>([]);
  const [sel, setSel] = useState<Unidade | null>(null);
  const [editando, setEditando] = useState<Unidade | null>(null);
  const [form, setForm] = useState({ nome: '', codigo: '', telefone: '', email: '',
    logradouro: '', numero: '', complemento: '', bairro: '', cep: '', cidade: '', uf: '', responsavel: '' });
  const [erro, setErro] = useState(''); const [msg, setMsg] = useState('');

  useEffect(() => {
    if (!supabase || !vinculo) return;
    const t = setTimeout(async () => {
      let q = supabase!.from('unidades')
        .select('id,nome,codigo,cnpj,matriz,ativo,telefone,email,endereco')
        .eq('empresa_id', vinculo.empresaId).eq('ativo', true)
        .order('matriz', { ascending: false }).order('nome').limit(100);
      const termo = busca.trim();
      if (termo) q = q.or(`nome.ilike.*${termo}*,codigo.ilike.*${termo}*,email.ilike.*${termo}*`);
      const { data, error } = await q;
      if (error) { setErro(`Não foi possível carregar unidades: ${error.message}`); return; }
      setErro(''); setLista((data ?? []) as Unidade[]);
    }, 300);
    return () => clearTimeout(t);
  }, [vinculo, busca]);

  function abrirEdicao(u: Unidade) {
    setEditando(u); setSel(null); setErro(''); setMsg('');
    const e = u.endereco ?? {};
    setForm({ nome: u.nome, codigo: u.codigo ?? '', telefone: u.telefone ?? '', email: u.email ?? '',
      logradouro: e.logradouro ?? '', numero: e.numero ?? '', complemento: e.complemento ?? '',
      bairro: e.bairro ?? '', cep: e.cep ?? '', cidade: e.cidade ?? '', uf: e.uf ?? '',
      responsavel: e.responsavel ?? '' });
  }

  async function salvar() {
    if (!supabase || !editando) return;
    if (!form.nome.trim()) { setErro('Informe o nome da unidade.'); return; }
    const mai = (v: string) => v.trim().toUpperCase();
    const endereco = { ...(editando.endereco ?? {}), logradouro: mai(form.logradouro),
      numero: form.numero.trim(), complemento: mai(form.complemento), bairro: mai(form.bairro),
      cep: form.cep.replace(/\D/g, ''), cidade: mai(form.cidade), uf: mai(form.uf),
      responsavel: mai(form.responsavel) };
    const { error } = await supabase.from('unidades').update({
      nome: mai(form.nome), codigo: form.codigo.trim().toUpperCase() || null,
      telefone: form.telefone.trim() || null, email: form.email.trim() || null, endereco,
    }).eq('id', editando.id);
    if (error) { setErro(`Não foi possível salvar: ${error.message}`); return; }
    setLista((l) => l.map((u) => u.id === editando.id
      ? { ...u, nome: mai(form.nome), codigo: form.codigo.toUpperCase() || null,
          telefone: form.telefone || null, email: form.email || null, endereco } : u));
    setEditando(null); setMsg('Unidade salva.');
  }

  async function inativar(u: Unidade) {
    if (!supabase) return;
    if (u.matriz && !window.confirm('Esta é a unidade MATRIZ. Inativar mesmo assim?')) return;
    if (!window.confirm(`Inativar ${u.nome}? Ela sai das listas, sem apagar o histórico.`)) return;
    const { error } = await supabase.from('unidades').update({ ativo: false }).eq('id', u.id);
    if (error) { setErro(`Não foi possível inativar: ${error.message}`); return; }
    setLista((l) => l.filter((x) => x.id !== u.id)); setMsg('Unidade inativada.');
  }

  if (editando) return (
    <main className="pagina">
      <div className="visao-topo">
        <div><h2>Editar Unidade</h2>
          <p className="subtitulo">Atualize os dados da unidade e seu endereço.</p></div>
        <div className="filtros">
          <button className="btn-exportar" onClick={() => setEditando(null)}>← Voltar</button>
          <button className="btn-salvar" onClick={salvar}>▣ Salvar Alterações</button>
        </div>
      </div>
      {erro && <p className="erro">{erro}</p>}
      <div className="edicao-grade">
        <div className="painel">
          <div className="grafico-titulo">Dados básicos</div>
          <div className="campos" style={{ gridTemplateColumns: '1fr' }}>
            <label>Nome da unidade<input value={form.nome}
              onChange={(e) => setForm({ ...form, nome: e.target.value })} /></label>
            <div className="campos" style={{ margin: 0 }}>
              <label>Código<input value={form.codigo}
                onChange={(e) => setForm({ ...form, codigo: e.target.value })} /></label>
              <label>CNPJ<input readOnly value={mascaraCnpj(editando.cnpj)} />
                <span className="ajuda">O documento é sempre mascarado em listagens.</span></label>
            </div>
            <label>Telefone<input value={form.telefone}
              onChange={(e) => setForm({ ...form, telefone: mascaraTelefoneDigitando(e.target.value) })} /></label>
            <label>E-mail<input value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })} /></label>
            <label>Responsável<input value={form.responsavel}
              onChange={(e) => setForm({ ...form, responsavel: e.target.value })} /></label>
          </div>
        </div>
        <div className="painel">
          <div className="grafico-titulo">Endereço</div>
          <div className="campos" style={{ gridTemplateColumns: '1fr' }}>
            <div className="linha-end">
              <label style={{ flex: 3 }}>Logradouro<input value={form.logradouro}
                onChange={(e) => setForm({ ...form, logradouro: e.target.value })} /></label>
              <label style={{ flex: 1 }}>Nº<input value={form.numero}
                onChange={(e) => setForm({ ...form, numero: e.target.value })} /></label>
            </div>
            <label>Complemento<input value={form.complemento}
              onChange={(e) => setForm({ ...form, complemento: e.target.value })} /></label>
            <div className="linha-end">
              <label style={{ flex: 2 }}>Bairro<input value={form.bairro}
                onChange={(e) => setForm({ ...form, bairro: e.target.value })} /></label>
              <label style={{ flex: 1 }}>CEP<input value={form.cep}
                onChange={(e) => setForm({ ...form, cep: e.target.value })} /></label>
            </div>
            <div className="linha-end">
              <label style={{ flex: 3 }}>Cidade<input value={form.cidade}
                onChange={(e) => setForm({ ...form, cidade: e.target.value })} /></label>
              <label style={{ flex: 1 }}>UF<input maxLength={2} value={form.uf}
                onChange={(e) => setForm({ ...form, uf: e.target.value })} /></label>
            </div>
          </div>
        </div>
      </div>
    </main>
  );

  return (
    <main className="pagina">
      <h2>Unidades</h2>
      <p className="subtitulo">Unidades da empresa — matriz e filiais.</p>
      <div className="painel">
        <input className="busca-grande" placeholder="Buscar por nome, código ou e-mail…"
          value={busca} onChange={(e) => setBusca(e.target.value)} autoFocus />
        {erro && <p className="erro">{erro}</p>}
        {msg && <p className="delta">{msg}</p>}
        <div className="grade-wrap">
          <table className="grade">
            <thead><tr><th>Nome</th><th>Código</th><th>CNPJ</th><th>Tipo</th><th>Cidade</th><th>Contato</th><th>Status</th><th></th></tr></thead>
            <tbody>
              {lista.map((u) => (
                <tr key={u.id} onClick={() => setSel(u)}>
                  <td><b>{u.nome}</b></td>
                  <td>{u.codigo ?? '—'}</td>
                  <td>{mascaraCnpj(u.cnpj)}</td>
                  <td><span className="selo-tipo">{u.matriz ? 'Matriz' : 'Filial'}</span></td>
                  <td>{u.endereco?.cidade ? `${u.endereco.cidade}${u.endereco.uf ? `/${u.endereco.uf}` : ''}` : '—'}</td>
                  <td>{u.email ?? mascaraTelefone(u.telefone)}</td>
                  <td><span className="selo-status">{u.ativo ? 'Ativo' : 'Inativo'}</span></td>
                  <td className="acoes">
                    <button title="Editar" onClick={(e) => { e.stopPropagation(); abrirEdicao(u); }}>✎</button>
                    <button title="Inativar" className="perigo" onClick={(e) => { e.stopPropagation(); inativar(u); }}>🗑</button>
                  </td>
                </tr>
              ))}
              {lista.length === 0 && <tr><td colSpan={8} className="vazio">Nenhuma unidade encontrada.</td></tr>}
            </tbody>
          </table>
        </div>
        <p className="subtitulo">{lista.length} registro(s)</p>
      </div>
      {sel && (
        <div className="modal-fundo" onClick={() => setSel(null)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="grafico-titulo">{sel.nome} <span className="selo">somente leitura</span>
              <button className="modal-fechar" onClick={() => setSel(null)}>✕</button></div>
            <div className="campos">
              <label>Código<input readOnly value={sel.codigo ?? ''} /></label>
              <label>CNPJ<input readOnly value={mascaraCnpj(sel.cnpj)} /></label>
              <label>Tipo<input readOnly value={sel.matriz ? 'Matriz' : 'Filial'} /></label>
              <label>Telefone<input readOnly value={mascaraTelefone(sel.telefone)} /></label>
              <label>E-mail<input readOnly value={sel.email ?? ''} /></label>
              <label>Endereço<input readOnly value={[sel.endereco?.logradouro, sel.endereco?.numero,
                sel.endereco?.bairro, sel.endereco?.cidade, sel.endereco?.uf].filter(Boolean).join(', ')} /></label>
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
