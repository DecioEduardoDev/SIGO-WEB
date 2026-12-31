import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import type { Vinculo } from '../lib/sessao';
import { mascaraMoedaDigitando, moedaParaNumero } from '../lib/formato';

interface Conta { id: string; descricao: string; categoria: string | null;
  valor: number; vencimento: string | null; status: string; forma: string | null }
const brl = (v: number) => Number(v).toLocaleString('pt-BR',
  { style: 'currency', currency: 'BRL' });

export default function Financeiro({ vinculo }: { vinculo: Vinculo | null }) {
  const [aba, setAba] = useState<'pagar' | 'receber'>('pagar');
  const [lista, setLista] = useState<Conta[]>([]);
  const [form, setForm] = useState({ descricao: '', categoria: '', valor: '',
    vencimento: '', forma: 'boleto' });
  const [erro, setErro] = useState(''); const [msg, setMsg] = useState('');
  const tabela = aba === 'pagar' ? 'contas_pagar' : 'contas_receber';

  async function carregar() {
    if (!supabase || !vinculo) return;
    const { data, error } = await supabase.from(tabela)
      .select('id,descricao,categoria,valor,vencimento,status,forma')
      .eq('empresa_id', vinculo.empresaId)
      .order('vencimento').limit(300);
    if (error) { setErro(error.message); return; }
    if (aba === 'receber') {
      // Promessas de doação entram no contas a receber
      const { data: promessas } = await supabase.from('doacoes')
        .select('id,doador_pessoa_id,valor,vencimento,forma,status')
        .eq('empresa_id', vinculo.empresaId)
        .in('status', ['aberto', 'pago', 'vencido']).limit(1000);
      const { data: contas } = await supabase.from('contas_receber')
        .select('doacao_id').eq('empresa_id', vinculo.empresaId)
        .not('doacao_id', 'is', null).limit(10000);
      const jaTem = new Set((contas ?? []).map((x) => x.doacao_id));
      const faltando = (promessas ?? []).filter((p) => !jaTem.has(p.id));
      if (faltando.length) {
        await supabase.from('contas_receber').insert(faltando.map((p) => ({
          empresa_id: vinculo.empresaId, pessoa_id: p.doador_pessoa_id,
          doacao_id: p.id, descricao: 'PROMESSA DE DOAÇÃO',
          categoria: 'DOAÇÃO', valor: p.valor, vencimento: p.vencimento,
          forma: p.forma, status: p.status === 'pago' ? 'pago' : 'aberto',
        })));
        const { data: atualizado } = await supabase.from(tabela)
          .select('id,descricao,categoria,valor,vencimento,status,forma')
          .eq('empresa_id', vinculo.empresaId).order('vencimento').limit(300);
        setLista(atualizado ?? []); return;
      }
    }
    setLista(data ?? []);
  }
  useEffect(() => { carregar(); }, [aba, vinculo]);

  const hoje = new Date().toISOString().slice(0, 10);
  const abertas = lista.filter((c) => c.status === 'aberto');
  const totalAberto = abertas.reduce((s, c) => s + Number(c.valor), 0);
  const totalVencido = abertas.filter((c) => (c.vencimento ?? '') < hoje)
    .reduce((s, c) => s + Number(c.valor), 0);

  async function lancar() {
    if (!supabase || !vinculo) return;
    const valor = moedaParaNumero(form.valor);
    if (!form.descricao.trim() || valor <= 0) {
      setErro('Informe descrição e valor.'); return;
    }
    const { error } = await supabase.from(tabela).insert({
      empresa_id: vinculo.empresaId, descricao: form.descricao.trim().toUpperCase(),
      categoria: form.categoria.trim().toUpperCase() || null, valor,
      vencimento: form.vencimento || null, forma: form.forma, status: 'aberto',
    });
    if (error) { setErro(`Não lançado: ${error.message}`); return; }
    setMsg(`Conta a ${aba} lançada.`);
    setForm({ descricao: '', categoria: '', valor: '', vencimento: '', forma: 'boleto' });
    carregar();
  }

  async function baixar(c: Conta) {
    if (!supabase) return;
    if (!window.confirm(`Baixar "${c.descricao}" de ${brl(c.valor)}?`)) return;
    const campos = aba === 'pagar'
      ? { status: 'pago', valor_pago: c.valor, pago_em: new Date().toISOString() }
      : { status: 'pago', valor_recebido: c.valor, recebido_em: new Date().toISOString() };
    const { error } = await supabase.from(tabela).update(campos)
      .eq('id', c.id).eq('status', 'aberto');
    if (error) { setErro(error.message); return; }
    setMsg('Baixa registrada.'); carregar();
  }

  return (
    <main className="pagina">
      <h2>Financeiro</h2>
      <p className="subtitulo">Contas a {aba}: em aberto <b>{brl(totalAberto)}</b>
        {totalVencido > 0 && <> · vencidas <b>{brl(totalVencido)}</b></>}</p>
      <div className="abas">
        <button className={aba === 'pagar' ? 'aba ativa' : 'aba'}
          onClick={() => setAba('pagar')}>Contas a pagar</button>
        <button className={aba === 'receber' ? 'aba ativa' : 'aba'}
          onClick={() => setAba('receber')}>Contas a receber</button>
      </div>
      <div className="painel">
        <div className="campos" style={{ gridTemplateColumns: '2fr 1fr 1fr 1fr 1fr auto' }}>
          <label>Descrição<input value={form.descricao}
            onChange={(e) => setForm({ ...form, descricao: e.target.value })} /></label>
          <label>Categoria<input value={form.categoria}
            onChange={(e) => setForm({ ...form, categoria: e.target.value })} /></label>
          <label>Valor (R$)<input value={form.valor}
            onChange={(e) => setForm({ ...form, valor: mascaraMoedaDigitando(e.target.value) })} /></label>
          <label>Vencimento<input type="date" value={form.vencimento}
            onChange={(e) => setForm({ ...form, vencimento: e.target.value })} /></label>
          <label>Forma<select value={form.forma}
            onChange={(e) => setForm({ ...form, forma: e.target.value })}>
            {['boleto', 'pix', 'dinheiro', 'cartao', 'transferencia'].map((f) =>
              <option key={f} value={f}>{f}</option>)}
          </select></label>
          <button className="btn-salvar" style={{ alignSelf: 'end' }}
            onClick={lancar}>+ Lançar</button>
        </div>
        {erro && <p className="erro">{erro}</p>}
        {msg && <p className="delta">{msg}</p>}
        <div className="grade-wrap">
          <table className="grade">
            <thead><tr><th>Descrição</th><th>Categoria</th><th>Valor</th>
              <th>Vencimento</th><th>Forma</th><th>Status</th><th></th></tr></thead>
            <tbody>
              {lista.map((c) => {
                const vencida = c.status === 'aberto' && (c.vencimento ?? '') < hoje;
                return (
                  <tr key={c.id}>
                    <td><b>{c.descricao}</b></td><td>{c.categoria ?? '—'}</td>
                    <td>{brl(c.valor)}</td>
                    <td>{c.vencimento
                      ? new Date(`${c.vencimento}T12:00:00`).toLocaleDateString('pt-BR') : '—'}</td>
                    <td><span className="selo-tipo">{c.forma ?? '—'}</span></td>
                    <td><span className="selo-status">
                      {vencida ? 'vencida' : c.status}</span></td>
                    <td className="acoes">
                      {c.status === 'aberto' &&
                        <button title="Baixar" onClick={() => baixar(c)}>✓</button>}
                    </td>
                  </tr>
                );
              })}
              {lista.length === 0 &&
                <tr><td colSpan={7} className="vazio">Nenhuma conta lançada.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>
    </main>
  );
}
