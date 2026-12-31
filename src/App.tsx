import { useEffect, useState } from 'react';
import { NavLink, Route, Routes, useNavigate, useOutletContext } from 'react-router-dom';
import { MODULOS, type Perfil } from './lib/modulos';
import { carregarVinculos, ROTULO_PERFIL, type Vinculo } from './lib/sessao';
import { supabase, supabaseConfigured } from './lib/supabase';
import Pessoas from './paginas/Pessoas';
import Unidades from './paginas/Unidades';
import Usuarios from './paginas/Usuarios';
import Localidades from './paginas/Localidades';
import Promessas from './paginas/Promessas';
import Telemarketing from './paginas/Telemarketing';
import Recebidas from './paginas/Recebidas';
import Coleta from './paginas/Coleta';
import Bordero from './paginas/Bordero';
import Rota from './paginas/Rota';
import { Vales } from './paginas/Vales';
import Financeiro from './paginas/Financeiro';
import Comissoes from './paginas/Comissoes';
import Estoque from './paginas/Estoque';
import Fiscal from './paginas/Fiscal';
import Agenda from './paginas/Agenda';
import Farmacia from './paginas/Farmacia';
import Relatorios from './paginas/Relatorios';
import { PortalAdmin, Chat, Importacao, Logs, Configuracoes } from './paginas/Sistema';

const COPYRIGHT = '© UberSys · ubersys.com.br';

function Login() {
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState('');
  const [erro, setErro] = useState(() => {
    const q = new URLSearchParams(window.location.search);
    if (q.has('sem-vinculo')) return 'Seu login não tem vínculo ativo com nenhuma empresa. Fale com o administrador.';
    if (q.get('erro')) return `Login aceito, mas a sessão não carregou: ${q.get('erro')}`;
    return '';
  });
  const [carregando, setCarregando] = useState(false);
  const [recuperando, setRecuperando] = useState(false);
  const [aviso, setAviso] = useState('');

  async function entrar(e: React.FormEvent) {
    e.preventDefault();
    setErro('');
    if (!supabase) { setErro('Ambiente de homologação ainda não configurado (URL/chave pública).'); return; }
    setCarregando(true);
    const { error } = await supabase.auth.signInWithPassword({ email, password: senha });
    setCarregando(false);
    if (error) {
      const m = error.message || '';
      if (/invalid api key/i.test(m)) setErro('Chave pública inválida na Cloudflare (VITE_SUPABASE_ANON_KEY). Confira se é a anon/publishable do projeto AcraacProject_2026.');
      else if (/invalid login credentials/i.test(m)) setErro('E-mail ou senha inválidos. Use o mesmo login do SIGO desktop.');
      else if (/email not confirmed/i.test(m)) setErro('E-mail ainda não confirmado no Supabase Auth.');
      else if (/failed to fetch|network/i.test(m)) setErro('Sem conexão com o Supabase. Confira a VITE_SUPABASE_URL.');
      else setErro(`Não foi possível entrar: ${m}`);
      return;
    }
    navigate('/');
  }

  async function esqueciSenha(e: React.FormEvent) {
    e.preventDefault();
    setErro(''); setAviso('');
    if (!supabase) { setErro('Ambiente ainda não configurado.'); return; }
    setCarregando(true);
    const { data, error } = await supabase.functions.invoke('criar-usuario', {
      body: { acao: 'enviar_link_redefinicao', email: email.trim(),
        redirect_to: `${window.location.origin}/trocar-senha` },
    });
    setCarregando(false);
    if (error || !data?.ok) {
      let detalhe = data?.erro ?? '';
      if (!detalhe && error) {
        try {
          const corpo = await (error as { context?: Response }).context?.json();
          detalhe = corpo?.erro ?? '';
        } catch { /* mantém genérico */ }
      }
      setErro(`Não foi possível enviar: ${detalhe || error?.message || 'tente novamente'}`);
      return;
    }
    setAviso('Se este login existir, o link de redefinição será enviado para o e-mail do cadastro da pessoa. Confira a caixa de entrada e o spam.');
  }

  return (
    <main className="login-wrap">
      <form className="login-card" onSubmit={recuperando ? esqueciSenha : entrar}>
        <img src="/sigo-logo.svg" alt="SIGO" className="login-logo" />
        <h1>SIGO</h1>
        <p className="sub">Sistema Integrado de Gestão de ONGs</p>
        {!supabaseConfigured && <p className="aviso">Homologação: aguardando configuração do Supabase.</p>}
        <label>E-mail<input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="username" /></label>
        {!recuperando && (
          <label>Senha<input type="password" required value={senha} onChange={(e) => setSenha(e.target.value)} autoComplete="current-password" /></label>
        )}
        {erro && <p className="erro">{erro}</p>}
      
        {aviso && <p className="delta">{aviso}</p>}
        <button className="btn-entrar" disabled={carregando}>
          {carregando ? 'Aguarde…' : recuperando ? 'Enviar link de redefinição' : 'Entrar'}</button>
        <button type="button" className="link-senha"
          onClick={() => { setRecuperando(!recuperando); setErro(''); setAviso(''); }}>
          {recuperando ? '← Voltar ao login' : 'Esqueci minha senha'}</button>
        <p style={{ textAlign: 'center', marginTop: 14 }}>
          Doador? <a href="https://falling-voice-4574.ubersyssistemas.workers.dev"
            target="_blank" rel="noreferrer"
            style={{ color: '#2dd4bf', fontWeight: 600 }}>
            Acesse o portal do doador</a>
        </p>
        <footer>{COPYRIGHT}<br /><span className="build">build {__BUILD_STAMP__}</span></footer>
      </form>
    </main>
  );
}

