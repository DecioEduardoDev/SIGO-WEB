import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import type { Vinculo } from '../lib/sessao';

interface Pessoa {
  id: string; nome: string; nome_social: string | null; tipos: string[];
  documento_mascara: string | null; email: string | null;
  telefone: string | null; celular: string | null; ativo: boolean;
}

const TIPOS: [string, string][] = [
  ['', 'Todas'], ['doador', 'Doadores'], ['atendido', 'Atendidos'],
  ['funcionario', 'Funcionários'], ['voluntario', 'Voluntários'],
  ['prestador_fornecedor', 'Prestadores/Fornecedores'], ['profissional', 'Profissionais'],
];
const ROTULO: Record<string, string> = Object.fromEntries(TIPOS.slice(1).map(([k, v]) => [k, v.replace(/s$/, '')]));

export default function Pessoas({ vinculo }: { vinculo: Vinculo | null }) {
  const [busca, setBusca] = useState('');
  const [tipo, setTipo] = useState('');
  const [lista, setLista] = useState<Pessoa[]>([]);
  const [sel, setSel] = useState<Pessoa | null>(null);
  const [erro, setErro] = useState('');
  const [carregando, setCarregando] = useState(false);

  useEffect(() => {
    if (!supabase || !vinculo) return;
    const t = setTimeout(async () => {
      setCarregando(true);
      let q = supabase!.from('pessoas')
        .select('id,nome,nome_social,tipos,documento_mascara,email,telefone,celular,ativo')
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
        <div className="grade-wrap">
          <table className="grade">
            <thead><tr><th>Nome</th><th>Tipo</th><th>Documento</th><th>Celular</th><th>E-mail</th></tr></thead>
            <tbody>
              {lista.map((p) => (
                <tr key={p.id} className={sel?.id === p.id ? 'selecionada' : ''} onClick={() => setSel(p)}>
                  <td>{p.nome_social || p.nome}</td>
                  <td>{(p.tipos ?? []).map((t) => ROTULO[t] ?? t).join(', ')}</td>
                  <td>{p.documento_mascara ?? '—'}</td>
                  <td>{p.celular ?? p.telefone ?? '—'}</td>
                  <td>{p.email ?? '—'}</td>
                </tr>
              ))}
              {lista.length === 0 && (
                <tr><td colSpan={5} className="vazio">{carregando ? 'Carregando…' : 'Nenhuma pessoa encontrada.'}</td></tr>
              )}
            </tbody>
          </table>
        </div>
        <p className="subtitulo">{lista.length} registro(s){lista.length === 100 ? ' (primeiros 100 — refine a busca)' : ''}</p>
      </div>
      {sel && (
        <div className="painel detalhe">
          <div className="grafico-titulo">{sel.nome_social || sel.nome} <span className="selo">somente leitura</span></div>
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
    </main>
  );
}
