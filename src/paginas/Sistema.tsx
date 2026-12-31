import { useEffect, useRef, useState } from 'react';
import { supabase } from '../lib/supabase';
import type { Vinculo } from '../lib/sessao';
import { nomeExibicao } from './Pessoas';

const brl = (v: number) => Number(v).toLocaleString('pt-BR',
  { style: 'currency', currency: 'BRL' });

// ---------- Portal do Doador (admin) ----------
export function PortalAdmin({ vinculo }: { vinculo: Vinculo | null }) {
  const [doadores, setDoadores] = useState<{ nome: string; total: number;
    qtd: number }[]>([]);
  const [erro, setErro] = useState('');
  useEffect(() => {
    if (!supabase || !vinculo) return;
    (async () => {
      const { data, error } = await supabase.from('doacoes')
        .select('doador_pessoa_id,valor').eq('empresa_id', vinculo.empresaId)
        .eq('status', 'pago').limit(10000);
      if (error) { setErro(error.message); return; }
      const por: Record<string, { total: number; qtd: number }> = {};
      for (const d of data ?? []) {
        por[d.doador_pessoa_id] = por[d.doador_pessoa_id] ?? { total: 0, qtd: 0 };
        por[d.doador_pessoa_id].total += Number(d.valor);
        por[d.doador_pessoa_id].qtd += 1;
      }
      const ids = Object.keys(por);
      let nomes: Record<string, string> = {};
      if (ids.length) {
        const { data: ps } = await supabase.from('pessoas')
          .select('id,nome,nome_social').in('id', ids);
        nomes = Object.fromEntries((ps ?? [])
          .map((p) => [p.id, nomeExibicao(p as never) || (p as {email?:string}).email || 'Funcionário']));
      }
      setDoadores(Object.entries(por).map(([id, v]) => ({
        nome: nomes[id] ?? '—', ...v })).sort((a, b) => b.total - a.total));
    })();
  }, [vinculo]);
  return (
    <main className="pagina">
      <h2>Portal do Doador</h2>
      <p className="subtitulo">Portal público em
        {' '}<a href="https://falling-voice-4574.ubersyssistemas.workers.dev"
          target="_blank" rel="noreferrer">falling-voice-4574.ubersyssistemas.workers.dev</a>
        {' '}· Pix via Asaas. Ranking de doadores (recebido):</p>
      <div className="painel">
        {erro && <p className="erro">{erro}</p>}
        <div className="grade-wrap">
          <table className="grade">
            <thead><tr><th>#</th><th>Doador</th><th>Doações</th><th>Total recebido</th></tr></thead>
            <tbody>
              {doadores.map((d, i) => (
                <tr key={i}><td>{i + 1}</td><td><b>{d.nome}</b></td>
                  <td>{d.qtd}</td><td>{brl(d.total)}</td></tr>
              ))}
              {doadores.length === 0 &&
                <tr><td colSpan={4} className="vazio">Nenhuma doação recebida.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>
    </main>
  );
}

// ---------- Chat Interno ----------
export function Chat({ vinculo }: { vinculo: Vinculo | null }) {
  const [mensagens, setMensagens] = useState<{ id: string; conteudo: string;
    autor: string; criado_em: string; minha: boolean }[]>([]);
  const [texto, setTexto] = useState('');
  const [erro, setErro] = useState('');
  const [destinatario, setDestinatario] = useState('');
  const [funcionarios, setFuncionarios] = useState<{ user_id: string; nome: string }[]>([]);
  const [ativos, setAtivos] = useState<Set<string>>(new Set());

  async function carregar() {
    if (!supabase || !vinculo) return;
    const { data: sess } = await supabase.auth.getSession();
    const meuId = sess.session?.user.id;
    let consulta = supabase.from('chat_mensagens')
      .select('id,conteudo,autor_user_id,criado_em')
      .eq('empresa_id', vinculo.empresaId);
    consulta = destinatario
      ? consulta.or(`and(autor_user_id.eq.${meuId},destinatario_user_id.eq.${destinatario}),and(autor_user_id.eq.${destinatario},destinatario_user_id.eq.${meuId})`)
      : consulta.eq('canal', 'geral').is('destinatario_user_id', null);
    const { data, error } = await consulta
      .order('criado_em', { ascending: false }).limit(100);
    if (error) { setErro(error.message); return; }
    const ids = [...new Set((data ?? []).map((m) => m.autor_user_id))];
    let nomes: Record<string, string> = {};
    if (ids.length) {
      const { data: vincs } = await supabase.from('usuarios_empresas')
        .select('user_id,pessoa_id').eq('empresa_id', vinculo.empresaId)
        .in('user_id', ids);
      const pessoaIds = [...new Set((vincs ?? []).map((v) => v.pessoa_id).filter(Boolean))] as string[];
      if (pessoaIds.length) {
        const { data: ps } = await supabase.from('pessoas')
          .select('id,nome,nome_social').in('id', pessoaIds);
        const porPessoa = Object.fromEntries((ps ?? [])
          .map((p) => [p.id, nomeExibicao(p as never) || (p as {email?:string}).email || 'Funcionário']));
        nomes = Object.fromEntries((vincs ?? [])
          .map((v) => [v.user_id, v.pessoa_id ? (porPessoa[v.pessoa_id] ?? '—') : '—']));
      }
    }
    setMensagens((data ?? []).reverse().map((m) => ({
      id: m.id, conteudo: m.conteudo, criado_em: m.criado_em,
      autor: nomes[m.autor_user_id] ?? '—', minha: m.autor_user_id === meuId,
    })));
  }
  useEffect(() => {
    carregar();
    const t = setInterval(carregar, 15000);
    return () => clearInterval(t);
  }, [vinculo, destinatario]);

  useEffect(() => {
    if (!supabase || !vinculo) return;
    (async () => {
      const { data: sessA } = await supabase!.auth.getSession();
      const meu = sessA.session?.user.id ?? '';
      const { data: msgs } = await supabase!.from('chat_mensagens')
        .select('autor_user_id,destinatario_user_id')
        .eq('empresa_id', vinculo.empresaId)
        .or(`autor_user_id.eq.${meu},destinatario_user_id.eq.${meu}`)
        .limit(1000);
      const conjunto = new Set<string>();
      (msgs ?? []).forEach((m) => {
        if (m.autor_user_id && m.autor_user_id !== meu) conjunto.add(m.autor_user_id);
        if (m.destinatario_user_id && m.destinatario_user_id !== meu)
          conjunto.add(m.destinatario_user_id);
      });
      setAtivos(conjunto);
      const rpc = await supabase!.rpc('chat_destinatarios',
        { _empresa_id: vinculo.empresaId });
      if (!rpc.error && rpc.data?.length) {
        setFuncionarios((rpc.data as { user_id: string; nome: string }[])
          .map((f) => ({ user_id: f.user_id, nome: f.nome })));
        return;
      }
      const { data: sess } = await supabase!.auth.getSession();
      let { data: vincs, error: erroVincs } = await supabase!.from('usuarios_empresas')
        .select('user_id,pessoa_id').eq('empresa_id', vinculo.empresaId)
        .neq('user_id', sess.session?.user.id ?? '');
      if (erroVincs || !vincs?.length) {
        const reserva = await supabase!.from('usuarios_empresas')
          .select('user_id,pessoa_id')
          .neq('user_id', sess.session?.user.id ?? '');
        vincs = reserva.data;
        erroVincs = reserva.error;
      }
      if (erroVincs) setErro(`Destinatários: ${erroVincs.message}`);
      const pessoaIds = [...new Set((vincs ?? []).map((v) => v.pessoa_id).filter(Boolean))] as string[];
      let nomes: Record<string, string> = {};
      if (pessoaIds.length) {
        const { data: ps } = await supabase!.from('pessoas')
          .select('id,nome,nome_social,email').in('id', pessoaIds);
        const porPessoa = Object.fromEntries((ps ?? [])
          .map((p) => [p.id, nomeExibicao(p as never) || (p as {email?:string}).email || 'Funcionário']));
        nomes = Object.fromEntries((vincs ?? [])
          .map((v) => [v.user_id, v.pessoa_id ? (porPessoa[v.pessoa_id] ?? '—') : '—']));
      }
      setFuncionarios((vincs ?? []).map((v) => ({
        user_id: v.user_id, nome: nomes[v.user_id] ?? '—' }))
        .sort((a, b) => a.nome.localeCompare(b.nome)));
    })();
  }, [vinculo]);

  async function enviar() {
    if (!supabase || !vinculo || !texto.trim()) return;
    const { data: sess } = await supabase.auth.getSession();
    const { error } = await supabase.from('chat_mensagens').insert({
      empresa_id: vinculo.empresaId,
      canal: destinatario ? 'direto' : 'geral',
      destinatario_user_id: destinatario || null,
      autor_user_id: sess.session?.user.id, conteudo: texto.trim(),
    });
    if (error) { setErro(error.message); return; }
    setTexto(''); carregar();
  }

  return (
    <main className="pagina">
      <h2>Chat Interno</h2>
      <p className="subtitulo">Canal geral ou conversa direta com um funcionário.</p>
      <div className="painel" style={{ marginBottom: 14 }}>
        <label style={{ display: 'grid', gap: 4, fontWeight: 600, maxWidth: 420 }}>
          Destinatário
          <select value={destinatario} onChange={(e) => setDestinatario(e.target.value)}>
            <option value="">Toda a equipe (canal geral)</option>
            {funcionarios.map((f) =>
              <option key={f.user_id} value={f.user_id}>{f.nome}</option>)}
          </select>
        </label>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 12 }}>
          <button className={!destinatario ? 'btn-primario' : 'btn-claro'}
            onClick={() => setDestinatario('')}>💬 Toda a equipe</button>
          {funcionarios.filter((f) =>
            ativos.has(f.user_id) || destinatario === f.user_id).map((f) => (
            <button key={f.user_id}
              className={destinatario === f.user_id ? 'btn-primario' : 'btn-claro'}
              onClick={() => setDestinatario(f.user_id)}>💬 {f.nome}</button>
          ))}
        </div>
      </div>
      <div className="painel">
        {erro && <p className="erro">{erro}</p>}
        <div style={{ display: 'grid', gap: 8, maxHeight: 480, overflowY: 'auto' }}>
          {mensagens.map((m) => (
            <div key={m.id} style={{ justifySelf: m.minha ? 'end' : 'start',
              maxWidth: '75%', padding: '8px 12px', borderRadius: 12,
              background: m.minha ? 'rgba(45,212,191,.18)' : 'rgba(148,163,184,.15)' }}>
              <b style={{ fontSize: 12 }}>{m.autor}</b>{' '}
              <span style={{ fontSize: 11, opacity: .7 }}>
                {new Date(m.criado_em).toLocaleString('pt-BR')}</span>
              <div>{m.conteudo}</div>
            </div>
          ))}
          {mensagens.length === 0 &&
            <p className="vazio">Nenhuma mensagem ainda.</p>}
        </div>
        <div style={{ display: 'flex', gap: 10, marginTop: 12 }}>
          <input className="busca-grande" style={{ flex: 1 }}
            placeholder="Escreva uma mensagem…" value={texto}
            onChange={(e) => setTexto(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') enviar(); }} />
          <button className="btn-salvar" onClick={enviar}>Enviar</button>
        </div>
      </div>
    </main>
  );
}

// ---------- Importação CSV (pessoas) ----------
const CAMPOS_IMPORT = ['ignorar', 'nome', 'documento', 'email', 'celular',
  'telefone', 'setor', 'logradouro', 'numero', 'bairro', 'cidade', 'uf', 'cep'];
export function Importacao({ vinculo }: { vinculo: Vinculo | null }) {
  const [separador, setSeparador] = useState(';');
  const [conteudo, setConteudo] = useState('');
  const [mapa, setMapa] = useState<string[]>([]);
  const [resultado, setResultado] = useState('');
  const [erro, setErro] = useState('');

  const linhas = conteudo.split(/\r?\n/).filter((l) => l.trim())
    .map((l) => l.split(separador).map((c) => c.trim().replace(/^"|"$/g, '')));
  const cabecalho = linhas[0] ?? [];
  const dados = linhas.slice(1);

  function aoCarregar(textoCsv: string) {
    setConteudo(textoCsv); setResultado(''); setErro('');
    const primeira = textoCsv.split(/\r?\n/).find((l) => l.trim()) ?? '';
    setMapa(primeira.split(separador).map((c) => {
      const nome = c.trim().toLowerCase();
      if (['nome', 'name', 'razao social'].includes(nome)) return 'nome';
      if (['documento', 'cpf', 'cnpj', 'cpf/cnpj'].includes(nome)) return 'documento';
      if (['email', 'e-mail'].includes(nome)) return 'email';
      if (['celular'].includes(nome)) return 'celular';
      if (['telefone', 'fone'].includes(nome)) return 'telefone';
      if (CAMPOS_IMPORT.includes(nome)) return nome;
      return 'ignorar';
    }));
  }

  async function importar() {
    if (!supabase || !vinculo) return;
    if (!mapa.includes('nome')) {
      setErro('Mapeie ao menos a coluna nome.'); return;
    }
    let ok = 0; let falhas = 0;
    for (const cols of dados) {
      const campo = (nome: string) => {
        const i = mapa.indexOf(nome);
        return i >= 0 ? (cols[i] ?? '') : '';
      };
      if (!campo('nome')) continue;
      const { error } = await supabase.from('pessoas').insert({
        empresa_id: vinculo.empresaId,
        nome: campo('nome').toUpperCase(),
        email: campo('email') || null,
        celular: campo('celular').replace(/\D/g, '') || null,
        telefone: campo('telefone').replace(/\D/g, '') || null,
        tipos: ['doador'], ativo: true,
        endereco: {
          logradouro: campo('logradouro').toUpperCase(),
          numero: campo('numero'), bairro: campo('bairro').toUpperCase(),
          cidade: campo('cidade').toUpperCase(), uf: campo('uf').toUpperCase(),
          cep: campo('cep').replace(/\D/g, ''),
        },
      });
      if (error) falhas += 1; else ok += 1;
    }
    setResultado(`${ok} pessoa(s) importada(s) como doador; ${falhas} falha(s).`);
  }

  return (
    <main className="pagina">
      <div className="visao-topo">
        <div><h2>Importação CSV</h2>
          <p className="subtitulo">Cole ou carregue um arquivo CSV, mapeie as colunas e revise a pré-visualização antes de importar.</p></div>
        <button className="btn-exportar" onClick={() => aoCarregar(
          'nome;documento;email;celular;bairro;cidade;uf\nMARIA EXEMPLO;123.456.789-00;maria@exemplo.com;(34)99999-0000;CENTRO;UBERLÂNDIA;MG')}>
          📄 Usar exemplo</button>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: 16 }}>
        <div className="painel">
          <div className="grafico-titulo">1. Arquivo</div>
          <div className="campos" style={{ gridTemplateColumns: '1fr 2fr' }}>
            <label>Separador<select value={separador}
              onChange={(e) => setSeparador(e.target.value)}>
              <option value=";">Ponto e vírgula (;)</option>
              <option value=",">Vírgula (,)</option>
              <option value="\t">Tabulação</option>
              <option value="|">Barra vertical (|)</option>
            </select></label>
            <label>Arquivo .csv<input type="file" accept=".csv,.txt"
              onChange={async (e) => {
                const f = e.target.files?.[0];
                if (f) aoCarregar(await f.text());
              }} /></label>
          </div>
          <textarea rows={8} style={{ width: '100%', marginTop: 10 }}
            placeholder="Cole aqui o conteúdo do CSV (primeira linha = cabeçalho)…"
            value={conteudo} onChange={(e) => aoCarregar(e.target.value)} />
        </div>
        <div className="painel">
          <div className="grafico-titulo">2. Mapeamento de colunas</div>
          {cabecalho.length === 0
            ? <p className="subtitulo">Carregue um arquivo para mapear as colunas.</p>
            : cabecalho.map((c, i) => (
              <label key={i} style={{ display: 'grid', gap: 4, marginBottom: 8 }}>
                {c || `Coluna ${i + 1}`}
                <select value={mapa[i] ?? 'ignorar'} onChange={(e) => {
                  const novo = [...mapa]; novo[i] = e.target.value; setMapa(novo);
                }}>
                  {CAMPOS_IMPORT.map((campo) =>
                    <option key={campo} value={campo}>{campo}</option>)}
                </select>
              </label>
            ))}
        </div>
      </div>
      <div className="visao-topo" style={{ marginTop: 16 }}>
        <h3>3. Pré-visualização</h3>
        <button className="btn-salvar" disabled={!dados.length} onClick={importar}>
          ⬆ Importar</button>
      </div>
      <div className="painel">
        {erro && <p className="erro">{erro}</p>}
        {resultado && <p className="delta">{resultado}</p>}
        {dados.length === 0
          ? <p className="vazio">Nada para pré-visualizar. Carregue um CSV e mapeie ao menos nome e documento.</p>
          : (
            <div className="grade-wrap">
              <table className="grade">
                <thead><tr>{cabecalho.map((c, i) =>
                  <th key={i}>{c} → {mapa[i] ?? 'ignorar'}</th>)}</tr></thead>
                <tbody>
                  {dados.slice(0, 50).map((cols, i) => (
                    <tr key={i}>{cabecalho.map((_, j) =>
                      <td key={j}>{cols[j] ?? ''}</td>)}</tr>
                  ))}
                </tbody>
              </table>
              <p className="subtitulo">{dados.length} linha(s) para importar.</p>
            </div>
          )}
      </div>
    </main>
  );
}