function Shell() {
  const [tema, setTema] = useState<'escuro' | 'claro'>(
    () => (localStorage.getItem('sigo-tema') as 'escuro' | 'claro') || 'escuro',
  );
  useEffect(() => {
    document.documentElement.dataset.tema = tema;
    localStorage.setItem('sigo-tema', tema);
  }, [tema]);
  const [recolhido, setRecolhido] = useState(false);
  const [busca, setBusca] = useState('');
  const [vinculo, setVinculo] = useState<Vinculo | null>(null);
  const [carregandoSessao, setCarregandoSessao] = useState(supabaseConfigured);
  const navigate = useNavigate();

  useEffect(() => {
    if (!supabase) return;
    (async () => {
      const { data } = await supabase.auth.getSession();
      const user = data.session?.user;
      if (!user) { navigate('/login'); return; }
      if (user.user_metadata?.trocar_senha) { navigate('/trocar-senha'); return; }
      try {
        const vinculos = await carregarVinculos(user.id);
        if (vinculos.length === 0) {
          await supabase.auth.signOut();
          navigate('/login?sem-vinculo=1');
          return;
        }
        setVinculo(vinculos[0]);
      } catch (e) {
        navigate(`/login?erro=${encodeURIComponent(e instanceof Error ? e.message : 'sessão')}`);
        return;
      }
      setCarregandoSessao(false);
    })();
  }, [navigate]);

  const perfil: Perfil | null = vinculo?.perfil ?? null;
  const permitidos = perfil ? MODULOS.filter((m) => m.perfis.includes(perfil)) : MODULOS;
  const grupos = [...new Set(permitidos.map((m) => m.grupo))];
  const visiveis = permitidos.filter((m) => m.nome.toLowerCase().includes(busca.toLowerCase()));

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'b') { e.preventDefault(); setRecolhido((v) => !v); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  async function sair() { await supabase?.auth.signOut(); navigate('/login'); }

  if (carregandoSessao) {
    return <main className="login-wrap"><div className="login-card">
      <img src="/sigo-logo.svg" alt="SIGO" className="login-logo" />
      <p className="sub">Carregando sua sessão…</p>
      <footer>{COPYRIGHT}</footer>
    </div></main>;
  }

  return (
    <div className={`shell ${recolhido ? 'recolhido' : ''}`}>
      <aside>
        <button className="logo-btn" onClick={() => navigate('/')} title="Início">
          <img src="/sigo-logo.svg" alt="SIGO" />
          {!recolhido && <span>SIGO</span>}
        </button>
        {!recolhido && <input className="busca" placeholder="Buscar módulo…" value={busca} onChange={(e) => setBusca(e.target.value)} />}
        <nav>
          {grupos.map((g) => (
            <div key={g}>
              {!recolhido && <p className="grupo">{g}</p>}
              {visiveis.filter((m) => m.grupo === g).map((m) => (
                <NavLink key={m.rota} to={m.rota} title={`${m.nome} (Fase ${m.fase})`}>
                  {recolhido ? m.nome.slice(0, 2).toUpperCase() : m.nome}
                </NavLink>
              ))}
            </div>
          ))}
        </nav>
        <button className="sair" onClick={sair}>Sair</button>
        {!recolhido && <footer>{COPYRIGHT}</footer>}
      </aside>
      <section className="conteudo">
        <header>
          <button onClick={() => setRecolhido((v) => !v)} title="Recolher/expandir menu (Ctrl+B)">☰</button>
          <span className="empresa-pill">{vinculo ? `${vinculo.empresaNome}${vinculo.unidadeNome ? ` · ${vinculo.unidadeNome}` : ''}` : 'SIGO WEB — Homologação'}</span>
          <span className="homolog">HOMOLOGAÇÃO</span>
          <span className="usuario-box">
            <span className="build">build {__BUILD_STAMP__}</span>
            <button className="btn-tema" onClick={() => setTema(tema === 'escuro' ? 'claro' : 'escuro')}
              title="Alternar tema claro/escuro">{tema === 'escuro' ? '☀ Claro' : '☾ Escuro'}</button>
            <span className="usuario-pill">{vinculo ? (ROTULO_PERFIL[vinculo.perfil] ?? vinculo.perfil) : 'Administrador'} ▾</span>
            <span className="avatar">{(ROTULO_PERFIL[vinculo?.perfil ?? 'admin'] ?? 'A').slice(0, 1)}</span>
          </span>
        </header>
        <Routes>
          <Route path="/" element={<VisaoGeral vinculo={vinculo} />} />
          <Route path="/pessoas" element={<Pessoas vinculo={vinculo} />} />
          <Route path="/unidades" element={<Unidades vinculo={vinculo} />} />
          <Route path="/usuarios" element={<Usuarios vinculo={vinculo} />} />
          <Route path="/localidades" element={<Localidades vinculo={vinculo} />} />
          <Route path="/promessas" element={<Promessas vinculo={vinculo} />} />
          <Route path="/telemarketing" element={<Telemarketing vinculo={vinculo} />} />
          <Route path="/recebidas" element={<Recebidas vinculo={vinculo} />} />
          <Route path="/coleta" element={<Coleta vinculo={vinculo} />} />
          <Route path="/bordero" element={<Bordero vinculo={vinculo} />} />
          <Route path="/rota" element={<Rota vinculo={vinculo} />} />
          <Route path="/vales" element={<Vales vinculo={vinculo} />} />
          <Route path="/financeiro" element={<Financeiro vinculo={vinculo} />} />
          <Route path="/comissoes" element={<Comissoes vinculo={vinculo} />} />
          <Route path="/estoque" element={<Estoque vinculo={vinculo} />} />
          <Route path="/fiscal" element={<Fiscal vinculo={vinculo} />} />
          <Route path="/agenda" element={<Agenda vinculo={vinculo} />} />
          <Route path="/farmacia" element={<Farmacia vinculo={vinculo} />} />
          <Route path="/relatorios" element={<Relatorios vinculo={vinculo} />} />
          <Route path="/fabrica" element={<Relatorios vinculo={vinculo} />} />
          <Route path="/portal-admin" element={<PortalAdmin vinculo={vinculo} />} />
          <Route path="/chat" element={<Chat vinculo={vinculo} />} />
          <Route path="/importacao" element={<Importacao vinculo={vinculo} />} />
          <Route path="/logs" element={<Logs vinculo={vinculo} />} />
          <Route path="/configuracoes" element={<Configuracoes vinculo={vinculo} />} />
          {MODULOS.filter((m) => m.rota !== '/' && m.rota !== '/pessoas' && m.rota !== '/unidades' && m.rota !== '/usuarios' && m.rota !== '/localidades' && m.rota !== '/promessas' && m.rota !== '/telemarketing' && m.rota !== '/recebidas' && m.rota !== '/coleta' && m.rota !== '/bordero' && m.rota !== '/rota' && m.rota !== '/vales' && m.rota !== '/financeiro' && m.rota !== '/comissoes' && m.rota !== '/estoque' && m.rota !== '/fiscal' && m.rota !== '/agenda' && m.rota !== '/farmacia' && m.rota !== '/relatorios' && m.rota !== '/fabrica' && m.rota !== '/portal-admin' && m.rota !== '/chat' && m.rota !== '/importacao' && m.rota !== '/logs' && m.rota !== '/configuracoes').map((m) => (
            <Route key={m.rota} path={m.rota} element={<Pagina titulo={m.nome} texto={`Módulo previsto na Fase ${m.fase}. Paridade com o desktop será validada antes da virada.`} />} />
          ))}
        </Routes>
        <footer className="rodape">{COPYRIGHT}</footer>
      </section>
    </div>
  );
}


