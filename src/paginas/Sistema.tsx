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
          .map((p) => [p.id, nomeExibicao(p as never)]));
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

  async function carregar() {
    if (!supabase || !vinculo) return;
    const { data: sess } = await supabase.auth.getSession();
    const meuId = sess.session?.user.id;
    const { data, error } = await supabase.from('chat_mensagens')
      .select('id,conteudo,autor_user_id,criado_em')
      .eq('empresa_id', vinculo.empresaId).eq('canal', 'geral')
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
          .map((p) => [p.id, nomeExibicao(p as never)]));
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
  }, [vinculo]);

  async function enviar() {
    if (!supabase || !vinculo || !texto.trim()) return;
    const { data: sess } = await supabase.auth.getSession();
    const { error } = await supabase.from('chat_mensagens').insert({
      empresa_id: vinculo.empresaId, canal: 'geral',
      autor_user_id: sess.session?.user.id, conteudo: texto.trim(),
    });
    if (error) { setErro(error.message); return; }
    setTexto(''); carregar();
  }

  return (
    <main className="pagina">
      <h2>Chat Interno</h2>
      <p className="subtitulo">Canal geral da equipe.</p>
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
export function Importacao({ vinculo }: { vinculo: Vinculo | null }) {
  const [resultado, setResultado] = useState('');
  const [erro, setErro] = useState('');
  const ref = useRef<HTMLInputElement>(null);

  async function importar(arquivo: File) {
    if (!supabase || !vinculo) return;
    const textoCsv = await arquivo.text();
    const linhas = textoCsv.split(/\r?\n/).filter((l) => l.trim());
    if (linhas.length < 2) { setErro('CSV vazio.'); return; }
    const sep = linhas[0].includes(';') ? ';' : ',';
    const cab = linhas[0].split(sep).map((c) => c.trim().toLowerCase());
    const idx = (nomes: string[]) => cab.findIndex((c) => nomes.includes(c));
    const iNome = idx(['nome', 'name']); const iEmail = idx(['email', 'e-mail']);
    const iCel = idx(['celular', 'telefone', 'fone']);
    if (iNome < 0) { setErro('CSV precisa de coluna "nome".'); return; }
    let ok = 0; let falhas = 0;
    for (const linha of linhas.slice(1)) {
      const cols = linha.split(sep).map((c) => c.trim().replace(/^"|"$/g, ''));
      if (!cols[iNome]) continue;
      const { error } = await supabase.from('pessoas').insert({
        empresa_id: vinculo.empresaId, nome: cols[iNome].toUpperCase(),
        email: iEmail >= 0 ? cols[iEmail] || null : null,
        celular: iCel >= 0 ? cols[iCel].replace(/\D/g, '') || null : null,
        tipos: ['doador'], ativo: true,
      });
      if (error) falhas += 1; else ok += 1;
    }
    setResultado(`${ok} pessoa(s) importada(s) como doador; ${falhas} falha(s).`);
  }

  return (
    <main className="pagina">
      <h2>Importação CSV</h2>
      <p className="subtitulo">Importa pessoas como doadores. Colunas: nome (obrigatória), email, celular.</p>
      <div className="painel">
        <input ref={ref} type="file" accept=".csv" hidden
          onChange={(e) => { if (e.target.files?.[0]) importar(e.target.files[0]); }} />
        <button className="btn-salvar" onClick={() => ref.current?.click()}>
          ⬆ Importar CSV de pessoas</button>
        {erro && <p className="erro">{erro}</p>}
        {resultado && <p className="delta">{resultado}</p>}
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

// ---------- Configurações ----------
export function Configuracoes({ vinculo }: { vinculo: Vinculo | null }) {
  return (
    <main className="pagina">
      <h2>Configurações</h2>
      <div className="painel" style={{ maxWidth: 760 }}>
        <div className="campos">
          <label>Empresa<input readOnly value={vinculo?.empresaNome ?? ''} /></label>
          <label>Unidade<input readOnly value={vinculo?.unidadeNome ?? ''} /></label>
          <label>Seu perfil<input readOnly value={vinculo?.perfil ?? ''} /></label>
          <label>Ambiente<input readOnly value="Homologação (dados reais)" /></label>
        </div>
        <p className="subtitulo" style={{ marginTop: 14 }}>
          Integrações (Asaas/Pix, e-mail) usam segredos somente no servidor
          (Supabase Edge Functions). WhatsApp permanece desconectado por
          decisão do dono do sistema.</p>
        <p className="subtitulo">© UberSys · ubersys.com.br</p>
      </div>
    </main>
  );
}
