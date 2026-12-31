import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import type { Vinculo } from '../lib/sessao';
import { nomeExibicao } from './Pessoas';
import { mascaraMoedaDigitando, moedaParaNumero } from '../lib/formato';

interface Promessa {
  id: string; doador_pessoa_id: string; valor: number; forma: string | null;
  origem: string | null; setor_id: string | null; vencimento: string | null;
  status: string; doadorNome: string; setorNome: string;
  operadorNome: string; coletorNome: string;
}
const brl = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const FORMAS = ['dinheiro', 'pix', 'cartao_credito', 'cartao_debito', 'boleto', 'transferencia'];
const STATUS = ['aberto', 'pago', 'cancelado', 'vencido'];

export default function Promessas({ vinculo }: { vinculo: Vinculo | null }) {
  const [busca, setBusca] = useState('');
  const [status, setStatus] = useState('aberto');
  const [lista, setLista] = useState<Promessa[]>([]);
  const [setores, setSetores] = useState<{ id: string; nome: string }[]>([]);
  const [sel, setSel] = useState<Promessa | null>(null);
  const [editando, setEditando] = useState<Promessa | null>(null);
  const [nova, setNova] = useState(false);
  const [form, setForm] = useState({ doador: '', doadorId: '', valor: '',
    vencimento: '', forma: 'dinheiro', setor_id: '' });
  const [doadores, setDoadores] = useState<{ id: string; nome: string }[]>([]);
  const [erro, setErro] = useState(''); const [msg, setMsg] = useState('');
  const [coletores, setColetores] = useState<{ user_id: string; nome: string }[]>([]);

  async function carregar() {
    if (!supabase || !vinculo) return;
    const [{ data, error }, { data: sets }] = await Promise.all([
      supabase.from('doacoes')
        .select('id,doador_pessoa_id,valor,forma,origem,setor_id,vencimento,status,operador_user_id')
        .eq('empresa_id', vinculo.empresaId).eq('status', status)
        .order('vencimento').limit(200),
      supabase.from('setores').select('id,nome')
        .eq('empresa_id', vinculo.empresaId).order('nome'),
    ]);
    if (error) { setErro(`Não foi possível carregar: ${error.message}`); return; }
    setSetores(sets ?? []);
    const setorNome = Object.fromEntries((sets ?? []).map((s) => [s.id, s.nome]));
    const ids = [...new Set((data ?? []).map((d) => d.doador_pessoa_id))];
    let nomes: Record<string, string> = {};
    if (ids.length) {
      const { data: ps } = await supabase.from('pessoas')
        .select('id,nome,nome_social').in('id', ids);
      nomes = Object.fromEntries((ps ?? []).map((p) => [p.id, nomeExibicao(p as never)]));
    }
    // Operador (quem ligou) e coletor vinculado (via coletas)
    const doacaoIds = (data ?? []).map((d) => d.id);
    let coletorPorDoacao: Record<string, string> = {};
    if (doacaoIds.length) {
      const { data: cols } = await supabase.from('coletas')
        .select('doacao_id,coletor_user_id').in('doacao_id', doacaoIds);
      coletorPorDoacao = Object.fromEntries((cols ?? [])
        .filter((c) => c.coletor_user_id)
        .map((c) => [c.doacao_id, c.coletor_user_id]));
    }
    const userIds = [...new Set([
      ...(data ?? []).map((d) => d.operador_user_id).filter(Boolean),
      ...Object.values(coletorPorDoacao),
    ])] as string[];
    let nomeUsuario: Record<string, string> = {};
    if (userIds.length) {
      const { data: vincs } = await supabase.from('usuarios_empresas')
        .select('user_id,pessoa_id').eq('empresa_id', vinculo.empresaId)
        .in('user_id', userIds);
      const pessoaIds = [...new Set((vincs ?? []).map((v) => v.pessoa_id).filter(Boolean))] as string[];
      let nomePessoa: Record<string, string> = {};
      if (pessoaIds.length) {
        const { data: ps } = await supabase.from('pessoas')
          .select('id,nome,nome_social').in('id', pessoaIds);
        nomePessoa = Object.fromEntries((ps ?? []).map((p) => [p.id, nomeExibicao(p as never)]));
      }
      nomeUsuario = Object.fromEntries((vincs ?? [])
        .map((v) => [v.user_id, v.pessoa_id ? (nomePessoa[v.pessoa_id] ?? '—') : '—']));
    }
    const { data: cols } = await supabase.from('usuarios_empresas')
      .select('user_id,pessoa_id').eq('empresa_id', vinculo.empresaId)
      .eq('ativo', true).in('perfil', ['coletor', 'supervisor_coleta']);
    const colPessoaIds = [...new Set((cols ?? []).map((c) => c.pessoa_id).filter(Boolean))] as string[];
    let colNomes: Record<string, string> = {};
    if (colPessoaIds.length) {
      const { data: ps } = await supabase.from('pessoas')
        .select('id,nome,nome_social').in('id', colPessoaIds);
      colNomes = Object.fromEntries((ps ?? []).map((p) => [p.id, nomeExibicao(p as never)]));
    }
    setColetores((cols ?? []).map((c) => ({ user_id: c.user_id,
      nome: c.pessoa_id ? (colNomes[c.pessoa_id] ?? '—') : '—' })));
    setLista((data ?? []).map((d) => ({ ...d,
      doadorNome: nomes[d.doador_pessoa_id] ?? '—',
      setorNome: d.setor_id ? (setorNome[d.setor_id] ?? '—') : '—',
      operadorNome: d.operador_user_id ? (nomeUsuario[d.operador_user_id] ?? '—') : '—',
      coletorNome: coletorPorDoacao[d.id]
        ? (nomeUsuario[coletorPorDoacao[d.id]] ?? '—') : '—' })));
  }
  useEffect(() => { carregar(); }, [status, vinculo]);

  const visiveis = lista.filter((p) =>
    p.doadorNome.toLowerCase().includes(busca.toLowerCase()));
  const total = visiveis.reduce((s, p) => s + Number(p.valor), 0);

  async function buscarDoador(v: string) {
    setForm({ ...form, doador: v, doadorId: '' });
    if (!supabase || !vinculo || v.trim().length < 2) return;
    const { data } = await supabase.from('pessoas').select('id,nome,nome_social')
      .eq('empresa_id', vinculo.empresaId).ilike('nome', `%${v.trim()}%`).limit(8);
    setDoadores((data ?? []).map((p) => ({ id: p.id, nome: nomeExibicao(p as never) })));
  }

  async function salvar() {
    if (!supabase || !vinculo) return;
    const valor = moedaParaNumero(form.valor);
    if (!valor || valor <= 0) { setErro('Informe um valor válido.'); return; }
    if (nova) {
      const doador = doadores.find((d) => d.nome === form.doador);
      const doadorId = form.doadorId || doador?.id;
      if (!doadorId) { setErro('Selecione o doador na lista de sugestões.'); return; }
      const { error } = await supabase.from('doacoes').insert({
        empresa_id: vinculo.empresaId, doador_pessoa_id: doadorId, valor,
        forma: form.forma, origem: 'telemarketing', status: 'aberto',
        vencimento: form.vencimento || null, setor_id: form.setor_id || null,
      });
      if (error) { setErro(`Não foi possível gravar: ${error.message}`); return; }
      setMsg('Promessa cadastrada.');
    } else if (editando) {
      const { error } = await supabase.from('doacoes').update({
        valor, forma: form.forma, vencimento: form.vencimento || null,
        setor_id: form.setor_id || null,
      }).eq('id', editando.id);
      if (error) { setErro(`Não foi possível salvar: ${error.message}`); return; }
      setMsg('Promessa salva.');
    }
    setNova(false); setEditando(null); carregar();
  }

  async function atribuirColetor(p: Promessa, coletorId: string) {
    if (!supabase || !vinculo || !coletorId) return;
    // Coleta vinculada à promessa: atualiza se existe, cria se não
    const { data: existente } = await supabase.from('coletas')
      .select('id').eq('doacao_id', p.id)
      .in('status', ['pendente', 'em_rota']).maybeSingle();
    const { error } = existente
      ? await supabase.from('coletas')
          .update({ coletor_user_id: coletorId }).eq('id', existente.id)
      : await supabase.from('coletas').insert({
          empresa_id: vinculo.empresaId, doacao_id: p.id,
          doador_pessoa_id: p.doador_pessoa_id, coletor_user_id: coletorId,
          setor_id: p.setor_id, valor: p.valor, forma: p.forma,
          status: 'pendente', agendada_para: p.vencimento,
        });
    if (error) { setErro(`Não foi possível atribuir coletor: ${error.message}`); return; }
    setMsg(`Coletor atribuído à promessa de ${p.doadorNome}.`);
    carregar();
  }

  async function cancelar(p: Promessa) {
    if (!supabase || !window.confirm(`Cancelar a promessa de ${p.doadorNome} (${brl(Number(p.valor))})?`)) return;
    const { error } = await supabase.from('doacoes')
      .update({ status: 'cancelado' }).eq('id', p.id);
    if (error) { setErro(`Não foi possível cancelar: ${error.message}`); return; }
    setMsg('Promessa cancelada.'); carregar();
  }

  function abrir(p: Promessa | null) {
    setErro(''); setMsg(''); setSel(null);
    if (p) {
      setEditando(p); setNova(false);
      setForm({ doador: p.doadorNome, doadorId: p.doador_pessoa_id,
        valor: String(p.valor), vencimento: p.vencimento ?? '',
        forma: p.forma ?? 'dinheiro', setor_id: p.setor_id ?? '' });
    } else {
      setNova(true); setEditando(null);
      setForm({ doador: '', doadorId: '', valor: '', vencimento: '',
        forma: 'dinheiro', setor_id: '' });
    }
  }

  if (nova || editando) return (
    <main className="pagina">
      <div className="visao-topo">
        <div><h2>{nova ? 'Nova Promessa' : 'Editar Promessa'}</h2>
          <p className="subtitulo">Promessa de doação em aberto.</p></div>
        <div className="filtros">
          <button className="btn-exportar" onClick={() => { setNova(false); setEditando(null); }}>← Voltar</button>
          <button className="btn-salvar" onClick={salvar}>▣ Salvar Alterações</button>
        </div>
      </div>
      {erro && <p className="erro">{erro}</p>}
      <div className="painel" style={{ maxWidth: 760 }}>
        <div className="grafico-titulo">Dados da promessa</div>
        <div className="campos">
          <label>Doador<input value={form.doador} readOnly={!nova} list="doadores-opcoes"
            placeholder="Buscar pessoa cadastrada…"
            onChange={(e) => buscarDoador(e.target.value)} /></label>
          <datalist id="doadores-opcoes">
            {doadores.map((d) => <option key={d.id} value={d.nome} />)}
          </datalist>
          <label>Valor (R$)<input value={form.valor} placeholder="0,00"
            onChange={(e) => setForm({ ...form, valor: mascaraMoedaDigitando(e.target.value) })} /></label>
          <label>Vencimento<input type="date" value={form.vencimento}
            onChange={(e) => setForm({ ...form, vencimento: e.target.value })} /></label>
          <label>Forma
            <select value={form.forma} onChange={(e) => setForm({ ...form, forma: e.target.value })}>
              {FORMAS.map((f) => <option key={f} value={f}>{f.replace('_', ' ')}</option>)}
            </select></label>
          <label>Setor
            <select value={form.setor_id} onChange={(e) => setForm({ ...form, setor_id: e.target.value })}>
              <option value="">—</option>
              {setores.map((s) => <option key={s.id} value={s.id}>{s.nome}</option>)}
            </select></label>
        </div>
      </div>
    </main>
  );

  return (
    <main className="pagina">
      <h2>Promessas</h2>
      <p className="subtitulo">Doações prometidas — {visiveis.length} registro(s) · total {brl(total)}</p>
      <div className="abas">
        {STATUS.map((s) => (
          <button key={s} className={status === s ? 'aba ativa' : 'aba'}
            onClick={() => setStatus(s)}>{s[0].toUpperCase() + s.slice(1)}s</button>
        ))}
      </div>
      <div className="painel">
        <div style={{ display: 'flex', gap: 10 }}>
          <input className="busca-grande" style={{ flex: 1 }} placeholder="Buscar por doador…"
            value={busca} onChange={(e) => setBusca(e.target.value)} autoFocus />
          <span className="ajuda" style={{ alignSelf: 'center' }}>
            Nova promessa nasce da ligação no Telemarketing</span>
        </div>
        {erro && <p className="erro">{erro}</p>}
        {msg && <p className="delta">{msg}</p>}
        <div className="grade-wrap">
          <table className="grade">
            <thead><tr><th>Doador</th><th>Valor</th><th>Vencimento</th><th>Forma</th><th>Setor</th><th>Operador</th><th>Coletor</th><th>Status</th><th></th></tr></thead>
            <tbody>
              {visiveis.map((p) => (
                <tr key={p.id} onClick={() => setSel(p)}>
                  <td><b>{p.doadorNome}</b></td>
                  <td>{brl(Number(p.valor))}</td>
                  <td>{p.vencimento ? new Date(`${p.vencimento}T12:00:00`).toLocaleDateString('pt-BR') : '—'}</td>
                  <td><span className="selo-tipo">{(p.forma ?? '—').replace('_', ' ')}</span></td>
                  <td>{p.setorNome}</td><td>{p.operadorNome}</td>
                  <td>{!['admin','supervisor_coleta'].includes(vinculo?.perfil ?? '') ? p.coletorNome : (
                    <select value={coletores.find((c) => c.nome === p.coletorNome)?.user_id ?? ''}
                      title="Atribuir/alterar coletor"
                      onClick={(e) => e.stopPropagation()}
                      onChange={(e) => atribuirColetor(p, e.target.value)}>
                      <option value="">Atribuir coletor…</option>
                      {coletores.map((c) =>
                        <option key={c.user_id} value={c.user_id}>{c.nome}</option>)}
                    </select>
                  )}</td>
                  <td><span className="selo-status">{p.status}</span></td>
                  <td className="acoes">
                    <button title="Editar" onClick={(e) => { e.stopPropagation(); abrir(p); }}>✎</button>
                    {p.status === 'aberto' && (
                      <button title="Cancelar" className="perigo"
                        onClick={(e) => { e.stopPropagation(); cancelar(p); }}>🗑</button>
                    )}
                  </td>
                </tr>
              ))}
              {visiveis.length === 0 &&
                <tr><td colSpan={9} className="vazio">Nenhuma promessa neste status.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>
      {sel && (
        <div className="modal-fundo" onClick={() => setSel(null)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="grafico-titulo">{sel.doadorNome} <span className="selo">somente leitura</span>
              <button className="modal-fechar" onClick={() => setSel(null)}>✕</button></div>
            <div className="campos">
              <label>Valor<input readOnly value={brl(Number(sel.valor))} /></label>
              <label>Vencimento<input readOnly value={sel.vencimento
                ? new Date(`${sel.vencimento}T12:00:00`).toLocaleDateString('pt-BR') : '—'} /></label>
              <label>Forma<input readOnly value={(sel.forma ?? '—').replace('_', ' ')} /></label>
              <label>Setor<input readOnly value={sel.setorNome} /></label>
              <label>Origem<input readOnly value={sel.origem ?? '—'} /></label>
              <label>Operador de telemarketing<input readOnly value={sel.operadorNome} /></label>
              <label>Coletor vinculado<input readOnly value={sel.coletorNome} /></label>
              <label>Status<input readOnly value={sel.status} /></label>
            </div>
            <div style={{ display: 'flex', gap: 10 }}>
              <button className="btn-salvar" onClick={() => abrir(sel)}>✎ Editar</button>
              <button className="btn-exportar" onClick={() => setSel(null)}>Fechar</button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