type Periodo = 'dia' | 'semana' | 'mes' | 'ano';
function intervalo(p: Periodo): [string, string] {
  const hoje = new Date(); const iso = (d: Date) => d.toISOString().slice(0, 10);
  const ini = new Date(hoje);
  if (p === 'semana') ini.setDate(hoje.getDate() - 6);
  if (p === 'mes') ini.setDate(1);
  if (p === 'ano') { ini.setMonth(0); ini.setDate(1); }
  return [iso(ini), iso(hoje)];
}
const brl = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const num = (v: number) => Math.round(v).toLocaleString('pt-BR');

function VisaoGeral({ vinculo }: { vinculo: Vinculo | null }) {
  const [extrato, setExtrato] = useState(false);
  const [periodo, setPeriodo] = useState<Periodo>('mes');
  const [d, setD] = useState<Record<string, number> | null>(null);
  const [serie, setSerie] = useState<{ rotulo: string; valor: number }[]>([]);
  const [erro, setErro] = useState('');
  useEffect(() => {
    if (!supabase || !vinculo) return;
    const [inicio, fim] = intervalo(periodo);
    // Coletor/operador: indicadores só dele (RLS não libera o BI geral)
    if (['coletor', 'operador_telemarketing'].includes(vinculo.perfil)) {
      (async () => {
        const { data: sess } = await supabase!.auth.getSession();
        const meuId = sess.session?.user.id ?? '';
        const fimDia = `${fim}T23:59:59`;
        if (vinculo.perfil === 'coletor') {
          const { data: cols, error } = await supabase!.from('coletas')
            .select('valor,status,agendada_para,realizada_em')
            .eq('empresa_id', vinculo.empresaId)
            .eq('coletor_user_id', meuId).limit(10000);
          if (error) { setErro(`Não foi possível carregar os indicadores: ${error.message}`); return; }
          const noPeriodo = (cols ?? []).filter((c) =>
            (c.realizada_em ?? c.agendada_para ?? '') >= inicio
            && (c.realizada_em ?? c.agendada_para ?? '') <= fimDia);
          const coletadas = noPeriodo.filter((c) => c.status === 'coletado');
          const pendentes = (cols ?? []).filter((c) =>
            ['pendente', 'em_rota'].includes(c.status));
          setD({
            atendimentos_qtd: coletadas.length,
            promessas_abertas_qtd: pendentes.length,
            promessas_abertas_valor: pendentes.reduce((s, c) => s + Number(c.valor), 0),
            arrecadacao_valor: coletadas.reduce((s, c) => s + Number(c.valor), 0),
            arrecadacao_qtd: coletadas.length,
            coleta_coletadas_qtd: coletadas.length,
            coleta_pendentes_qtd: pendentes.length,
            coleta_nao_coletadas_qtd: noPeriodo.filter((c) =>
              ['nao_encontrado', 'recusado', 'reagendado'].includes(c.status)).length,
            coleta_canceladas_qtd: noPeriodo.filter((c) =>
              c.status === 'cancelado').length,
            coleta_valor_coletado: coletadas.reduce((s, c) => s + Number(c.valor), 0),
            // Meta = soma das promessas do período (efetivadas ou não);
            // recebidas = % efetivo de recebimento sobre a meta.
            meta_mensal: noPeriodo.reduce((s, c) => s + Number(c.valor), 0),
            conversao_percentual: (() => {
              const meta = noPeriodo.reduce((s, c) => s + Number(c.valor), 0);
              const recebido = coletadas.reduce((s, c) => s + Number(c.valor), 0);
              return meta > 0 ? recebido / meta * 100 : 0;
            })(),
            telemarketing_contatos: noPeriodo.length,
          });
        } else {
          const { data: promessas, error } = await supabase!.from('doacoes')
            .select('valor,status,criado_em,pago_em')
            .eq('empresa_id', vinculo.empresaId)
            .eq('operador_user_id', meuId)
            .gte('criado_em', inicio).lte('criado_em', fimDia).limit(10000);
          if (error) { setErro(`Não foi possível carregar os indicadores: ${error.message}`); return; }
          const abertas = (promessas ?? []).filter((p) => p.status === 'aberto');
          const pagas = (promessas ?? []).filter((p) => p.status === 'pago');
          setD({
            atendimentos_qtd: (promessas ?? []).length,
            promessas_abertas_qtd: abertas.length,
            promessas_abertas_valor: abertas.reduce((s, p) => s + Number(p.valor), 0),
            arrecadacao_valor: pagas.reduce((s, p) => s + Number(p.valor), 0),
            arrecadacao_qtd: pagas.length,
            conversao_percentual: (promessas ?? []).length
              ? pagas.length / (promessas ?? []).length * 100 : 0,
            telemarketing_contatos: (promessas ?? []).length,
          });
        }
        const { data: regras } = await supabase!.from('regras_comissao')
          .select('meta_mensal,percentual,aplica_a,beneficiario_user_id')
          .eq('empresa_id', vinculo.empresaId).eq('ativo', true).limit(100);
        const minha = (regras ?? []).find((r) =>
          r.beneficiario_user_id === meuId)
          ?? (regras ?? []).find((r) => r.aplica_a === vinculo.perfil);
        if (minha?.meta_mensal && vinculo.perfil !== 'coletor') {
          setD((antes) => ({ ...(antes ?? {}),
            meta_mensal: Number(minha.meta_mensal) }));
        }
        // Previsão de comissão: recebido no período × % cadastrado,
        // descontando o que já foi pago no período.
        let percentual = Number(minha?.percentual ?? 0);
        if (!percentual && vinculo.pessoaId) {
          const { data: func } = await supabase!.from('funcionarios')
            .select('comissao_tipo,comissao_valor')
            .eq('pessoa_id', vinculo.pessoaId).limit(1);
          if (func?.[0]?.comissao_tipo !== 'fixo')
            percentual = Number(func?.[0]?.comissao_valor ?? 0);
        }
        const { data: pagas } = await supabase!.from('comissoes')
          .select('valor,situacao,pago_em')
          .eq('empresa_id', vinculo.empresaId)
          .eq('beneficiario_user_id', meuId)
          .eq('situacao', 'pago')
          .gte('pago_em', inicio).lte('pago_em', fimDia).limit(1000);
        const { data: valesRecebidos } = await supabase!.from('vales')
          .select('valor,ciencia_em')
          .eq('empresa_id', vinculo.empresaId)
          .eq('solicitante_user_id', meuId).eq('status', 'recebido')
          .gte('ciencia_em', inicio).lte('ciencia_em', fimDia).limit(1000);
        const jaPago = (pagas ?? [])
            .reduce((s, c) => s + Number(c.valor), 0)
          + (valesRecebidos ?? [])
            .reduce((s, c) => s + Number(c.valor), 0);
        setD((antes) => {
          const recebido = Number(antes?.arrecadacao_valor ?? 0);
          const previsao = Math.max(0, recebido * percentual / 100 - jaPago);
          return { ...(antes ?? {}),
            comissoes_pagas_valor: previsao,
            comissoes_pagas_qtd: percentual,
            comissao_ja_pago: jaPago };
        });
        setErro('');
      })();
      return;
    }
    supabase.rpc('bi_relatorios', {
      _empresa_id: vinculo.empresaId, _inicio: inicio, _fim: fim,
      _unidade_id: vinculo.unidadeId,
    }).then(({ data, error }) => {
      if (error) { setErro('Não foi possível carregar os indicadores.'); return; }
      const obj = (data ?? {}) as { dashboard?: Record<string, number>; serie_mensal?: { rotulo: string; valor: number }[] };
      setD(obj.dashboard ?? {});
      setSerie(obj.serie_mensal ?? []);
      // Conversão com a MESMA data dos dois lados (data da ligação):
      // promessas geradas no período ÷ contatos trabalhados no período.
      (async () => {
        const fimDia = `${fim}T23:59:59`;
        const [{ count: promessas }, { count: contatos }] = await Promise.all([
          supabase!.from('doacoes').select('id', { count: 'exact', head: true })
            .eq('empresa_id', vinculo.empresaId).eq('origem', 'telemarketing')
            .neq('status', 'cancelado')
            .gte('criado_em', inicio).lte('criado_em', fimDia),
          supabase!.from('lotes_telemarketing_itens')
            .select('id', { count: 'exact', head: true })
            .eq('empresa_id', vinculo.empresaId).gt('tentativas', 0)
            .gte('atualizado_em', inicio).lte('atualizado_em', fimDia),
        ]);
        const [{ data: promessasPeriodo }] = await Promise.all([
          supabase!.from('doacoes').select('valor,status')
            .eq('empresa_id', vinculo.empresaId).eq('origem', 'telemarketing')
            .neq('status', 'cancelado')
            .gte('criado_em', inicio).lte('criado_em', fimDia).limit(10000),
        ]);
        const { data: abertasTodas } = await supabase!.from('doacoes')
          .select('valor').eq('empresa_id', vinculo.empresaId)
          .eq('origem', 'telemarketing').eq('status', 'aberto').limit(10000);
        const abertas = abertasTodas ?? [];
        // Recebido em geral = Entradas do período (mesmo número do card);
        // meta geral = recebido + total em aberto.
        const recebidoGeral = Number(obj.dashboard?.arrecadacao_valor ?? 0)
          + Number(obj.dashboard?.recebido_contas_valor ?? 0);
        const metaGeral = recebidoGeral + abertas
          .reduce((s, p) => s + Number(p.valor), 0);
        setD((antes) => ({ ...(antes ?? {}),
          promessas_abertas_qtd: abertas.length,
          promessas_abertas_valor: abertas
            .reduce((s, p) => s + Number(p.valor), 0),
          meta_geral: metaGeral, recebido_geral: recebidoGeral,
          telemarketing_contatos: contatos ?? 0,
          conversao_percentual: contatos
            ? Math.min(100, (promessas ?? 0) / contatos * 100) : 0 }));
      })();
    });
  }, [vinculo, periodo]);
  const v = (k: string) => Number(d?.[k] ?? 0);
  const cartoes = [
    { rotulo: 'Atendimentos', icone: '♡', valor: d ? num(v('atendimentos_qtd')) : '—', delta: d ? `${num(v('agendados_qtd'))} agendados · ${num(v('faltas_qtd'))} faltas` : '' },
    { rotulo: 'Promessas abertas', icone: '♡', valor: d ? num(v('promessas_abertas_qtd')) : '—', delta: d ? `total em aberto: ${brl(v('promessas_abertas_valor'))}` : '' },
    { rotulo: vinculo?.perfil === 'coletor' ? 'Recebido por você' : 'Entradas', icone: '↗', valor: d ? brl(v('arrecadacao_valor') + v('recebido_contas_valor')) : '—', delta: d ? `${num(v('arrecadacao_qtd'))} ${vinculo?.perfil === 'coletor' ? 'doações recebidas' : 'arrecadações'}` : '' },
    { rotulo: 'Saídas', icone: '↘', valor: d ? brl(v('saidas_pagas_valor')) : '—', delta: d ? `${num(v('saidas_pagas_qtd'))} pagamentos` : '' },
    ['coletor', 'operador_telemarketing'].includes(vinculo?.perfil ?? '')
      ? { rotulo: 'Meta de recebimentos (mês)', icone: '◎',
          valor: d ? brl(v('meta_mensal')) : '—',
          delta: d ? (v('meta_mensal') > 0
            ? `${brl(v('arrecadacao_valor'))} recebidos · ${(v('arrecadacao_valor') / v('meta_mensal') * 100).toFixed(1).replace('.', ',')}% da meta`
            : 'sem promessas no período') : '' }
      : { rotulo: 'Medicamentos distribuídos', icone: '♡', valor: d ? num(v('medicamentos_distribuidos_qtd')) : '—', delta: d ? `${num(v('alertas_farmacia_qtd'))} alertas` : '' },
    ['coletor', 'operador_telemarketing'].includes(vinculo?.perfil ?? '')
      ? { rotulo: 'Bens distribuídos', icone: '▣', valor: d ? num(v('bens_distribuidos_qtd')) : '—', delta: d ? `${num(v('alertas_estoque_qtd'))} alertas de estoque` : '' }
      : { rotulo: 'Recebido em geral', icone: '▣',
          valor: d ? `${v('meta_geral') > 0 ? (v('recebido_geral') / v('meta_geral') * 100).toFixed(1).replace('.', ',') : '0,0'}%` : '—',
          delta: d ? `${brl(v('recebido_geral'))} de ${brl(v('meta_geral'))} em promessas` : '' },
    ['coletor', 'operador_telemarketing'].includes(vinculo?.perfil ?? '')
      ? { rotulo: 'Previsão de comissão', icone: '%',
          valor: d ? brl(v('comissoes_pagas_valor')) : '—',
          delta: d ? `${v('comissoes_pagas_qtd')}% sobre ${brl(v('arrecadacao_valor'))} recebidos${v('comissao_ja_pago') ? ` · ${brl(v('comissao_ja_pago'))} já pagos` : ''}` : '' }
      : { rotulo: 'Comissões pagas', icone: '%', valor: d ? brl(v('comissoes_pagas_valor')) : '—', delta: d ? `${num(v('comissoes_pagas_qtd'))} fechamentos` : '' },
    { rotulo: vinculo?.perfil === 'coletor' ? 'Promessas recebidas' : 'Conversão telemarketing', icone: '%', valor: d ? `${Math.min(100, v('conversao_percentual')).toFixed(1).replace('.', ',')}%` : '—', delta: d ? `${num(v('telemarketing_contatos'))} ${vinculo?.perfil === 'coletor' ? 'coletas no período' : 'contatos'}` : '' },
  ];
  const max = Math.max(1, ...serie.map((p) => p.valor));
  const pontos = serie.map((p, i) => `${(i / Math.max(1, serie.length - 1)) * 560 + 20},${170 - (p.valor / max) * 140}`).join(' ');
  return (
    <main className="pagina">
      <div className="visao-topo">
        <div>
          <h2>Visão geral</h2>
          <p className="subtitulo">{['coletor', 'operador_telemarketing'].includes(vinculo?.perfil ?? '')
            ? 'Seus indicadores no período.'
            : 'Indicadores consolidados da associação — entradas, saídas, atendimentos e distribuição.'}</p>
        </div>
        <div className="filtros">
          <span className="periodo">
            {(['dia', 'semana', 'mes', 'ano'] as Periodo[]).map((p) => (
              <button key={p} className={periodo === p ? 'ativo' : ''} onClick={() => setPeriodo(p)}>
                {p === 'mes' ? 'Mês' : p[0].toUpperCase() + p.slice(1)}
              </button>
            ))}
          </span>
          <button className="select-falso">Todos os setores ▾</button>
          <button className="btn-exportar">⇩ Exportar</button>
        </div>
      </div>
      {erro && <p className="erro">{erro}</p>}
      {extrato && d && (
        <div className="modal-fundo" onClick={() => setExtrato(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-cab">
              <h3>Extrato da previsão de comissão</h3>
              <button className="btn-claro" onClick={() => setExtrato(false)}>✕</button>
            </div>
            <table className="grade">
              <tbody>
                <tr><td>Recebido no período</td>
                  <td style={{ textAlign: 'right' }}>{brl(v('arrecadacao_valor'))}</td></tr>
                <tr><td>Percentual cadastrado</td>
                  <td style={{ textAlign: 'right' }}>{v('comissoes_pagas_qtd')}%</td></tr>
                <tr><td>Comissão apurada</td>
                  <td style={{ textAlign: 'right' }}>{brl(v('arrecadacao_valor') * v('comissoes_pagas_qtd') / 100)}</td></tr>
                <tr><td>(−) Vales e comissões já pagos</td>
                  <td style={{ textAlign: 'right' }}>{brl(v('comissao_ja_pago'))}</td></tr>
                <tr><td><b>Previsão a receber</b></td>
                  <td style={{ textAlign: 'right' }}><b>{brl(v('comissoes_pagas_valor'))}</b></td></tr>
              </tbody>
            </table>
            <p className="subtitulo">Detalhe dos vales em Vales; fechamentos em Comissões.</p>
          </div>
        </div>
      )}


      <div className="cartoes">
        {cartoes.map((c) => (
          <div key={c.rotulo} className="cartao"
            onClick={c.rotulo === 'Previsão de comissão'
              ? () => setExtrato(true) : undefined}
            style={c.rotulo === 'Previsão de comissão'
              ? { cursor: 'pointer' } : undefined}
            title={c.rotulo === 'Previsão de comissão'
              ? 'Clique para ver o extrato' : undefined}>
            <div className="cab"><div className="rotulo">{c.rotulo}</div><div className="icone">{c.icone}</div></div>
            <div className="valor">{c.valor}</div>
            <div className="delta">{c.delta || (vinculo ? 'carregando…' : 'aguardando login')}</div>
          </div>
        ))}
      </div>
      <div className="graficos">
        <div className="painel">
          <div className="grafico-titulo">Entradas × saídas</div>
          {serie.length > 1 ? (
            <svg viewBox="0 0 600 200" style={{ width: '100%' }}>
              <polyline points={pontos} fill="none" stroke="oklch(0.72 0.12 190)" strokeWidth="2.5" />
              {serie.map((p, i) => (
                <text key={p.rotulo} x={(i / Math.max(1, serie.length - 1)) * 560 + 20} y="195"
                  textAnchor="middle" fontSize="11" fill="currentColor" opacity="0.6">{p.rotulo}</text>
              ))}
            </svg>
          ) : <div className="vazio">{vinculo ? 'Sem série no período.' : 'Entre para ver os dados da base.'}</div>}
        </div>
        <div className="painel">
          <div className="grafico-titulo">Coleta no período</div>
          {d ? (
            <div className="vazio" style={{ textAlign: 'left', padding: '8px 0' }}>
              Coletadas: <b>{num(v('coleta_coletadas_qtd'))}</b> · Pendentes: <b>{num(v('coleta_pendentes_qtd'))}</b><br />
              Não coletadas: <b>{num(v('coleta_nao_coletadas_qtd'))}</b> · Canceladas: <b>{num(v('coleta_canceladas_qtd'))}</b><br />
              Valor coletado: <b>{brl(v('coleta_valor_coletado'))}</b>
            </div>
          ) : <div className="vazio">Aguardando dados.</div>}
        </div>
      </div>
    </main>
  );
}

function Pagina({ titulo, texto }: { titulo: string; texto: string }) {
  const inicio = titulo === 'Visão geral';
  const cartoes = [
    { valor: '—', rotulo: 'Atendidos cadastrados', icone: '♡' },
    { valor: '—', rotulo: 'Volume de atendimentos', icone: '♡' },
    { valor: '—', rotulo: 'Entradas', icone: '↗' },
    { valor: '—', rotulo: 'Saídas', icone: '↘' },
    { valor: '—', rotulo: 'Medicamentos distribuídos', icone: '♡' },
    { valor: '—', rotulo: 'Bens distribuídos', icone: '▣' },
    { valor: '—', rotulo: 'Comissões pagas', icone: '%' },
    { valor: '—', rotulo: 'Conversão telemarketing', icone: '%' },
  ];
  return (
    <main className="pagina">
      <div className="visao-topo">
        <div>
          <h2>{titulo}</h2>
          <p className="subtitulo">{texto}</p>
        </div>
        {inicio && (
          <div className="filtros">
            <span className="periodo">
              <button>Dia</button><button>Semana</button>
              <button className="ativo">Mês</button><button>Ano</button>
            </span>
            <button className="select-falso">Todos os setores ▾</button>
            <button className="btn-exportar">⇩ Exportar</button>
          </div>
        )}
      </div>
      {inicio && (
        <>
          <div className="cartoes">
            {cartoes.map((c) => (
              <div key={c.rotulo} className="cartao"
>
                <div className="cab">
                  <div className="rotulo">{c.rotulo}</div>
                  <div className="icone">{c.icone}</div>
                </div>
                <div className="valor">{c.valor}</div>
                <div className="delta">aguardando empresa de teste</div>
              </div>
            ))}
          </div>
          <div className="graficos">
            <div className="painel">
              <div className="grafico-titulo">Entradas × saídas</div>
              <div className="vazio">O gráfico liga com os dados da empresa de teste, na Fase 1.</div>
            </div>
            <div className="painel">
              <div className="grafico-titulo">Ranking de setores</div>
              <div className="vazio">Sem dados de homologação ainda.</div>
            </div>
          </div>
        </>
      )}
      {!inicio && (
        <>
          <div className="abas">
            <button className="aba ativa">Lista</button>
            <button className="aba">Cadastro</button>
          </div>
          <div className="acoes">
            <button className="btn btn-novo" disabled>Novo</button>
            <button className="btn btn-alterar" disabled>Alterar</button>
            <button className="btn btn-gravar" disabled>Gravar</button>
            <button className="btn btn-atualizar" disabled>Atualizar</button>
            <button className="btn btn-fechar" disabled>Fechar</button>
          </div>
        </>
      )}
      <div className="painel">
        {inicio
          ? 'Homologação: os indicadores ligam quando a empresa de teste for criada e o login por perfil entrar, na Fase 1. Nenhum dado real é exibido aqui.'
          : 'Tela em construção na fase indicada no menu. O layout segue o padrão do CaringCompass original: tema escuro teal, cartões e abas em pílula.'}
      </div>
    </main>
  );
}

function TrocarSenha() {
  const navigate = useNavigate();
  const [nova, setNova] = useState('');
  const [confirma, setConfirma] = useState('');
  const [erro, setErro] = useState(() => {
    const q = new URLSearchParams(window.location.search);
    if (q.has('sem-vinculo')) return 'Seu login não tem vínculo ativo com nenhuma empresa. Fale com o administrador.';
    if (q.get('erro')) return `Login aceito, mas a sessão não carregou: ${q.get('erro')}`;
    return '';
  });
  useEffect(() => {
    // Link do e-mail (recuperação): tokens vêm no # da URL
    const h = new URLSearchParams(window.location.hash.slice(1));
    const access = h.get('access_token');
    const refresh = h.get('refresh_token');
    if (supabase && access && refresh) {
      supabase.auth.setSession({ access_token: access, refresh_token: refresh })
        .then(({ error }) => {
          if (error) setErro(`Link inválido ou expirado: ${error.message}`);
          else window.history.replaceState(null, '', window.location.pathname);
        });
    }
  }, []);
  async function salvar(e: React.FormEvent) {
    e.preventDefault();
    if (nova.length < 10 || !/[A-Z]/.test(nova) || !/[a-z]/.test(nova)
      || !/[0-9]/.test(nova) || !/[^A-Za-z0-9]/.test(nova)) {
      setErro('A senha precisa de pelo menos 10 caracteres, com maiúscula, '
        + 'minúscula, número e símbolo (ex.: Sigo@2026x).');
      return;
    }
    if (nova !== confirma) { setErro('As senhas não conferem.'); return; }
    if (!supabase) return;
    const { error } = await supabase.auth.updateUser({ password: nova, data: { trocar_senha: false } });
    if (error) {
      setErro(error.message.includes('Auth session missing')
        ? 'Sessão expirada. Entre com a senha temporária ou peça um novo link em "Esqueci minha senha".'
        : `Não foi possível trocar a senha: ${error.message}`);
      return;
    }
    navigate('/');
  }
  return (
    <main className="login-wrap">
      <form className="login-card" onSubmit={salvar}>
        <img src="/sigo-logo.svg" alt="SIGO" className="login-logo" />
        <h1>SIGO</h1>
        <p className="sub">Primeiro acesso: defina sua nova senha.</p>
        <label>Nova senha<input type="password" required value={nova} onChange={(e) => setNova(e.target.value)} autoComplete="new-password" /></label>
        <label>Confirmar senha<input type="password" required value={confirma} onChange={(e) => setConfirma(e.target.value)} autoComplete="new-password" /></label>
        {erro && <p className="erro">{erro}</p>}
        <button className="btn-entrar">Salvar e entrar</button>
        <button type="button" className="btn-claro"
          onClick={async () => { await supabase?.auth.signOut(); navigate('/login'); }}>
          Sair e entrar com outro usuário</button>
        <footer>{COPYRIGHT}<br /><span className="build">build {__BUILD_STAMP__}</span></footer>
      </form>
    </main>
  );
}

export default function App() {
  useEffect(() => {
    function aoTeclar(e: KeyboardEvent) {
      if (e.key !== 'Enter') return;
      const alvo = e.target as HTMLElement;
      if (!['INPUT', 'SELECT'].includes(alvo.tagName)) return;
      if ((alvo as HTMLInputElement).type === 'submit') return;
      const campos = [...document.querySelectorAll<HTMLElement>(
        'input:not([type=hidden]):not([readonly]), select, textarea')]
        .filter((c) => !(c as HTMLInputElement).disabled && c.offsetParent !== null);
      const i = campos.indexOf(alvo);
      if (i >= 0 && i < campos.length - 1) {
        e.preventDefault();
        campos[i + 1].focus();
      }
    }
    document.addEventListener('keydown', aoTeclar);
    // Ordenação por coluna em todos os grids (clique no cabeçalho)
    function aoClicar(e: MouseEvent) {
      const th = (e.target as HTMLElement).closest('table.grade th');
      if (!th) return;
      const tabela = th.closest('table')!;
      const indice = [...th.parentElement!.children].indexOf(th);
      const corpo = tabela.querySelector('tbody');
      if (!corpo) return;
      const linhas = [...corpo.querySelectorAll('tr')]
        .filter((l) => l.children.length > 1);
      const crescente = th.getAttribute('data-ordem') !== 'asc';
      tabela.querySelectorAll('th').forEach((h) => {
        h.removeAttribute('data-ordem');
        h.textContent = (h.textContent ?? '').replace(/ [▲▼]$/, '');
      });
      th.setAttribute('data-ordem', crescente ? 'asc' : 'desc');
      th.textContent = `${th.textContent} ${crescente ? '▲' : '▼'}`;
      const valor = (l: Element) => {
        const texto = (l.children[indice]?.textContent ?? '').trim();
        const numero = Number(texto.replace(/[^0-9,.-]/g, '')
          .replace(/\.(?=\d{3})/g, '').replace(',', '.'));
        return texto.match(/[0-9]/) && !Number.isNaN(numero) ? numero : texto.toLowerCase();
      };
      linhas.sort((x, y) => {
        const vx = valor(x); const vy = valor(y);
        const cmp = typeof vx === 'number' && typeof vy === 'number'
          ? vx - vy : String(vx).localeCompare(String(vy), 'pt-BR');
        return crescente ? cmp : -cmp;
      }).forEach((l) => corpo.appendChild(l));
    }
    document.addEventListener('click', aoClicar);
    return () => {
      document.removeEventListener('keydown', aoTeclar);
      document.removeEventListener('click', aoClicar);
    };
  }, []);
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/trocar-senha" element={<TrocarSenha />} />
      <Route path="/*" element={<Shell />} />
    </Routes>
  );
}
