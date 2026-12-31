import { useEffect, useState } from 'react';
import { NavLink, Route, Routes, useNavigate } from 'react-router-dom';
import { MODULOS } from './lib/modulos';
import { supabase, supabaseConfigured } from './lib/supabase';

const COPYRIGHT = '© UberSys · ubersys.com.br';

function Login() {
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState('');
  const [erro, setErro] = useState('');
  const [carregando, setCarregando] = useState(false);

  async function entrar(e: React.FormEvent) {
    e.preventDefault();
    setErro('');
    if (!supabase) { setErro('Ambiente de homologação ainda não configurado (URL/chave pública).'); return; }
    setCarregando(true);
    const { error } = await supabase.auth.signInWithPassword({ email, password: senha });
    setCarregando(false);
    if (error) { setErro('E-mail ou senha inválidos. Confira e tente de novo.'); return; }
    navigate('/');
  }

  return (
    <main className="login-wrap">
      <form className="login-card" onSubmit={entrar}>
        <img src="/sigo-logo.svg" alt="SIGO" className="login-logo" />
        <h1>SIGO</h1>
        <p className="sub">Sistema Integrado de Gestão de ONGs</p>
        {!supabaseConfigured && <p className="aviso">Homologação: aguardando configuração do Supabase.</p>}
        <label>E-mail<input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="username" /></label>
        <label>Senha<input type="password" required value={senha} onChange={(e) => setSenha(e.target.value)} autoComplete="current-password" /></label>
        {erro && <p className="erro">{erro}</p>}
        <button disabled={carregando}>{carregando ? 'Entrando…' : 'Entrar'}</button>
        <footer>{COPYRIGHT}<br /><span className="build">build {__BUILD_STAMP__}</span></footer>
      </form>
    </main>
  );
}

function Shell() {
  const [recolhido, setRecolhido] = useState(false);
  const [busca, setBusca] = useState('');
  const navigate = useNavigate();
  const grupos = [...new Set(MODULOS.map((m) => m.grupo))];
  const visiveis = MODULOS.filter((m) => m.nome.toLowerCase().includes(busca.toLowerCase()));

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'b') { e.preventDefault(); setRecolhido((v) => !v); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  async function sair() { await supabase?.auth.signOut(); navigate('/login'); }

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
          <span>Homologação — sem tocar produção</span>
          <span className="build">build {__BUILD_STAMP__}</span>
        </header>
        <Routes>
          <Route path="/" element={<Pagina titulo="Início" texto="Fundação da versão WEB: login, menu por perfil, empresa/unidade e sessão entram nesta fase. Módulos seguem a matriz de paridade." />} />
          {MODULOS.filter((m) => m.rota !== '/').map((m) => (
            <Route key={m.rota} path={m.rota} element={<Pagina titulo={m.nome} texto={`Módulo previsto na Fase ${m.fase}. Paridade com o desktop será validada antes da virada.`} />} />
          ))}
        </Routes>
        <footer className="rodape">{COPYRIGHT}</footer>
      </section>
    </div>
  );
}

function Pagina({ titulo, texto }: { titulo: string; texto: string }) {
  return <main className="pagina"><h2>{titulo}</h2><p>{texto}</p></main>;
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/*" element={<Shell />} />
    </Routes>
  );
}
