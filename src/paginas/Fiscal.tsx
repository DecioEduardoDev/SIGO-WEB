import { useEffect, useRef, useState } from 'react';
import { supabase } from '../lib/supabase';
import type { Vinculo } from '../lib/sessao';

interface Nota { id: string; numero: string | null; serie: string | null;
  chave: string | null; valor_total: number | null; status: string | null;
  emissao: string | null; tipo: string | null; direcao: string | null }
const brl = (v: number | null) => Number(v ?? 0).toLocaleString('pt-BR',
  { style: 'currency', currency: 'BRL' });

function texto(doc: Document, tag: string): string {
  return doc.getElementsByTagName(tag)[0]?.textContent?.trim() ?? '';
}

export default function Fiscal({ vinculo }: { vinculo: Vinculo | null }) {
  const [lista, setLista] = useState<Nota[]>([]);
  const [erro, setErro] = useState(''); const [msg, setMsg] = useState('');
  const arquivoRef = useRef<HTMLInputElement>(null);

  async function carregar() {
    if (!supabase || !vinculo) return;
    const { data, error } = await supabase.from('notas_fiscais')
      .select('id,numero,serie,chave,valor_total,status,emissao,tipo,direcao')
      .eq('empresa_id', vinculo.empresaId)
      .order('emissao', { ascending: false }).limit(300);
    if (error) { setErro(error.message); return; }
    setLista((data ?? []) as Nota[]);
  }
  useEffect(() => { carregar(); }, [vinculo]);

  async function importar(arquivos: FileList) {
    if (!supabase || !vinculo) return;
    setErro(''); setMsg('');
    let ok = 0; const falhas: string[] = [];
    for (const arquivo of [...arquivos]) {
      try {
        const xml = await arquivo.text();
        const doc = new DOMParser().parseFromString(xml, 'text/xml');
        const ehNfse = /nfse|Nfse|CompNfse/i.test(xml.slice(0, 2000))
          && !doc.getElementsByTagName('infNFe').length;
        let numero = ''; let serie = ''; let chave = '';
        let valor = 0; let emissao = ''; let emitente = '';
        const parcelas: { vencimento: string; valor: number }[] = [];
        if (ehNfse) {
          numero = texto(doc, 'Numero') || texto(doc, 'nNFSe');
          chave = texto(doc, 'CodigoVerificacao') || numero;
          valor = Number(texto(doc, 'ValorServicos') || texto(doc, 'vServ') || 0);
          emissao = (texto(doc, 'DataEmissao') || texto(doc, 'dhEmi')).slice(0, 10);
          emitente = texto(doc, 'RazaoSocial') || texto(doc, 'xNome');
        } else {
          numero = texto(doc, 'nNF'); serie = texto(doc, 'serie');
          chave = (doc.getElementsByTagName('infNFe')[0]
            ?.getAttribute('Id') ?? '').replace(/^NFe/, '')
            || texto(doc, 'chNFe');
          valor = Number(texto(doc, 'vNF') || 0);
          emissao = texto(doc, 'dhEmi').slice(0, 10);
          emitente = texto(doc, 'xNome');
          for (const dup of [...doc.getElementsByTagName('dup')]) {
            parcelas.push({
              vencimento: dup.getElementsByTagName('dVenc')[0]?.textContent ?? '',
              valor: Number(dup.getElementsByTagName('vDup')[0]?.textContent ?? 0),
            });
          }
        }
        if (!numero || !valor) throw new Error('XML não reconhecido como NF-e/NFS-e');
        if (chave) {
          const { data: existe } = await supabase.from('notas_fiscais')
            .select('id').eq('empresa_id', vinculo.empresaId)
            .eq('chave', chave).maybeSingle();
          if (existe) { falhas.push(`${arquivo.name}: já importada`); continue; }
        }
        const { data: nota, error } = await supabase.from('notas_fiscais')
          .insert({
            empresa_id: vinculo.empresaId, direcao: 'entrada',
            tipo: ehNfse ? 'nfse' : 'nfe', numero, serie: serie || null,
            chave: chave || null, emissao: emissao || null,
            valor_total: valor, status: 'lancada', xml,
          }).select('id').single();
        if (error || !nota) throw new Error(error?.message ?? 'falha ao gravar');
        // Parcelas do XML viram contas a pagar (ou o total, sem parcelas)
        const contas = (parcelas.length ? parcelas
          : [{ vencimento: emissao, valor }]).map((p, i, arr) => ({
          empresa_id: vinculo.empresaId, nota_fiscal_id: nota.id,
          descricao: `${ehNfse ? 'NFS-E' : 'NF-E'} ${numero} — ${emitente}`.toUpperCase(),
          categoria: 'NOTA FISCAL', valor: p.valor,
          vencimento: p.vencimento || null, status: 'aberto',
          parcela: i + 1, total_parcelas: arr.length,
        }));
        await supabase.from('contas_pagar').insert(contas);
        ok += 1;
      } catch (e) {
        falhas.push(`${arquivo.name}: ${(e as Error).message}`);
      }
    }
    if (ok) setMsg(`${ok} nota(s) importada(s), contas a pagar geradas.`);
    if (falhas.length) setErro(falhas.join(' · '));
    carregar();
  }

  return (
    <main className="pagina">
      <div className="visao-topo">
        <div><h2>Fiscal / NF-e</h2>
          <p className="subtitulo">Importe XML de NF-e/NFC-e/NFS-e de entrada; as parcelas geram contas a pagar.</p></div>
        <div className="filtros">
          <input ref={arquivoRef} type="file" accept=".xml" multiple hidden
            onChange={(e) => { if (e.target.files?.length) importar(e.target.files); }} />
          <button className="btn-salvar" onClick={() => arquivoRef.current?.click()}>
            ⬆ Importar XML NF-e / NFS-e</button>
        </div>
      </div>
      <div className="painel">
        {erro && <p className="erro">{erro}</p>}
        {msg && <p className="delta">{msg}</p>}
        <div className="grade-wrap">
          <table className="grade">
            <thead><tr><th>Número</th><th>Série</th><th>Tipo</th><th>Direção</th>
              <th>Valor</th><th>Emissão</th><th>Status</th><th>Chave</th></tr></thead>
            <tbody>
              {lista.map((n) => (
                <tr key={n.id}>
                  <td><b>{n.numero ?? '—'}</b></td><td>{n.serie ?? '—'}</td>
                  <td><span className="selo-tipo">{(n.tipo ?? '—').toUpperCase()}</span></td>
                  <td>{n.direcao ?? '—'}</td><td>{brl(n.valor_total)}</td>
                  <td>{n.emissao
                    ? new Date(`${n.emissao.slice(0, 10)}T12:00:00`).toLocaleDateString('pt-BR') : '—'}</td>
                  <td><span className="selo-status">{n.status ?? '—'}</span></td>
                  <td style={{ fontSize: 11 }}>{n.chave ?? '—'}</td>
                </tr>
              ))}
              {lista.length === 0 &&
                <tr><td colSpan={8} className="vazio">Nenhuma nota fiscal registrada.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>
    </main>
  );
}
