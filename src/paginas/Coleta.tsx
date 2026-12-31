import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import type { Vinculo } from '../lib/sessao';
import { nomeExibicao } from './Pessoas';
import { mascaraMoedaDigitando, moedaParaNumero } from '../lib/formato';

interface Coleta { id: string; doacao_id: string; doador_pessoa_id: string;
  coletor_user_id: string | null; valor: number; forma: string | null;
  status: string; agendada_para: string | null; doadorNome: string;
  coletorNome: string }
const brl = (v: number) => Number(v).toLocaleString('pt-BR',
  { style: 'currency', currency: 'BRL' });
const STATUS = ['reatribuir', 'pendente', 'em_rota', 'coletado', 'nao_encontrado',
  'recusado', 'reagendado', 'cancelado'];

export default function Coleta({ vinculo }: { vinculo: Vinculo | null }) {
  const podeAtribuir = ['admin', 'supervisor_coleta'].includes(vinculo?.perfil ?? '');
  const [status, setStatus] = useState('pendente');
  const [busca, setBusca] = useState('');
  const [lista, setLista] = useState<Coleta[]>([]);
  const [coletores, setColetores] = useState<{ user_id: string; nome: string }[]>([]);
  const [resultado, setResultado] = useState<Coleta | null>(null);
  const [form, setForm] = useState({ status: 'coletado', valor: '', observacao: '' });
  const [erro, setErro] = useState(''); const [msg, setMsg] = useState('');

  async function carregar() {
    if (!supabase || !vinculo) return;
    const [{ data, error }, { data: cols }] = await Promise.all([
      (async () => {
        let q = supabase.from('coletas')
          .select('id,doacao_id,doador_pessoa_id,coletor_user_id,valor,forma,status,agendada_para')
          .eq('empresa_id', vinculo.empresaId);
        // Não efetivadas até 23:59 do dia: pendentes/em rota de
        // dias anteriores ficam para o supervisor reatribuir.
        if (vinculo.perfil === 'coletor') {
          const { data: sess } = await supabase.auth.getSession();
          q = q.eq('coletor_user_id', sess.session?.user.id ?? '');
        }
        q = status === 'reatribuir'
          ? q.in('status', ['pendente', 'em_rota'])
              .lt('agendada_para', new Date().toISOString().slice(0, 10))
          : q.eq('status', status);
        return q.order('agendada_para').limit(300);
      })(),
      supabase.from('usuarios_empresas').select('user_id,pessoa_id')
        .eq('empresa_id', vinculo.empresaId).eq('ativo', true)
        .in('perfil', ['coletor', 'supervisor_coleta']),
    ]);
    if (error) { setErro(error.message); return; }
    const pessoaIds = [...new Set([
      ...(data ?? []).map((c) => c.doador_pessoa_id),
      ...(cols ?? []).map((c) => c.pessoa_id).filter(Boolean),
    ])] as string[];
    let nomePessoa: Record<string, string> = {};
    if (pessoaIds.length) {
      const { data: ps } = await supabase.from('pessoas')
        .select('id,nome,nome_social').in('id', pessoaIds);
      nomePessoa = Object.fromEntries((ps ?? []).map((p) => [p.id, nomeExibicao(p as never)]));
    }
    const nomeColetor = Object.fromEntries((cols ?? [])
      .map((c) => [c.user_id, c.pessoa_id ? (nomePessoa[c.pessoa_id] ?? '—') : '—']));
    setColetores((cols ?? []).map((c) => ({ user_id: c.user_id,
      nome: nomeColetor[c.user_id] })));
    setLista((data ?? []).map((c) => ({ ...c,
      doadorNome: nomePessoa[c.doador_pessoa_id] ?? '—',
      coletorNome: c.coletor_user_id ? (nomeColetor[c.coletor_user_id] ?? '—') : 'Sem coletor' })));
  }
  useEffect(() => {
    if (podeAtribuir) setStatus('reatribuir');
  }, [podeAtribuir]);
  useEffect(() => { carregar(); }, [status, vinculo]);

  const visiveis = lista.filter((c) =>
    c.doadorNome.toLowerCase().includes(busca.toLowerCase()));

  async function atribuir(c: Coleta, coletorId: string) {
    if (!supabase || !coletorId) return;
    const { error } = await supabase.from('coletas')
      .update({ coletor_user_id: coletorId }).eq('id', c.id);
    if (error) { setErro(`Não foi possível atribuir: ${error.message}`); return; }
    setMsg(`Coletor atribuído para ${c.doadorNome}.`); carregar();
  }

  async function registrar() {
    if (!supabase || !resultado) return;
    if (!resultado.coletor_user_id && form.status !== 'cancelado') {
      setErro('Nenhum resultado sem coletor atribuído (só cancelar).'); return;
    }
    const valor = form.valor ? moedaParaNumero(form.valor) : Number(resultado.valor);
    const { error } = await supabase.from('coletas').update({
      status: form.status, valor,
      realizada_em: form.status === 'coletado' ? new Date().toISOString() : null,
      observacao: form.observacao || null,
    }).eq('id', resultado.id);
    if (error) { setErro(`Resultado não gravado: ${error.message}`); return; }
    if (form.status === 'coletado') {
      // Recebida nasce da coleta: baixa a promessa
      const { error: erroBaixa } = await supabase.from('doacoes')
        .update({ status: 'pago', pago_em: new Date().toISOString(), valor })
        .eq('id', resultado.doacao_id).in('status', ['aberto', 'parcial', 'vencido']);
      if (erroBaixa) { setErro(`Coleta gravada, baixa falhou: ${erroBaixa.message}`); return; }
      await supabase.from('contas_receber').update({
        status: 'pago', valor_recebido: valor,
        recebido_em: new Date().toISOString(),
      }).eq('doacao_id', resultado.doacao_id);
      setMsg('Coleta registrada e doação recebida.');
    } else {
      // Status do coletor refletido no contas a receber
      await supabase.from('contas_receber').update({
        status: form.status === 'cancelado' ? 'cancelado' : 'aberto',
        observacao: `Coleta: ${form.status.replace('_', ' ')}`,
      }).eq('doacao_id', resultado.doacao_id);
      setMsg('Resultado da coleta registrado.');
    }
    setResultado(null); carregar();
  }

  if (resultado) return (
    <main className="pagina">
      <div className="visao-topo">
        <div><h2>Resultado da coleta — {resultado.doadorNome}</h2>
          <p className="subtitulo">Coletor: {resultado.coletorNome} · promessa {brl(resultado.valor)}</p></div>
        <div className="filtros">
          <button className="btn-exportar" onClick={() => setResultado(null)}>← Voltar</button>
          <button className="btn-salvar" onClick={registrar}>▣ Registrar resultado</button>
        </div>
      </div>
      {erro && <p className="erro">{erro}</p>}
      <div className="painel" style={{ maxWidth: 760 }}>
        <div className="campos">
          <label>Resultado
            <select value={form.status}
              onChange={(e) => setForm({ ...form, status: e.target.value })}>
              {STATUS.filter((s) => s !== 'pendente').map((s) =>
                <option key={s} value={s}>{s.replace('_', ' ')}</option>)}
            </select></label>
          {form.status === 'coletado' && (
            <label>Valor coletado (R$)<input value={form.valor}
              placeholder={brl(resultado.valor)}
              onChange={(e) => setForm({ ...form, valor: mascaraMoedaDigitando(e.target.value) })} /></label>
          )}
          <label>Observação<input value={form.observacao}
            onChange={(e) => setForm({ ...form, observacao: e.target.value })} /></label>
        </div>
      </div>
    </main>
  );

  return (
    <main className="pagina">
      <h2>Coleta</h2>
      <p className="subtitulo">Coletas das promessas — atribua o coletor e registre o resultado.
        Coletas não efetivadas até 23:59 ficam em <b>Reatribuir</b> para o supervisor no dia seguinte.</p>
      <div className="abas">
        {STATUS.filter((s) => s !== 'reatribuir' || podeAtribuir).map((s) => (
          <button key={s} className={status === s ? 'aba ativa' : 'aba'}
            onClick={() => setStatus(s)}>{s === 'reatribuir' ? '⚠ Reatribuir (dia anterior)' : s.replace('_', ' ')}</button>
        ))}
      </div>
      <div className="painel">
        <input className="busca-grande" placeholder="Buscar por doador…"
          value={busca} onChange={(e) => setBusca(e.target.value)} autoFocus />
        {erro && <p className="erro">{erro}</p>}
        {msg && <p className="delta">{msg}</p>}
        <div className="grade-wrap">
          <table className="grade">
            <thead><tr><th>Doador</th><th>Valor</th><th>Forma</th><th>Agendada</th>
              <th>Coletor</th><th>Status</th><th></th></tr></thead>
            <tbody>
              {visiveis.map((c) => (
                <tr key={c.id}>
                  <td><b>{c.doadorNome}</b></td><td>{brl(c.valor)}</td>
                  <td><span className="selo-tipo">{(c.forma ?? '—').replace('_', ' ')}</span></td>
                  <td>{c.agendada_para
                    ? new Date(`${c.agendada_para}T12:00:00`).toLocaleDateString('pt-BR') : '—'}</td>
                  <td>{!['admin','supervisor_coleta'].includes(vinculo?.perfil ?? '') ? c.coletorNome : (
                    <select value={c.coletor_user_id ?? ''} title="Atribuir/alterar coletor"
                      onChange={(e) => atribuir(c, e.target.value)}>
                      <option value="">Atribuir coletor…</option>
                      {coletores.map((col) =>
                        <option key={col.user_id} value={col.user_id}>{col.nome}</option>)}
                    </select>
                  )}</td>
                  <td><span className="selo-status">{c.status.replace('_', ' ')}</span></td>
                  <td className="acoes">
                    {(c.status === 'pendente' || c.status === 'em_rota') && (
                      <button title="Registrar resultado" onClick={() => {
                        setErro(''); setResultado(c);
                        setForm({ status: 'coletado', valor: '', observacao: '' });
                      }}>✓</button>
                    )}
                  </td>
                </tr>
              ))}
              {visiveis.length === 0 &&
                <tr><td colSpan={7} className="vazio">Nenhuma coleta neste status.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>
    </main>
  );
}
