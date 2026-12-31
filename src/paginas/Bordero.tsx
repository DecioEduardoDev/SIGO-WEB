import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import type { Vinculo } from '../lib/sessao';
import { nomeExibicao } from './Pessoas';

interface Bordero { id: string; data_referencia: string | null; status: string;
  valor_previsto: number; valor_conferido: number; divergencia: number;
  qtd: number }
interface Pendente { id: string; doadorNome: string; valor: number;
  forma: string | null; pago_em: string | null }
const brl = (v: number) => Number(v).toLocaleString('pt-BR',
  { style: 'currency', currency: 'BRL' });

export default function Bordero({ vinculo }: { vinculo: Vinculo | null }) {
  const [lista, setLista] = useState<Bordero[]>([]);
  const [pendentes, setPendentes] = useState<Pendente[]>([]);
  const [erro, setErro] = useState(''); const [msg, setMsg] = useState('');

  async function carregar() {
    if (!supabase || !vinculo) return;
    const [{ data: bs, error }, { data: itens }, { data: pagas }] = await Promise.all([
      supabase.from('borderos')
        .select('id,data_referencia,status,valor_previsto,valor_conferido,divergencia')
        .eq('empresa_id', vinculo.empresaId)
        .order('data_referencia', { ascending: false }).limit(100),
      supabase.from('bordero_itens').select('bordero_id,doacao_id')
        .eq('empresa_id', vinculo.empresaId).limit(10000),
      supabase.from('doacoes').select('id,doador_pessoa_id,valor,forma,pago_em')
        .eq('empresa_id', vinculo.empresaId).eq('status', 'pago')
        .order('pago_em').limit(500),
    ]);
    if (error) { setErro(error.message); return; }
    const qtdPorBordero: Record<string, number> = {};
    const conferidas = new Set<string>();
    for (const i of itens ?? []) {
      qtdPorBordero[i.bordero_id] = (qtdPorBordero[i.bordero_id] ?? 0) + 1;
      conferidas.add(i.doacao_id);
    }
    setLista((bs ?? []).map((b) => ({ ...b, qtd: qtdPorBordero[b.id] ?? 0 })));
    const pend = (pagas ?? []).filter((d) => !conferidas.has(d.id));
    const ids = [...new Set(pend.map((d) => d.doador_pessoa_id))];
    let nomes: Record<string, string> = {};
    if (ids.length) {
      const { data: ps } = await supabase.from('pessoas')
        .select('id,nome,nome_social').in('id', ids);
      nomes = Object.fromEntries((ps ?? []).map((p) => [p.id, nomeExibicao(p as never)]));
    }
    setPendentes(pend.map((d) => ({ ...d,
      doadorNome: nomes[d.doador_pessoa_id] ?? '—' })));
  }
  useEffect(() => { carregar(); }, [vinculo]);

  const totalPendente = pendentes.reduce((s, d) => s + Number(d.valor), 0);

  async function fecharBordero() {
    if (!supabase || !vinculo || !pendentes.length) return;
    if (!window.confirm(`Fechar borderô com ${pendentes.length} doação(ões), total ${brl(totalPendente)}?`)) return;
    const { data: sess } = await supabase.auth.getSession();
    const { data: b, error } = await supabase.from('borderos').insert({
      empresa_id: vinculo.empresaId, unidade_id: vinculo.unidadeId,
      data_referencia: new Date().toISOString().slice(0, 10),
      status: 'aberto', valor_previsto: totalPendente,
      valor_conferido: totalPendente, divergencia: 0,
      conferido_por: sess.session?.user.id ?? null,
      conferido_em: new Date().toISOString(),
    }).select('id').single();
    if (error || !b) { setErro(`Borderô não fechado: ${error?.message}`); return; }
    const { error: erroItens } = await supabase.from('bordero_itens').insert(
      pendentes.map((d) => ({ empresa_id: vinculo.empresaId, bordero_id: b.id,
        doacao_id: d.id, forma_pagamento: d.forma, valor: d.valor,
        conferido: true })));
    if (erroItens) { setErro(`Borderô criado, itens falharam: ${erroItens.message}`); return; }
    setMsg('Borderô fechado, aguardando depósito.'); carregar();
  }

  async function confirmarDeposito(b: Bordero) {
    if (!supabase) return;
    if (!window.confirm(`Confirmar depósito do borderô de ${brl(b.valor_conferido)}?`)) return;
    const { error } = await supabase.from('borderos')
      .update({ status: 'pago' }).eq('id', b.id);
    if (error) { setErro(error.message); return; }
    setMsg('Depósito confirmado.'); carregar();
  }

  return (
    <main className="pagina">
      <h2>Borderô / Depósito</h2>
      <p className="subtitulo">Doações recebidas aguardando conferência: {pendentes.length}
        {' '}· {brl(totalPendente)}</p>
      {erro && <p className="erro">{erro}</p>}
      {msg && <p className="delta">{msg}</p>}
      <div className="painel">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div className="grafico-titulo">A conferir</div>
          <button className="btn-salvar" disabled={!pendentes.length}
            onClick={fecharBordero}>▣ Fechar borderô</button>
        </div>
        <div className="grade-wrap">
          <table className="grade">
            <thead><tr><th>Doador</th><th>Valor</th><th>Forma</th><th>Recebido em</th></tr></thead>
            <tbody>
              {pendentes.map((d) => (
                <tr key={d.id}><td><b>{d.doadorNome}</b></td><td>{brl(d.valor)}</td>
                  <td><span className="selo-tipo">{(d.forma ?? '—').replace('_', ' ')}</span></td>
                  <td>{d.pago_em ? new Date(d.pago_em).toLocaleDateString('pt-BR') : '—'}</td></tr>
              ))}
              {pendentes.length === 0 &&
                <tr><td colSpan={4} className="vazio">Nada aguardando conferência.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>
      <div className="painel" style={{ marginTop: 16 }}>
        <div className="grafico-titulo">Borderôs</div>
        <div className="grade-wrap">
          <table className="grade">
            <thead><tr><th>Data</th><th>Itens</th><th>Previsto</th><th>Conferido</th>
              <th>Divergência</th><th>Status</th><th></th></tr></thead>
            <tbody>
              {lista.map((b) => (
                <tr key={b.id}>
                  <td>{b.data_referencia
                    ? new Date(`${b.data_referencia}T12:00:00`).toLocaleDateString('pt-BR') : '—'}</td>
                  <td>{b.qtd}</td><td>{brl(b.valor_previsto)}</td>
                  <td>{brl(b.valor_conferido)}</td><td>{brl(b.divergencia)}</td>
                  <td><span className="selo-status">
                    {b.status === 'aberto' ? 'aguardando depósito' : b.status}</span></td>
                  <td className="acoes">
                    {b.status === 'aberto' && (
                      <button title="Confirmar depósito" onClick={() => confirmarDeposito(b)}>✓</button>
                    )}
                  </td>
                </tr>
              ))}
              {lista.length === 0 &&
                <tr><td colSpan={7} className="vazio">Nenhum borderô fechado.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>
    </main>
  );
}