// ---------- Logs e Auditoria ----------
export function Logs({ vinculo }: { vinculo: Vinculo | null }) {
  const [lista, setLista] = useState<{ id: string; tabela: string;
    acao: string | null; operacao: string | null; criado_em: string }[]>([]);
  const [erro, setErro] = useState('');
  useEffect(() => {
    if (!supabase || !vinculo) return;
    supabase.from('logs_auditoria')
      .select('id,tabela,acao,operacao,criado_em')
      .eq('empresa_id', vinculo.empresaId)
      .order('criado_em', { ascending: false }).limit(300)
      .then(({ data, error }) => {
        if (error) { setErro(error.message); return; }
        setLista(data ?? []);
      });
  }, [vinculo]);
  return (
    <main className="pagina">
      <h2>Logs e Auditoria</h2>
      <p className="subtitulo">Registro de operações e exclusões.</p>
      <div className="painel">
        {erro && <p className="erro">{erro}</p>}
        <div className="grade-wrap">
          <table className="grade">
            <thead><tr><th>Data/hora</th><th>Tabela</th><th>Ação</th></tr></thead>
            <tbody>
              {lista.map((l) => (
                <tr key={l.id}>
                  <td>{new Date(l.criado_em).toLocaleString('pt-BR')}</td>
                  <td>{l.tabela}</td><td>{l.acao ?? l.operacao ?? '—'}</td>
                </tr>
              ))}
              {lista.length === 0 &&
                <tr><td colSpan={3} className="vazio">Nenhum log registrado.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>
    </main>
  );
}

// ---------- Configurações / Integrações (só dono) ----------
interface Integracao { id?: string; chave: string; nome: string;
  categoria: string; provedor: string | null; ativo: boolean;
  ambiente: string | null; segredo_ref: string | null;
  ultimo_teste_ok: boolean | null }
const CATALOGO: Integracao[] = [
  { chave: 'asaas', nome: 'Asaas (Pix/Boleto)', categoria: 'Pagamentos', provedor: 'Asaas', ativo: true, ambiente: 'producao', segredo_ref: 'ASAAS_API_KEY', ultimo_teste_ok: null },
  { chave: 'email', nome: 'E-mail transacional', categoria: 'Comunicação', provedor: '', ativo: false, ambiente: 'producao', segredo_ref: 'EMAIL_API_KEY', ultimo_teste_ok: null },
  { chave: 'whatsapp', nome: 'WhatsApp (Meta)', categoria: 'Comunicação', provedor: 'Meta', ativo: false, ambiente: 'producao', segredo_ref: 'WHATSAPP_TOKEN', ultimo_teste_ok: null },
  { chave: 'portal_doador', nome: 'Portal do Doador', categoria: 'Portal', provedor: 'Cloudflare', ativo: true, ambiente: 'producao', segredo_ref: null, ultimo_teste_ok: null },
  { chave: 'viacep', nome: 'ViaCEP / IBGE', categoria: 'Públicas', provedor: 'ViaCEP', ativo: true, ambiente: 'producao', segredo_ref: null, ultimo_teste_ok: null },
  { chave: 'openai', nome: 'OpenAI', categoria: 'IA', provedor: 'OpenAI', ativo: false, ambiente: 'producao', segredo_ref: 'OPENAI_API_KEY', ultimo_teste_ok: null },
  { chave: 'supabase', nome: 'Supabase (base)', categoria: 'Infraestrutura', provedor: 'Supabase', ativo: true, ambiente: 'producao', segredo_ref: null, ultimo_teste_ok: null },
];
export function Configuracoes({ vinculo }: { vinculo: Vinculo | null }) {
  const [dono, setDono] = useState<boolean | null>(null);
  const [lista, setLista] = useState<Integracao[]>(CATALOGO);
  const [erro, setErro] = useState(''); const [msg, setMsg] = useState('');

  useEffect(() => {
    if (!supabase || !vinculo) return;
    (async () => {
      const { data: sess } = await supabase.auth.getSession();
      const { data: donoRow } = await supabase.from('sistema_donos')
        .select('user_id').eq('user_id', sess.session?.user.id ?? '')
        .maybeSingle();
      setDono(Boolean(donoRow));
      const { data } = await supabase.from('integracoes')
        .select('id,chave,nome,categoria,provedor,ativo,ambiente,segredo_ref,ultimo_teste_ok')
        .eq('empresa_id', vinculo.empresaId).limit(200);
      if (data?.length) {
        setLista(CATALOGO.map((c) => {
          const salva = data.find((d) => d.chave === c.chave);
          return salva ? { ...c, ...salva } : c;
        }));
      }
    })();
  }, [vinculo]);

  async function salvar(i: Integracao) {
    if (!supabase || !vinculo || !dono) return;
    const corpo = { empresa_id: vinculo.empresaId, chave: i.chave,
      nome: i.nome, categoria: i.categoria, provedor: i.provedor || null,
      ativo: i.ativo, ambiente: i.ambiente, segredo_ref: i.segredo_ref };
    const { error } = i.id
      ? await supabase.from('integracoes').update(corpo).eq('id', i.id)
      : await supabase.from('integracoes').insert(corpo);
    if (error) { setErro(`Não salvo: ${error.message}`); return; }
    setMsg(`Integração ${i.nome} salva.`);
  }

  async function testar(i: Integracao) {
    if (!supabase) return;
    const { data, error } = await supabase.functions
      .invoke('integracoes', { body: { acao: 'testar', chave: i.chave } });
    if (error) { setErro(`Teste ${i.nome}: ${error.message}`); return; }
    setMsg(`Teste ${i.nome}: ${JSON.stringify(data)}`);
  }

  if (dono === false) return (
    <main className="pagina">
      <h2>Configurações</h2>
      <div className="painel">
        <p>Configuração de integrações é exclusiva do <b>dono do sistema</b>.</p>
        <p className="subtitulo">Empresa: {vinculo?.empresaNome} · Unidade: {vinculo?.unidadeNome} · Perfil: {vinculo?.perfil}</p>
      </div>
    </main>
  );

  return (
    <main className="pagina">
      <h2>Configurações</h2>
      <p className="subtitulo">Base de dados conectada e integrações — somente o dono do sistema.
        Segredos ficam só no servidor (Supabase Edge Functions Secrets); aqui vai só o nome da variável.</p>
      <div className="painel">
        <div className="grafico-titulo">Base de dados em uso</div>
        <div className="campos">
          <label>Empresa<input readOnly value={vinculo?.empresaNome ?? ''} /></label>
          <label>Unidade<input readOnly value={vinculo?.unidadeNome ?? ''} /></label>
          <label>Projeto Supabase<input readOnly value="lfzphibnwnvirjyexbkl" /></label>
          <label>Endereço<input readOnly value="https://lfzphibnwnvirjyexbkl.supabase.co" /></label>
        </div>
      </div>
      {erro && <p className="erro">{erro}</p>}
      {msg && <p className="delta">{msg}</p>}
      {lista.map((i, idx) => (
        <div className="painel" key={i.chave} style={{ marginTop: 14 }}>
          <div className="visao-topo">
            <div><b>{i.nome}</b> <span className="selo-tipo">{i.categoria}</span>
              {i.ultimo_teste_ok !== null &&
                <span className="selo-status">{i.ultimo_teste_ok ? 'teste ok' : 'teste falhou'}</span>}</div>
            <label className="interruptor">
              <input type="checkbox" checked={i.ativo} onChange={(e) => {
                const nova = [...lista]; nova[idx] = { ...i, ativo: e.target.checked };
                setLista(nova);
              }} /> Ativa</label>
          </div>
          <div className="campos" style={{ gridTemplateColumns: '1fr 1fr 1fr auto auto' }}>
            <label>Provedor<input value={i.provedor ?? ''} onChange={(e) => {
              const nova = [...lista]; nova[idx] = { ...i, provedor: e.target.value };
              setLista(nova);
            }} /></label>
            <label>Ambiente<select value={i.ambiente ?? 'producao'} onChange={(e) => {
              const nova = [...lista]; nova[idx] = { ...i, ambiente: e.target.value };
              setLista(nova);
            }}>
              <option value="producao">Produção</option>
              <option value="homologacao">Homologação</option>
            </select></label>
            <label>Segredo no servidor (nome da variável)
              <input value={i.segredo_ref ?? ''} placeholder="Sem segredo"
                onChange={(e) => {
                  const nova = [...lista];
                  nova[idx] = { ...i, segredo_ref: e.target.value.toUpperCase() || null };
                  setLista(nova);
                }} /></label>
            <button className="btn-exportar" style={{ alignSelf: 'end' }}
              onClick={() => testar(i)}>Testar conexão</button>
            <button className="btn-salvar" style={{ alignSelf: 'end' }}
              onClick={() => salvar(i)}>▣ Salvar</button>
          </div>
          {i.chave === 'whatsapp' &&
            <p className="subtitulo">WhatsApp permanece desconectado por decisão do dono; ativar aqui não conecta sem o token no servidor.</p>}
        </div>
      ))}
      <p className="subtitulo" style={{ marginTop: 14 }}>© UberSys · ubersys.com.br</p>
    </main>
  );
}
