import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import type { Vinculo } from '../lib/sessao';
import { nomeExibicao } from './Pessoas';

interface Doacao { id: string; doador_pessoa_id: string; valor: number;
  forma: string | null; origem: string | null; vencimento: string | null;
  status: string; pago_em: string | null; doadorNome: string }
const brl = (v: number) => Number(v).toLocaleString('pt-BR',
  { style: 'currency', currency: 'BRL' });

export default function Recebidas({ vinculo }: { vinculo: Vinculo | null }) {
  const [aba, setAba] = useState<'pago' | 'aberto'>('pago');
  const [busca, setBusca] = useState('');
  const [lista, setLista] = useState<Doacao[]>([]);
  const [erro, setErro] = useState(''); const [msg, setMsg] = useState('');

  async function carregar() {
    if (!supabase || !vinculo) return;
    const { data, error } = await supabase.from('doacoes')
      .select('id,doador_pessoa_id,valor,forma,origem,vencimento,status,pago_em')
      .eq('empresa_id', vinculo.empresaId).eq('status', aba)
      .order(aba === 'pago' ? 'pago_em' : 'vencimento', { ascending: false })
      .limit(200);
    if (error) { setErro(error.message); return; }
    const ids = [...new Set((data ?? []).map((d) => d.doador_pessoa_id))];
    let nomes: Record<string, string> = {};
    if (ids.length) {
      const { data: ps } = await supabase.from('pessoas')
        .select('id,nome,nome_social').in('id', ids);
      nomes = Object.fromEntries((ps ?? []).map((p) => [p.id, nomeExibicao(p as never)]));
    }
    setLista((data ?? []).map((d) => ({ ...d,
      doadorNome: nomes[d.doador_pessoa_id] ?? '—' })));
  }
  useEffect(() => { carregar(); }, [aba, vinculo]);

  const visiveis = lista.filter((d) =>
    d.doadorNome.toLowerCase().includes(busca.toLowerCase()));
  const total = visiveis.reduce((s, d) => s + Number(d.valor), 0);

  async function baixar(d: Doacao) {
    if (!supabase) return;
    if (vinculo?.perfil !== 'admin') {
      setErro('Baixa manual é só para o administrador, com a senha dele.'); return;
    }
    const senha = window.prompt(
      `Baixa manual de ${brl(d.valor)} de ${d.doadorNome}.\nDigite a senha do administrador para confirmar:`);
    if (!senha) return;
    const { data: sess } = await supabase.auth.getSession();
    const email = sess.session?.user.email;
    if (!email) { setErro('Sessão expirada. Faça login novamente.'); return; }
    const { error: erroSenha } = await supabase.auth
      .signInWithPassword({ email, password: senha });
    if (erroSenha) { setErro('Senha do administrador incorreta. Baixa não realizada.'); return; }
    const { error } = await supabase.from('doacoes')
      .update({ status: 'pago', pago_em: new Date().toISOString() }).eq('id', d.id);
    if (error) { setErro(`Baixa não gravada: ${error.message}`); return; }
    setMsg('Recebimento confirmado.'); carregar();
  }

  return (
    <main className="pagina">
      <h2>Recebidas</h2>
      <p className="subtitulo">{aba === 'pago'
        ? 'Doações recebidas — nascem da coleta (baixa manual só com senha do administrador)'
        : 'Promessas aguardando a coleta'}
        {' '}· {visiveis.length} registro(s) · total {brl(total)}</p>
      <div className="abas">
        <button className={aba === 'pago' ? 'aba ativa' : 'aba'}
          onClick={() => setAba('pago')}>Recebidas</button>
        <button className={aba === 'aberto' ? 'aba ativa' : 'aba'}
          onClick={() => setAba('aberto')}>A receber (via coleta)</button>
      </div>
      <div className="painel">
        <input className="busca-grande" placeholder="Buscar por doador…"
          value={busca} onChange={(e) => setBusca(e.target.value)} autoFocus />
        {erro && <p className="erro">{erro}</p>}
        {msg && <p className="delta">{msg}</p>}
        <div className="grade-wrap">
          <table className="grade">
            <thead><tr><th>Doador</th><th>Valor</th><th>Forma</th><th>Origem</th>
              <th>{aba === 'pago' ? 'Recebido em' : 'Vencimento'}</th><th>Status</th><th></th></tr></thead>
            <tbody>
              {visiveis.map((d) => (
                <tr key={d.id}>
                  <td><b>{d.doadorNome}</b></td><td>{brl(d.valor)}</td>
                  <td><span className="selo-tipo">{(d.forma ?? '—').replace('_', ' ')}</span></td>
                  <td>{d.origem ?? '—'}</td>
                  <td>{aba === 'pago'
                    ? (d.pago_em ? new Date(d.pago_em).toLocaleDateString('pt-BR') : '—')
                    : (d.vencimento
                      ? new Date(`${d.vencimento}T12:00:00`).toLocaleDateString('pt-BR') : '—')}</td>
                  <td><span className="selo-status">{d.status}</span></td>
                  <td className="acoes">
                    {aba === 'aberto' && vinculo?.perfil === 'admin' && (
                      <button title="Baixa manual (senha do administrador)"
                        onClick={() => baixar(d)}>✓</button>
                    )}
                  </td>
                </tr>
              ))}
              {visiveis.length === 0 &&
                <tr><td colSpan={7} className="vazio">Nenhum registro.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>
    </main>
  );
}
