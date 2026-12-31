import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import type { Vinculo } from '../lib/sessao';

const TABELAS: Record<string, string[]> = {
  pessoas: ['nome', 'tipos', 'email', 'celular', 'ativo'],
  doacoes: ['valor', 'status', 'forma', 'vencimento', 'pago_em', 'origem'],
  coletas: ['valor', 'status', 'forma', 'agendada_para', 'realizada_em'],
  contas_pagar: ['descricao', 'categoria', 'valor', 'vencimento', 'status'],
  contas_receber: ['descricao', 'categoria', 'valor', 'vencimento', 'status'],
  produtos: ['nome', 'categoria', 'estoque_atual', 'estoque_minimo', 'ativo'],
  medicamentos: ['nome', 'principio_ativo', 'apresentacao', 'ativo'],
  notas_fiscais: ['numero', 'serie', 'tipo', 'valor_total', 'emissao', 'status'],
  agendamentos: ['inicio', 'tipo', 'status'],
  borderos: ['data_referencia', 'status', 'valor_previsto', 'valor_conferido'],
};

export default function Relatorios({ vinculo }: { vinculo: Vinculo | null }) {
  const [tabela, setTabela] = useState('doacoes');
  const [colunas, setColunas] = useState<string[]>(TABELAS.doacoes);
  const [linhas, setLinhas] = useState<Record<string, unknown>[]>([]);
  const [nome, setNome] = useState('');
  const [salvos, setSalvos] = useState<{ id: string; nome: string }[]>([]);
  const [erro, setErro] = useState(''); const [msg, setMsg] = useState('');

  async function carregarSalvos() {
    if (!supabase || !vinculo) return;
    const { data } = await supabase.from('relatorios_customizados')
      .select('id,nome').eq('empresa_id', vinculo.empresaId).limit(100);
    setSalvos(data ?? []);
  }
  useEffect(() => { carregarSalvos(); }, [vinculo]);

  async function gerar() {
    if (!supabase || !vinculo) return;
    const { data, error } = await supabase.from(tabela)
      .select(colunas.join(',')).eq('empresa_id', vinculo.empresaId)
      .limit(1000);
    if (error) { setErro(error.message); return; }
    setErro(''); setLinhas((data ?? []) as unknown as Record<string, unknown>[]);
  }

  function exportarCsv() {
    const csv = [colunas.join(';'),
      ...linhas.map((l) => colunas.map((c) =>
        `"${String(l[c] ?? '').replace(/"/g, '""')}"`).join(';'))].join('\n');
    const url = URL.createObjectURL(new Blob([`\ufeff${csv}`],
      { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url; a.download = `relatorio-${tabela}.csv`; a.click();
    URL.revokeObjectURL(url);
  }

  async function salvar() {
    if (!supabase || !vinculo || !nome.trim()) {
      setErro('Informe o nome do relatório para salvar.'); return;
    }
    const { error } = await supabase.from('relatorios_customizados').insert({
      empresa_id: vinculo.empresaId, nome: nome.trim().toUpperCase(),
      definicao: { tabela, colunas },
    });
    if (error) { setErro(`Não salvo: ${error.message}`); return; }
    setMsg('Relatório salvo em Relatórios customizados.');
    setNome(''); carregarSalvos();
  }

  return (
    <main className="pagina">
      <h2>Relatórios / Fábrica</h2>
      <p className="subtitulo">Monte sem SQL: escolha a tabela e as colunas, gere, exporte ou salve.</p>
      <div className="painel">
        <div className="campos" style={{ gridTemplateColumns: '1fr 2fr auto auto' }}>
          <label>Tabela<select value={tabela} onChange={(e) => {
            setTabela(e.target.value); setColunas(TABELAS[e.target.value]);
            setLinhas([]);
          }}>
            {Object.keys(TABELAS).map((t) => <option key={t} value={t}>{t}</option>)}
          </select></label>
          <label>Nome para salvar<input value={nome}
            onChange={(e) => setNome(e.target.value)} /></label>
          <button className="btn-salvar" style={{ alignSelf: 'end' }}
            onClick={gerar}>▣ Gerar</button>
          <button className="btn-exportar" style={{ alignSelf: 'end' }}
            onClick={salvar}>Salvar relatório</button>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', margin: '10px 0' }}>
          {TABELAS[tabela].map((c) => (
            <button key={c}
              className={colunas.includes(c) ? 'chip-tipo ligado' : 'chip-tipo'}
              onClick={() => setColunas(colunas.includes(c)
                ? colunas.filter((x) => x !== c) : [...colunas, c])}>{c}</button>
          ))}
        </div>
        {salvos.length > 0 && (
          <p className="subtitulo">Salvos: {salvos.map((s) => s.nome).join(' · ')}</p>
        )}
        {erro && <p className="erro">{erro}</p>}
        {msg && <p className="delta">{msg}</p>}
        {linhas.length > 0 && (
          <>
            <button className="btn-exportar" onClick={exportarCsv}>
              ⬇ Exportar CSV ({linhas.length} linhas)</button>
            <div className="grade-wrap">
              <table className="grade">
                <thead><tr>{colunas.map((c) => <th key={c}>{c}</th>)}</tr></thead>
                <tbody>
                  {linhas.slice(0, 200).map((l, i) => (
                    <tr key={i}>{colunas.map((c) =>
                      <td key={c}>{String(l[c] ?? '—')}</td>)}</tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
    </main>
  );
}
