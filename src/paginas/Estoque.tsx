import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import type { Vinculo } from '../lib/sessao';
import { mascaraMoedaDigitando, moedaParaNumero } from '../lib/formato';

interface Produto { id: string; codigo: string | null; nome: string;
  categoria: string | null; unidade_medida: string | null;
  preco_venda: number | null; estoque_minimo: number | null;
  estoque_atual: number | null; ativo: boolean }
const brl = (v: number | null) => Number(v ?? 0).toLocaleString('pt-BR',
  { style: 'currency', currency: 'BRL' });

export default function Estoque({ vinculo }: { vinculo: Vinculo | null }) {
  const [lista, setLista] = useState<Produto[]>([]);
  const [busca, setBusca] = useState('');
  const [form, setForm] = useState({ nome: '', codigo: '', categoria: '',
    unidade_medida: 'UN', preco_venda: '', estoque_minimo: '' });
  const [erro, setErro] = useState(''); const [msg, setMsg] = useState('');

  async function carregar() {
    if (!supabase || !vinculo) return;
    const { data, error } = await supabase.from('produtos')
      .select('id,codigo,nome,categoria,unidade_medida,preco_venda,estoque_minimo,estoque_atual,ativo')
      .eq('empresa_id', vinculo.empresaId).order('nome').limit(500);
    if (error) { setErro(error.message); return; }
    setLista(data ?? []);
  }
  useEffect(() => { carregar(); }, [vinculo]);

  const visiveis = lista.filter((p) =>
    p.nome.toLowerCase().includes(busca.toLowerCase()));

  async function cadastrar() {
    if (!supabase || !vinculo || !form.nome.trim()) return;
    const { error } = await supabase.from('produtos').insert({
      empresa_id: vinculo.empresaId, nome: form.nome.trim().toUpperCase(),
      codigo: form.codigo.trim().toUpperCase() || null,
      categoria: form.categoria.trim().toUpperCase() || null,
      unidade_medida: form.unidade_medida,
      preco_venda: moedaParaNumero(form.preco_venda),
      estoque_minimo: Number(form.estoque_minimo) || 0,
      estoque_atual: 0, ativo: true,
    });
    if (error) { setErro(`Não cadastrado: ${error.message}`); return; }
    setMsg('Produto cadastrado.');
    setForm({ nome: '', codigo: '', categoria: '', unidade_medida: 'UN',
      preco_venda: '', estoque_minimo: '' });
    carregar();
  }

  async function movimentar(p: Produto, tipo: 'entrada' | 'saida') {
    if (!supabase || !vinculo) return;
    const qtd = Number(window.prompt(
      `${tipo === 'entrada' ? 'Entrada' : 'Saída'} de ${p.nome} — quantidade:`)
      ?.replace(',', '.'));
    if (!qtd || qtd <= 0) return;
    const { error } = await supabase.from('produtos_movimentos').insert({
      empresa_id: vinculo.empresaId, produto_id: p.id,
      unidade_id: vinculo.unidadeId, tipo, quantidade: qtd,
    });
    if (error) { setErro(`Movimento não gravado: ${error.message}`); return; }
    setMsg(`${tipo === 'entrada' ? 'Entrada' : 'Saída'} registrada.`);
    carregar();
  }

  return (
    <main className="pagina">
      <h2>Produtos e Estoque</h2>
      <p className="subtitulo">Saldo muda só por movimento (entrada/saída).</p>
      <div className="painel">
        <div className="campos" style={{ gridTemplateColumns: '2fr 1fr 1fr 1fr 1fr 1fr auto' }}>
          <label>Nome<input value={form.nome}
            onChange={(e) => setForm({ ...form, nome: e.target.value })} /></label>
          <label>Código<input value={form.codigo}
            onChange={(e) => setForm({ ...form, codigo: e.target.value })} /></label>
          <label>Categoria<input value={form.categoria}
            onChange={(e) => setForm({ ...form, categoria: e.target.value })} /></label>
          <label>Unidade<input value={form.unidade_medida}
            onChange={(e) => setForm({ ...form, unidade_medida: e.target.value })} /></label>
          <label>Preço venda<input value={form.preco_venda}
            onChange={(e) => setForm({ ...form, preco_venda: mascaraMoedaDigitando(e.target.value) })} /></label>
          <label>Estoque mínimo<input value={form.estoque_minimo}
            onChange={(e) => setForm({ ...form, estoque_minimo: e.target.value })} /></label>
          <button className="btn-salvar" style={{ alignSelf: 'end' }}
            onClick={cadastrar}>+ Cadastrar</button>
        </div>
        <input className="busca-grande" placeholder="Buscar produto…"
          value={busca} onChange={(e) => setBusca(e.target.value)} />
        {erro && <p className="erro">{erro}</p>}
        {msg && <p className="delta">{msg}</p>}
        <div className="grade-wrap">
          <table className="grade">
            <thead><tr><th>Produto</th><th>Código</th><th>Categoria</th>
              <th>Preço</th><th>Saldo</th><th>Mínimo</th><th>Status</th><th></th></tr></thead>
            <tbody>
              {visiveis.map((p) => (
                <tr key={p.id}>
                  <td><b>{p.nome}</b></td><td>{p.codigo ?? '—'}</td>
                  <td>{p.categoria ?? '—'}</td><td>{brl(p.preco_venda)}</td>
                  <td><b>{Number(p.estoque_atual ?? 0)}</b> {p.unidade_medida ?? ''}</td>
                  <td>{Number(p.estoque_minimo ?? 0)}</td>
                  <td><span className="selo-status">
                    {Number(p.estoque_atual ?? 0) < Number(p.estoque_minimo ?? 0)
                      ? 'abaixo do mínimo' : p.ativo ? 'Ativo' : 'Inativo'}</span></td>
                  <td className="acoes">
                    <button title="Entrada" onClick={() => movimentar(p, 'entrada')}>＋</button>
                    <button title="Saída" onClick={() => movimentar(p, 'saida')}>－</button>
                  </td>
                </tr>
              ))}
              {visiveis.length === 0 &&
                <tr><td colSpan={8} className="vazio">Nenhum produto cadastrado.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>
    </main>
  );
}
