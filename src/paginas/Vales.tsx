import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import type { Vinculo } from '../lib/sessao';
import { nomeExibicao } from './Pessoas';
import { mascaraMoedaDigitando, moedaParaNumero } from '../lib/formato';

interface Vale {
  id: string; solicitante_user_id: string; valor: number; motivo: string | null;
  status: string; solicitado_em: string; decidido_por: string | null;
  decidido_em: string | null; justificativa: string | null;
  ciencia_em: string | null; solicitanteNome?: string; aprovadorNome?: string;
}
const brl = (v: number) => Number(v).toLocaleString('pt-BR',
  { style: 'currency', currency: 'BRL' });
const dt = (iso: string | null) => iso
  ? new Date(iso).toLocaleString('pt-BR') : '—';
const ROTULO: Record<string, string> = {
  solicitado: 'Solicitado', aprovado: 'Aprovado',
  recusado: 'Recusado', recebido: 'Recebido (ciência)',
};

export function Vales({ vinculo }: { vinculo: Vinculo | null }) {
  const [vales, setVales] = useState<Vale[]>([]);
  const [valor, setValor] = useState('');
  const [motivo, setMotivo] = useState('');
  const [erro, setErro] = useState('');
  const podeDecidir = ['admin', 'supervisor_coleta']
    .includes(vinculo?.perfil ?? '');

  async function carregar() {
    if (!supabase || !vinculo) return;
    const { data, error } = await supabase.from('vales')
      .select('*').eq('empresa_id', vinculo.empresaId)
      .order('solicitado_em', { ascending: false }).limit(300);
    if (error) {
      setErro(`Vales: ${error.message} (migration 0062 aplicada?)`);
      return;
    }
    const lista = (data ?? []) as Vale[];
    const userIds = [...new Set(lista.flatMap((v) =>
      [v.solicitante_user_id, v.decidido_por]).filter(Boolean))] as string[];
    let nomes: Record<string, string> = {};
    if (userIds.length) {
      const { data: vincs } = await supabase.from('usuarios_empresas')
        .select('user_id,pessoa_id').in('user_id', userIds);
      const pessoaIds = [...new Set((vincs ?? [])
        .map((v) => v.pessoa_id).filter(Boolean))] as string[];
      const { data: ps } = pessoaIds.length
        ? await supabase.from('pessoas').select('id,nome,nome_social')
            .in('id', pessoaIds)
        : { data: [] };
      const porPessoa = Object.fromEntries((ps ?? [])
        .map((p) => [p.id, nomeExibicao(p as never)]));
      nomes = Object.fromEntries((vincs ?? []).map((v) =>
        [v.user_id, v.pessoa_id ? (porPessoa[v.pessoa_id] ?? '—') : '—']));
    }
    setVales(lista.map((v) => ({ ...v,
      solicitanteNome: nomes[v.solicitante_user_id] ?? '—',
      aprovadorNome: v.decidido_por ? (nomes[v.decidido_por] ?? '—') : '—' })));
    setErro('');
  }
  useEffect(() => { carregar(); }, [vinculo]);

  async function solicitar() {
    if (!supabase || !vinculo) return;
    const v = moedaParaNumero(valor);
    if (!v || v <= 0) { setErro('Informe o valor do vale.'); return; }
    const { data: sess } = await supabase.auth.getSession();
    const { error } = await supabase.from('vales').insert({
      empresa_id: vinculo.empresaId,
      solicitante_user_id: sess.session?.user.id,
      valor: v, motivo: motivo.trim().toUpperCase() || null,
    });
    if (error) { setErro(error.message); return; }
    setValor(''); setMotivo('');
    carregar();
  }

  async function decidir(vale: Vale, aprovar: boolean) {
    if (!supabase || !vinculo) return;
    const justificativa = window.prompt(
      aprovar ? 'Justificativa da aprovação (opcional):'
        : 'Justificativa da recusa (obrigatória):') ?? '';
    if (!aprovar && !justificativa.trim()) {
      setErro('Recusa exige justificativa.'); return;
    }
    const { data: sess } = await supabase.auth.getSession();
    const { error } = await supabase.from('vales').update({
      status: aprovar ? 'aprovado' : 'recusado',
      decidido_por: sess.session?.user.id,
      decidido_em: new Date().toISOString(),
      justificativa: justificativa.trim().toUpperCase() || null,
    }).eq('id', vale.id).eq('status', 'solicitado');
    if (error) { setErro(error.message); return; }
    carregar();
  }

  async function ciencia(vale: Vale) {
    if (!supabase || !vinculo) return;
    if (!window.confirm(`Confirmar o recebimento do vale de ${brl(vale.valor)}?`))
      return;
    const agora = new Date().toISOString();
    const { error } = await supabase.from('vales').update({
      status: 'recebido', ciencia_em: agora,
    }).eq('id', vale.id).eq('status', 'aprovado');
    if (error) { setErro(error.message); return; }
    // Entra no contas pagas com histórico completo
    await supabase.from('contas_pagar').insert({
      empresa_id: vinculo.empresaId,
      descricao: `VALE ${vale.solicitanteNome ?? ''} — solicitado em `
        + `${dt(vale.solicitado_em)}, aprovado por ${vale.aprovadorNome ?? '—'} `
        + `em ${dt(vale.decidido_em)}, ciência do coletor em ${dt(agora)}`,
      categoria: 'VALE', valor: vale.valor,
      vencimento: agora.slice(0, 10), forma: 'dinheiro',
      status: 'pago', valor_pago: vale.valor, pago_em: agora,
    });
    carregar();
  }

  return (
    <main className="pagina">
      <h2>Vales</h2>
      <p className="subtitulo">{podeDecidir
        ? 'Solicitações dos coletores para aprovar ou recusar.'
        : 'Solicite um vale e acompanhe a decisão.'}</p>
      {erro && <p className="erro">{erro}</p>}
      <div className="painel" style={{ marginBottom: 14 }}>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap',
          alignItems: 'end' }}>
          <label style={{ display: 'grid', gap: 4, fontWeight: 600 }}>
            Valor do vale (R$)
            <input inputMode="decimal" value={valor} placeholder="0,00"
              onChange={(e) => setValor(mascaraMoedaDigitando(e.target.value))} />
          </label>
          <label style={{ display: 'grid', gap: 4, fontWeight: 600, flex: 1 }}>
            Motivo
            <input value={motivo} onChange={(e) => setMotivo(e.target.value)} />
          </label>
          <button className="btn-primario" onClick={solicitar}>
            Solicitar vale</button>
        </div>
      </div>
      <div className="painel">
        <table className="grade">
          <thead><tr><th>Solicitante</th><th>Valor</th><th>Motivo</th>
            <th>Solicitado em</th><th>Status</th><th>Decisão</th>
            <th>Ciência</th><th>Ações</th></tr></thead>
          <tbody>
            {vales.map((v) => (
              <tr key={v.id}>
                <td><b>{v.solicitanteNome}</b></td>
                <td>{brl(v.valor)}</td>
                <td>{v.motivo ?? '—'}</td>
                <td>{dt(v.solicitado_em)}</td>
                <td><span className="selo">{ROTULO[v.status] ?? v.status}</span></td>
                <td>{v.decidido_em
                  ? `${v.aprovadorNome} · ${dt(v.decidido_em)}`
                    + (v.justificativa ? ` · ${v.justificativa}` : '')
                  : '—'}</td>
                <td>{dt(v.ciencia_em)}</td>
                <td style={{ whiteSpace: 'nowrap' }}>
                  {podeDecidir && v.status === 'solicitado' && (<>
                    <button className="btn-claro" title="Aprovar"
                      onClick={() => decidir(v, true)}>✓ Aprovar</button>{' '}
                    <button className="btn-claro" title="Recusar"
                      onClick={() => decidir(v, false)}>✕ Recusar</button>
                  </>)}
                  {!podeDecidir && v.status === 'aprovado' && (
                    <button className="btn-primario"
                      onClick={() => ciencia(v)}>Dar ciência do recebimento</button>
                  )}
                </td>
              </tr>
            ))}
            {!vales.length && <tr><td colSpan={8}>Nenhum vale.</td></tr>}
          </tbody>
        </table>
      </div>
    </main>
  );
}
