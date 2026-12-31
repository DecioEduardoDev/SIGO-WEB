import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import type { Vinculo } from '../lib/sessao';

interface Nota { id: string; numero: string | null; serie: string | null;
  chave_acesso: string | null; valor_total: number | null;
  status: string | null; emitida_em: string | null; tipo: string | null }
const brl = (v: number | null) => Number(v ?? 0).toLocaleString('pt-BR',
  { style: 'currency', currency: 'BRL' });

export default function Fiscal({ vinculo }: { vinculo: Vinculo | null }) {
  const [lista, setLista] = useState<Nota[]>([]);
  const [erro, setErro] = useState('');

  useEffect(() => {
    if (!supabase || !vinculo) return;
    supabase.from('notas_fiscais')
      .select('id,numero,serie,chave_acesso,valor_total,status,emitida_em,tipo')
      .eq('empresa_id', vinculo.empresaId)
      .order('emitida_em', { ascending: false }).limit(300)
      .then(({ data, error }) => {
        if (error) { setErro(error.message); return; }
        setLista((data ?? []) as Nota[]);
      });
  }, [vinculo]);

  return (
    <main className="pagina">
      <h2>Fiscal / NF-e</h2>
      <p className="subtitulo">Notas fiscais da empresa (emissão segue o fluxo fiscal configurado).</p>
      <div className="painel">
        {erro && <p className="erro">{erro}</p>}
        <div className="grade-wrap">
          <table className="grade">
            <thead><tr><th>Número</th><th>Série</th><th>Tipo</th><th>Valor</th>
              <th>Emitida em</th><th>Status</th><th>Chave de acesso</th></tr></thead>
            <tbody>
              {lista.map((n) => (
                <tr key={n.id}>
                  <td><b>{n.numero ?? '—'}</b></td><td>{n.serie ?? '—'}</td>
                  <td><span className="selo-tipo">{n.tipo ?? '—'}</span></td>
                  <td>{brl(n.valor_total)}</td>
                  <td>{n.emitida_em
                    ? new Date(n.emitida_em).toLocaleDateString('pt-BR') : '—'}</td>
                  <td><span className="selo-status">{n.status ?? '—'}</span></td>
                  <td style={{ fontSize: 11 }}>{n.chave_acesso ?? '—'}</td>
                </tr>
              ))}
              {lista.length === 0 &&
                <tr><td colSpan={7} className="vazio">Nenhuma nota fiscal registrada.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>
    </main>
  );
}
