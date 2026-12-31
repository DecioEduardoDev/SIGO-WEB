import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import type { Vinculo } from '../lib/sessao';
import { nomeExibicao } from './Pessoas';
import { mascaraMoedaDigitando, moedaParaNumero } from '../lib/formato';
import { mascaraTelefone } from '../lib/formato';

interface Lote { id: string; nome: string; setor_id: string | null;
  data_referencia: string | null; status: string; setorNome: string;
  total: number; pendentes: number }
interface Item { id: string; pessoa_id: string; telefone: string | null;
  situacao: string; tentativas: number; retorno_em: string | null;
  observacao: string | null; nome: string; contato: string }

const SITUACOES = ['pendente', 'promessa', 'retornar', 'nao_atendeu',
  'recusou', 'numero_errado', 'nao_ligar'];

export default function Telemarketing({ vinculo }: { vinculo: Vinculo | null }) {
  const [lotes, setLotes] = useState<Lote[]>([]);
  const [setores, setSetores] = useState<{ id: string; nome: string }[]>([]);
  const [loteSel, setLoteSel] = useState<Lote | null>(null);
  const [itens, setItens] = useState<Item[]>([]);
  const [novoLote, setNovoLote] = useState({ nome: '', setor_id: '', data: '' });
  const [operadores, setOperadores] = useState<{ user_id: string; nome: string }[]>([]);
  const [auto, setAuto] = useState({ operador: '', quantidade: '50', setor_id: '' });
  const [ligacao, setLigacao] = useState<Item | null>(null);
  const [resultado, setResultado] = useState({ efetivada: true, situacao: 'promessa', valor: '',
    vencimento: '', forma: 'dinheiro', retorno: '', observacao: '' });
  const [erro, setErro] = useState(''); const [msg, setMsg] = useState('');
  const [detalhe, setDetalhe] = useState<{ nome: string; telefone: string;
    endereco: string; ultimas: { valor: number; status: string;
    vencimento: string | null }[] } | null>(null);

  async function carregarLotes() {
    if (!supabase || !vinculo) return;
    const [{ data, error }, { data: sets }, { data: its }] = await Promise.all([
      supabase.from('lotes_telemarketing')
        .select('id,nome,setor_id,data_referencia,status')
        .eq('empresa_id', vinculo.empresaId)
        .order('data_referencia', { ascending: false }).limit(200),
      supabase.from('setores').select('id,nome')
        .eq('empresa_id', vinculo.empresaId).order('nome'),
      supabase.from('lotes_telemarketing_itens').select('lote_id,situacao')
        .eq('empresa_id', vinculo.empresaId).limit(10000),
    ]);
    if (error) { setErro(`Não foi possível carregar lotes: ${error.message}`); return; }
    setSetores(sets ?? []);
    const { data: ops } = await supabase.from('usuarios_empresas')
      .select('user_id,pessoa_id,perfil').eq('empresa_id', vinculo.empresaId)
      .eq('ativo', true)
      .in('perfil', ['operador_telemarketing', 'supervisor_telemarketing']);
    const opPessoaIds = [...new Set((ops ?? []).map((o) => o.pessoa_id).filter(Boolean))] as string[];
    let opNomes: Record<string, string> = {};
    if (opPessoaIds.length) {
      const { data: ps } = await supabase.from('pessoas')
        .select('id,nome,nome_social').in('id', opPessoaIds);
      opNomes = Object.fromEntries((ps ?? []).map((p) => [p.id, nomeExibicao(p as never)]));
    }
    setOperadores((ops ?? []).map((o) => ({ user_id: o.user_id,
      nome: o.pessoa_id ? (opNomes[o.pessoa_id] ?? o.perfil) : o.perfil })));
    const setorNome = Object.fromEntries((sets ?? []).map((s) => [s.id, s.nome]));
    setLotes((data ?? []).map((l) => {
      const doLote = (its ?? []).filter((i) => i.lote_id === l.id);
      return { ...l, setorNome: l.setor_id ? (setorNome[l.setor_id] ?? '—') : '—',
        total: doLote.length,
        pendentes: doLote.filter((i) => i.situacao === 'pendente').length };
    }));
  }
  useEffect(() => { carregarLotes(); }, [vinculo]);

  async function abrirLote(l: Lote) {
    if (!supabase) return;
    setLoteSel(l); setErro(''); setMsg('');
    const { data, error } = await supabase.from('lotes_telemarketing_itens')
      .select('id,pessoa_id,telefone,situacao,tentativas,retorno_em,observacao')
      .eq('lote_id', l.id).limit(2000);
    if (error) { setErro(error.message); return; }
    const ids = [...new Set((data ?? []).map((i) => i.pessoa_id))];
    let pessoas: Record<string, { nome: string; nome_social: string | null;
      celular: string | null; telefone: string | null }> = {};
    if (ids.length) {
      const { data: ps } = await supabase.from('pessoas')
        .select('id,nome,nome_social,celular,telefone').in('id', ids);
      pessoas = Object.fromEntries((ps ?? []).map((p) => [p.id, p]));
    }
    setItens((data ?? []).map((i) => {
      const p = pessoas[i.pessoa_id];
      return { ...i, nome: p ? nomeExibicao(p as never) : '(pessoa sem nome)',
        contato: mascaraTelefone(i.telefone ?? p?.celular ?? p?.telefone) };
    }).sort((a, b) => (a.situacao === 'pendente' ? 0 : 1) - (b.situacao === 'pendente' ? 0 : 1)));
  }

  async function abrirDetalhe(i: Item) {
    if (!supabase || !vinculo) return;
    const [{ data: p }, { data: ds }] = await Promise.all([
      supabase.from('pessoas').select('endereco,celular,telefone,email')
        .eq('id', i.pessoa_id).maybeSingle(),
      supabase.from('doacoes').select('valor,status,vencimento,criado_em')
        .eq('empresa_id', vinculo.empresaId).eq('doador_pessoa_id', i.pessoa_id)
        .order('criado_em', { ascending: false }).limit(3),
    ]);
    const e = (p?.endereco ?? {}) as Record<string, string>;
    const endereco = [e.logradouro, e.numero, e.complemento, e.bairro,
      e.cidade && e.uf ? `${e.cidade}/${e.uf}` : e.cidade, e.cep]
      .filter(Boolean).join(', ') || 'Endereço não cadastrado';
    setDetalhe({ nome: i.nome,
      telefone: mascaraTelefone(p?.celular ?? p?.telefone ?? i.telefone),
      endereco, ultimas: ds ?? [] });
  }

  async function criarLote() {
    if (!supabase || !vinculo || !novoLote.nome.trim()) {
      setErro('Informe o nome do lote.'); return;
    }
    const { error } = await supabase.from('lotes_telemarketing').insert({
      empresa_id: vinculo.empresaId, nome: novoLote.nome.trim().toUpperCase(),
      setor_id: novoLote.setor_id || null,
      data_referencia: novoLote.data || null, status: 'ativo',
    });
    if (error) { setErro(`Não foi possível criar lote: ${error.message}`); return; }
    setNovoLote({ nome: '', setor_id: '', data: '' });
    setMsg('Lote criado.'); carregarLotes();
  }

  async function gerarAutomatico() {
    if (!supabase || !vinculo) return;
    if (!auto.operador) { setErro('Selecione o operador de telemarketing.'); return; }
    const qtd = Math.max(1, Number(auto.quantidade) || 50);
    setErro(''); setMsg('Gerando lote…');
    // Doadores que aceitam contato
    const { data: doadores, error: erroD } = await supabase.from('doadores')
      .select('pessoa_id,aceita_contato').eq('aceita_contato', true).limit(5000);
    if (erroD) { setErro(erroD.message); return; }
    let candidatos = (doadores ?? []).map((d) => d.pessoa_id);
    if (auto.setor_id && candidatos.length) {
      const { data: ps } = await supabase.from('pessoas').select('id')
        .eq('empresa_id', vinculo.empresaId).eq('setor_id', auto.setor_id)
        .in('id', candidatos);
      const doSetor = new Set((ps ?? []).map((p) => p.id));
      candidatos = candidatos.filter((id) => doSetor.has(id));
    }
    // Exclui quem foi contatado nos últimos 30 dias (item de lote)
    const limite = new Date(Date.now() - 30 * 24 * 3600 * 1000).toISOString();
    const { data: recentes } = await supabase.from('lotes_telemarketing_itens')
      .select('pessoa_id,situacao,atualizado_em,criado_em')
      .eq('empresa_id', vinculo.empresaId).limit(10000);
    // Só ligação EFETIVADA conta para os 30 dias; pendente
    // (não efetivada) volta à disponibilidade.
    const contatados = new Set((recentes ?? [])
      .filter((i) => i.situacao !== 'pendente'
        && (i.atualizado_em ?? i.criado_em ?? '') >= limite)
      .map((i) => i.pessoa_id));
    candidatos = candidatos.filter((id) => !contatados.has(id));
    // Aleatório
    for (let i = candidatos.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [candidatos[i], candidatos[j]] = [candidatos[j], candidatos[i]];
    }
    const escolhidos = candidatos.slice(0, qtd);
    if (!escolhidos.length) {
      setMsg(''); setErro('Nenhum doador elegível: todos foram contatados nos últimos 30 dias ou não aceitam contato.');
      return;
    }
    const operadorNome = operadores.find((o) => o.user_id === auto.operador)?.nome ?? '';
    const hoje = new Date().toLocaleDateString('pt-BR');
    const { data: lote, error: erroLote } = await supabase.from('lotes_telemarketing')
      .insert({ empresa_id: vinculo.empresaId,
        nome: `AUTOMÁTICO ${hoje} — ${operadorNome}`.toUpperCase(),
        setor_id: auto.setor_id || null, operador_user_id: auto.operador,
        data_referencia: new Date().toISOString().slice(0, 10), status: 'ativo' })
      .select('id').single();
    if (erroLote || !lote) { setErro(`Lote não criado: ${erroLote?.message}`); return; }
    const { data: pessoas } = await supabase.from('pessoas')
      .select('id,celular,telefone').in('id', escolhidos);
    const fone = Object.fromEntries((pessoas ?? [])
      .map((p) => [p.id, p.celular ?? p.telefone ?? null]));
    const { error: erroItens } = await supabase.from('lotes_telemarketing_itens')
      .insert(escolhidos.map((pessoa_id) => ({
        empresa_id: vinculo.empresaId, lote_id: lote.id, pessoa_id,
        telefone: fone[pessoa_id], situacao: 'pendente', tentativas: 0,
      })));
    if (erroItens) { setErro(`Lote criado, mas a fila falhou: ${erroItens.message}`); return; }
    setMsg(`Lote automático gerado para ${operadorNome}: ${escolhidos.length} doador(es), nenhum contatado nos últimos 30 dias.`);
    setAuto({ operador: '', quantidade: '50', setor_id: '' });
    setNovoLote({ nome: '', setor_id: '', data: '' });
    carregarLotes();
  }

  async function excluirLote(l: Lote) {
    if (!supabase) return;
    if (vinculo?.perfil !== 'admin') {
      setErro('Excluir lote é só para o administrador.'); return;
    }
    if (l.pendentes !== l.total) {
      setErro('Este lote já tem ligações registradas e não pode ser excluído.'); return;
    }
    if (!window.confirm(`Excluir o lote ${l.nome} com ${l.total} contato(s) sem ligações?`)) return;
    const { error: erroItens } = await supabase.from('lotes_telemarketing_itens')
      .delete().eq('lote_id', l.id);
    if (erroItens) { setErro(`Não foi possível excluir: ${erroItens.message}`); return; }
    const { error } = await supabase.from('lotes_telemarketing')
      .delete().eq('id', l.id);
    if (error) { setErro(`Não foi possível excluir: ${error.message}`); return; }
    setMsg('Lote excluído.'); carregarLotes();
  }

  async function registrarLigacao() {
    if (!supabase || !vinculo || !ligacao) return;
    if (resultado.efetivada && resultado.situacao === 'promessa') {
      const valor = moedaParaNumero(resultado.valor);
      if (!valor || valor <= 0) { setErro('Informe o valor da promessa.'); return; }
      const { data: sess } = await supabase.auth.getSession();
      const { data: promessa, error } = await supabase.from('doacoes').insert({
        empresa_id: vinculo.empresaId, doador_pessoa_id: ligacao.pessoa_id,
        operador_user_id: sess.session?.user.id ?? null,
        valor, forma: resultado.forma, origem: 'telemarketing',
        status: 'aberto', vencimento: resultado.vencimento || null,
        setor_id: loteSel?.setor_id ?? null,
      }).select('id,setor_id').single();
      if (error || !promessa) { setErro(`Promessa não gravada: ${error?.message}`); return; }
      // Promessa entra no Contas a receber
      await supabase.from('contas_receber').insert({
        empresa_id: vinculo.empresaId, pessoa_id: ligacao.pessoa_id,
        doacao_id: promessa.id, descricao: 'PROMESSA DE DOAÇÃO',
        categoria: 'DOAÇÃO', valor, vencimento: resultado.vencimento || null,
        forma: resultado.forma, status: 'aberto',
      });
      // Atribuição automática por setor: coleta cai para o
      // coletor responsável pelo setor do doador/lote.
      let setorId = promessa.setor_id;
      if (!setorId) {
        const { data: pessoa } = await supabase.from('pessoas')
          .select('setor_id').eq('id', ligacao.pessoa_id).maybeSingle();
        setorId = pessoa?.setor_id ?? null;
      }
      if (setorId) {
        const { data: setor } = await supabase.from('setores')
          .select('coletor_pessoa_id').eq('id', setorId).maybeSingle();
        if (setor?.coletor_pessoa_id) {
          const { data: vinc } = await supabase.from('usuarios_empresas')
            .select('user_id').eq('empresa_id', vinculo.empresaId)
            .eq('pessoa_id', setor.coletor_pessoa_id).eq('ativo', true)
            .maybeSingle();
          if (vinc?.user_id) {
            await supabase.from('coletas').insert({
              empresa_id: vinculo.empresaId, doacao_id: promessa.id,
              doador_pessoa_id: ligacao.pessoa_id,
              coletor_user_id: vinc.user_id, setor_id: setorId,
              valor, forma: resultado.forma, status: 'pendente',
              agendada_para: resultado.vencimento || null,
            });
          }
        }
      }
    }
    const { error } = await supabase.from('lotes_telemarketing_itens').update({
      // Não efetivada: volta à disponibilidade (pendente, sem
      // contar para a trava de 30 dias da geração automática).
      situacao: resultado.efetivada ? resultado.situacao : 'pendente',
      tentativas: resultado.efetivada ? ligacao.tentativas + 1 : ligacao.tentativas,
      retorno_em: resultado.efetivada ? (resultado.retorno || null) : null,
      observacao: resultado.observacao || null,
    }).eq('id', ligacao.id);
    if (error) { setErro(`Ligação não registrada: ${error.message}`); return; }
    setMsg(!resultado.efetivada
      ? 'Ligação não efetivada: doador voltou à disponibilidade.'
      : resultado.situacao === 'promessa'
        ? 'Promessa gerada a partir da ligação.' : 'Ligação registrada.');
    setLigacao(null);
    if (loteSel) abrirLote(loteSel);
    carregarLotes();
  }

  if (ligacao) return (
    <main className="pagina">
      <div className="visao-topo">
        <div><h2>Ligação — {ligacao.nome}</h2>
          <p className="subtitulo">{ligacao.contato} · tentativas: {ligacao.tentativas}</p></div>
        <div className="filtros">
          <button className="btn-exportar" onClick={() => setLigacao(null)}>← Voltar</button>
          <button className="btn-salvar" onClick={registrarLigacao}>▣ Registrar ligação</button>
        </div>
      </div>
      {erro && <p className="erro">{erro}</p>}
      <div className="painel" style={{ maxWidth: 760 }}>
        <div className="grafico-titulo">Resultado da ligação</div>
        <div className="toggle-box" style={{ marginBottom: 14 }}>
          <div><b>Ligação efetivada?</b>
            <div className="ajuda">Se não, o doador volta à disponibilidade para novos lotes.</div></div>
          <button className={resultado.efetivada ? 'switch ligado' : 'switch'}
            onClick={() => setResultado({ ...resultado, efetivada: !resultado.efetivada })}
            aria-label="Ligação efetivada"><span /></button>
        </div>
        <div className="campos">
          <label>Resultado
            <select value={resultado.situacao}
              onChange={(e) => setResultado({ ...resultado, situacao: e.target.value })}>
              {SITUACOES.filter((s) => s !== 'pendente').map((s) =>
                <option key={s} value={s}>{s.replace('_', ' ')}</option>)}
            </select></label>
          {resultado.situacao === 'promessa' && (<>
            <label>Valor da promessa (R$)<input value={resultado.valor} placeholder="0,00"
              onChange={(e) => setResultado({ ...resultado, valor: mascaraMoedaDigitando(e.target.value) })} /></label>
            <label>Vencimento<input type="date" value={resultado.vencimento}
              onChange={(e) => setResultado({ ...resultado, vencimento: e.target.value })} /></label>
            <label>Forma
              <select value={resultado.forma}
                onChange={(e) => setResultado({ ...resultado, forma: e.target.value })}>
                {['dinheiro', 'pix', 'cartao_credito', 'boleto'].map((f) =>
                  <option key={f} value={f}>{f.replace('_', ' ')}</option>)}
              </select></label>
          </>)}
          {resultado.situacao === 'retornar' && (
            <label>Retornar em<input type="datetime-local" value={resultado.retorno}
              onChange={(e) => setResultado({ ...resultado, retorno: e.target.value })} /></label>
          )}
          <label>Observação<input value={resultado.observacao}
            onChange={(e) => setResultado({ ...resultado, observacao: e.target.value })} /></label>
        </div>
      </div>
    </main>
  );

  if (loteSel) return (
    <main className="pagina">
      <div className="visao-topo">
        <div><h2>{loteSel.nome}</h2>
          <p className="subtitulo">Fila de ligações · {itens.length} contato(s)</p></div>
        <button className="btn-salvar" onClick={() => setLoteSel(null)}>← Voltar aos lotes</button>
      </div>
      {erro && <p className="erro">{erro}</p>}
      {msg && <p className="delta">{msg}</p>}
      <div className="painel">
        <div className="grade-wrap">
          <table className="grade">
            <thead><tr><th>Doador</th><th>Telefone</th><th>Situação</th><th>Tentativas</th><th>Retorno</th><th></th></tr></thead>
            <tbody>
              {itens.map((i) => (
                <tr key={i.id}>
                  <td><button className="link-senha" style={{ padding: 0 }}
                    onClick={() => abrirDetalhe(i)}><b>{i.nome}</b></button></td>
                  <td>{i.contato}</td>
                  <td><span className="selo-status">{i.situacao.replace('_', ' ')}</span></td>
                  <td>{i.tentativas}</td>
                  <td>{i.retorno_em ? new Date(i.retorno_em).toLocaleString('pt-BR') : '—'}</td>
                  <td className="acoes">
                    <button title="Registrar ligação" onClick={() => {
                      setErro(''); setLigacao(i);
                      setResultado({ efetivada: true, situacao: 'promessa', valor: '', vencimento: '',
                        forma: 'dinheiro', retorno: '', observacao: i.observacao ?? '' });
                    }}>☎</button>
                  </td>
                </tr>
              ))}
              {itens.length === 0 &&
                <tr><td colSpan={6} className="vazio">Lote sem contatos.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>
      {detalhe && (
        <div className="modal-fundo" onClick={() => setDetalhe(null)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="grafico-titulo">{detalhe.nome} <span className="selo">somente leitura</span>
              <button className="modal-fechar" onClick={() => setDetalhe(null)}>✕</button></div>
            <div className="campos" style={{ gridTemplateColumns: '1fr' }}>
              <label>Telefone<input readOnly value={detalhe.telefone} /></label>
              <label>Endereço<input readOnly value={detalhe.endereco} /></label>
            </div>
            <div className="grafico-titulo">Últimas 3 doações</div>
            <div className="grade-wrap">
              <table className="grade">
                <thead><tr><th>Valor</th><th>Vencimento</th><th>Status</th></tr></thead>
                <tbody>
                  {detalhe.ultimas.map((d, idx) => (
                    <tr key={idx}>
                      <td>{Number(d.valor).toLocaleString('pt-BR',
                        { style: 'currency', currency: 'BRL' })}</td>
                      <td>{d.vencimento
                        ? new Date(`${d.vencimento}T12:00:00`).toLocaleDateString('pt-BR') : '—'}</td>
                      <td><span className="selo-status">{d.status}</span></td>
                    </tr>
                  ))}
                  {detalhe.ultimas.length === 0 &&
                    <tr><td colSpan={3} className="vazio">Sem doações anteriores.</td></tr>}
                </tbody>
              </table>
            </div>
            <button className="btn-exportar" onClick={() => setDetalhe(null)}>Fechar</button>
          </div>
        </div>
      )}
    </main>
  );

  return (
    <main className="pagina">
      <h2>Telemarketing</h2>
      <p className="subtitulo">Lotes de ligações — a promessa nasce do resultado da ligação.</p>
      <div className="painel">
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <input className="busca-grande" style={{ flex: 2 }} placeholder="Nome do novo lote…"
            value={novoLote.nome} onChange={(e) => setNovoLote({ ...novoLote, nome: e.target.value })} />
          <select className="busca-grande" style={{ flex: 1 }} value={novoLote.setor_id}
            onChange={(e) => setNovoLote({ ...novoLote, setor_id: e.target.value })}>
            <option value="">Setor…</option>
            {setores.map((s) => <option key={s.id} value={s.id}>{s.nome}</option>)}
          </select>
          <input type="date" className="busca-grande" style={{ flex: 1 }} value={novoLote.data}
            onChange={(e) => setNovoLote({ ...novoLote, data: e.target.value })} />
          <button className="btn-salvar" onClick={criarLote}>＋ Novo lote</button>
        </div>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginTop: 12 }}>
          <select className="busca-grande" style={{ flex: 2 }} value={auto.operador}
            onChange={(e) => setAuto({ ...auto, operador: e.target.value })}>
            <option value="">Operador de telemarketing…</option>
            {operadores.map((o) => <option key={o.user_id} value={o.user_id}>{o.nome}</option>)}
          </select>
          <select className="busca-grande" style={{ flex: 1 }} value={auto.setor_id}
            onChange={(e) => setAuto({ ...auto, setor_id: e.target.value })}>
            <option value="">Todos os setores</option>
            {setores.map((s) => <option key={s.id} value={s.id}>{s.nome}</option>)}
          </select>
          <label style={{ flex: 1, display: 'grid', gap: 4, fontWeight: 600 }}>
            Nº de ligações do lote
            <input className="busca-grande" type="number" min={1}
              value={auto.quantidade} placeholder="Ex.: 50"
              onChange={(e) => setAuto({ ...auto, quantidade: e.target.value })} />
          </label>
          <button className="btn-salvar" onClick={gerarAutomatico}>⚙ Gerar lote automático</button>
        </div>
        <p className="ajuda">Automático: doadores aleatórios que aceitam contato,
          nenhum contatado nos últimos 30 dias. Manual: nome + setor + data acima.</p>
        {erro && <p className="erro">{erro}</p>}
        {msg && <p className="delta">{msg}</p>}
        <div className="grade-wrap">
          <table className="grade">
            <thead><tr><th>Lote</th><th>Setor</th><th>Data</th><th>Contatos</th><th>Pendentes</th><th>Status</th><th></th></tr></thead>
            <tbody>
              {lotes.map((l) => (
                <tr key={l.id} onClick={() => abrirLote(l)}>
                  <td><b>{l.nome}</b></td><td>{l.setorNome}</td>
                  <td>{l.data_referencia
                    ? new Date(`${l.data_referencia}T12:00:00`).toLocaleDateString('pt-BR') : '—'}</td>
                  <td>{l.total}</td><td>{l.pendentes}</td>
                  <td><span className="selo-status">{l.status}</span></td>
                  <td className="acoes">
                    <button title="Abrir fila">☎</button>
                    {vinculo?.perfil === 'admin' && l.pendentes === l.total && (
                      <button title="Excluir lote (sem ligações)" className="perigo"
                        onClick={(e) => { e.stopPropagation(); excluirLote(l); }}>🗑</button>
                    )}
                  </td>
                </tr>
              ))}
              {lotes.length === 0 &&
                <tr><td colSpan={7} className="vazio">Nenhum lote cadastrado.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>
    </main>
  );
}
