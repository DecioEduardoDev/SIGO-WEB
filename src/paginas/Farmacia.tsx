import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import type { Vinculo } from '../lib/sessao';
import { nomeExibicao } from './Pessoas';

interface Medicamento { id: string; nome: string; principio_ativo: string | null;
  apresentacao: string | null; controlado: boolean | null;
  estoque_minimo: number | null; ativo: boolean; saldo: number }

export default function Farmacia({ vinculo }: { vinculo: Vinculo | null }) {
  const [lista, setLista] = useState<Medicamento[]>([]);
  const [atendidos, setAtendidos] = useState<{ id: string; nome: string }[]>([]);
  const [form, setForm] = useState({ nome: '', principio_ativo: '',
    apresentacao: '', estoque_minimo: '' });
  const [erro, setErro] = useState(''); const [msg, setMsg] = useState('');

  async function carregar() {
    if (!supabase || !vinculo) return;
    const [{ data: meds, error }, { data: lotes }, { data: ats }] = await Promise.all([
      supabase.from('medicamentos')
        .select('id,nome,principio_ativo,apresentacao,controlado,estoque_minimo,ativo')
        .eq('empresa_id', vinculo.empresaId).order('nome').limit(500),
      supabase.from('lotes_medicamentos').select('medicamento_id,quantidade')
        .eq('empresa_id', vinculo.empresaId).limit(10000),
      supabase.from('atendidos').select('pessoa_id')
        .eq('empresa_id', vinculo.empresaId).limit(500),
    ]);
    if (error) { setErro(error.message); return; }
    const saldo: Record<string, number> = {};
    for (const l of lotes ?? [])
      saldo[l.medicamento_id] = (saldo[l.medicamento_id] ?? 0) + Number(l.quantidade);
    setLista((meds ?? []).map((m) => ({ ...m, saldo: saldo[m.id] ?? 0 })));
    const ids = (ats ?? []).map((a) => a.pessoa_id);
    if (ids.length) {
      const { data: ps } = await supabase.from('pessoas')
        .select('id,nome,nome_social').in('id', ids);
      setAtendidos((ps ?? []).map((p) => ({ id: p.id,
        nome: nomeExibicao(p as never) })));
    }
  }
  useEffect(() => { carregar(); }, [vinculo]);

  async function cadastrar() {
    if (!supabase || !vinculo || !form.nome.trim()) return;
    const { error } = await supabase.from('medicamentos').insert({
      empresa_id: vinculo.empresaId, nome: form.nome.trim().toUpperCase(),
      principio_ativo: form.principio_ativo.trim().toUpperCase() || null,
      apresentacao: form.apresentacao.trim().toUpperCase() || null,
      estoque_minimo: Number(form.estoque_minimo) || 0, ativo: true,
    });
    if (error) { setErro(`Não cadastrado: ${error.message}`); return; }
    setMsg('Medicamento cadastrado.');
    setForm({ nome: '', principio_ativo: '', apresentacao: '', estoque_minimo: '' });
    carregar();
  }

  async function entradaLote(m: Medicamento) {
    if (!supabase || !vinculo) return;
    const lote = window.prompt(`Lote de ${m.nome}:`); if (!lote) return;
    const validade = window.prompt('Validade (aaaa-mm-dd):') || null;
    const quantidade = Number(window.prompt('Quantidade:')?.replace(',', '.'));
    if (!quantidade || quantidade <= 0) return;
    const { error } = await supabase.from('lotes_medicamentos').insert({
      empresa_id: vinculo.empresaId, medicamento_id: m.id,
      lote: lote.toUpperCase(), validade, quantidade,
    });
    if (error) { setErro(error.message); return; }
    setMsg('Lote registrado.'); carregar();
  }

  async function dispensar(m: Medicamento) {
    if (!supabase || !vinculo) return;
    const nome = window.prompt(
      `Dispensar ${m.nome} para qual atendido?\n${atendidos.map((a) => a.nome).join('\n')}`);
    const atendido = atendidos.find((a) =>
      a.nome.toLowerCase() === (nome ?? '').trim().toLowerCase());
    if (!atendido) { setErro('Atendido não encontrado na lista.'); return; }
    const quantidade = Number(window.prompt('Quantidade:')?.replace(',', '.'));
    if (!quantidade || quantidade <= 0) return;
    const { data: lotes } = await supabase.from('lotes_medicamentos')
      .select('id,quantidade,validade').eq('medicamento_id', m.id)
      .gt('quantidade', 0).order('validade').limit(1);
    const lote = lotes?.[0];
    if (!lote || Number(lote.quantidade) < quantidade) {
      setErro('Saldo insuficiente no lote mais próximo do vencimento.'); return;
    }
    const { error: erroSaldo } = await supabase.from('lotes_medicamentos')
      .update({ quantidade: Number(lote.quantidade) - quantidade })
      .eq('id', lote.id).eq('quantidade', lote.quantidade);
    if (erroSaldo) { setErro(erroSaldo.message); return; }
    const { data: sess } = await supabase.auth.getSession();
    const { error } = await supabase.from('dispensacoes_medicamentos').insert({
      empresa_id: vinculo.empresaId, lote_id: lote.id,
      atendido_pessoa_id: atendido.id, quantidade,
      dispensado_por: sess.session?.user.id ?? null,
    });
    if (error) { setErro(`Dispensação não registrada: ${error.message}`); return; }
    setMsg(`Dispensado para ${atendido.nome}.`); carregar();
  }

  return (
    <main className="pagina">
      <h2>Farmácia</h2>
      <p className="subtitulo">Medicamentos, lotes por validade e dispensação ao atendido.</p>
      <div className="painel">
        <div className="campos" style={{ gridTemplateColumns: '2fr 2fr 1fr 1fr auto' }}>
          <label>Medicamento<input value={form.nome}
            onChange={(e) => setForm({ ...form, nome: e.target.value })} /></label>
          <label>Princípio ativo<input value={form.principio_ativo}
            onChange={(e) => setForm({ ...form, principio_ativo: e.target.value })} /></label>
          <label>Apresentação<input value={form.apresentacao}
            onChange={(e) => setForm({ ...form, apresentacao: e.target.value })} /></label>
          <label>Estoque mínimo<input value={form.estoque_minimo}
            onChange={(e) => setForm({ ...form, estoque_minimo: e.target.value })} /></label>
          <button className="btn-salvar" style={{ alignSelf: 'end' }}
            onClick={cadastrar}>+ Cadastrar</button>
        </div>
        {erro && <p className="erro">{erro}</p>}
        {msg && <p className="delta">{msg}</p>}
        <div className="grade-wrap">
          <table className="grade">
            <thead><tr><th>Medicamento</th><th>Princípio ativo</th>
              <th>Apresentação</th><th>Saldo</th><th>Mínimo</th><th>Status</th><th></th></tr></thead>
            <tbody>
              {lista.map((m) => (
                <tr key={m.id}>
                  <td><b>{m.nome}</b>{m.controlado ? ' ⚠ controlado' : ''}</td>
                  <td>{m.principio_ativo ?? '—'}</td><td>{m.apresentacao ?? '—'}</td>
                  <td><b>{m.saldo}</b></td><td>{Number(m.estoque_minimo ?? 0)}</td>
                  <td><span className="selo-status">
                    {m.saldo < Number(m.estoque_minimo ?? 0)
                      ? 'abaixo do mínimo' : m.ativo ? 'Ativo' : 'Inativo'}</span></td>
                  <td className="acoes">
                    <button title="Entrada de lote" onClick={() => entradaLote(m)}>＋</button>
                    <button title="Dispensar" onClick={() => dispensar(m)}>💊</button>
                  </td>
                </tr>
              ))}
              {lista.length === 0 &&
                <tr><td colSpan={7} className="vazio">Nenhum medicamento cadastrado.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>
    </main>
  );
}
