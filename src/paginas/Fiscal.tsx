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
  const [detalhe, setDetalhe] = useState<{ nota: Nota; emitente: string;
    itens: { descricao: string; quantidade: number; valor: number }[] } | null>(null);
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

  async function abrirDetalhe(n: Nota) {
    if (!supabase) return;
    const { data } = await supabase.from('notas_fiscais')
      .select('xml').eq('id', n.id).maybeSingle();
    let emitente = ''; const itens: { descricao: string;
      quantidade: number; valor: number }[] = [];
    if (data?.xml) {
      const doc = new DOMParser().parseFromString(data.xml, 'text/xml');
      emitente = texto(doc, 'xNome') || texto(doc, 'RazaoSocial');
      for (const det of [...doc.getElementsByTagName('det')]) {
        itens.push({
          descricao: det.getElementsByTagName('xProd')[0]?.textContent ?? '',
          quantidade: Number(det.getElementsByTagName('qCom')[0]?.textContent ?? 0),
          valor: Number(det.getElementsByTagName('vProd')[0]?.textContent ?? 0),
        });
      }
    }
    setDetalhe({ nota: n, emitente, itens });
  }

  async function cadastrarProdutos() {
    if (!supabase || !vinculo || !detalhe) return;
    let criados = 0;
    for (const item of detalhe.itens) {
      const nome = item.descricao.trim().toUpperCase();
      if (!nome) continue;
      const { data: existe } = await supabase.from('produtos')
        .select('id').eq('empresa_id', vinculo.empresaId)
        .eq('nome', nome).maybeSingle();
      let produtoId = existe?.id;
      if (!produtoId) {
        const { data: novo, error } = await supabase.from('produtos')
          .insert({ empresa_id: vinculo.empresaId, nome, ativo: true,
            estoque_atual: 0, estoque_minimo: 0 })
          .select('id').single();
        if (error || !novo) continue;
        produtoId = novo.id; criados += 1;
      }
      if (item.quantidade > 0) {
        await supabase.from('produtos_movimentos').insert({
          empresa_id: vinculo.empresaId, produto_id: produtoId,
          unidade_id: vinculo.unidadeId, tipo: 'entrada',
          quantidade: item.quantidade,
          documento: `NF ${detalhe.nota.numero ?? ''}`,
        });
      }
    }
    setMsg(`${criados} produto(s) cadastrado(s) e entrada no estoque registrada.`);
    setDetalhe(null);
  }

  async function excluirNota(n: Nota) {
    if (!supabase || !vinculo) return;
    if (vinculo.perfil !== 'admin') {
      setErro('Exclusão de nota é só para o administrador.'); return;
    }
    if (!window.confirm(
      `Excluir a nota ${n.numero ?? ''} de ${brl(n.valor_total)}? ` +
      'As contas a pagar abertas dela também serão excluídas.')) return;
    const { data: sess } = await supabase.auth.getSession();
    await supabase.from('logs_auditoria').insert({
      empresa_id: vinculo.empresaId, tabela: 'notas_fiscais',
      registro_id: n.id, acao: 'exclusao_nota_fiscal',
      detalhes: { numero: n.numero, serie: n.serie, chave: n.chave,
        valor_total: n.valor_total, tipo: n.tipo,
        excluido_por: sess.session?.user.id ?? null,
        excluido_em: new Date().toISOString() },
    });
    await supabase.from('contas_pagar').delete()
      .eq('nota_fiscal_id', n.id).eq('status', 'aberto');
    const { error } = await supabase.from('notas_fiscais')
      .delete().eq('id', n.id);
    if (error) { setErro(`Nota não excluída: ${error.message}`); return; }
    setMsg('Nota excluída e registrada em log de auditoria.');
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
              <th>Valor</th><th>Emissão</th><th>Status</th><th>Chave</th><th></th></tr></thead>
            <tbody>
              {lista.map((n) => (
                <tr key={n.id} onClick={() => abrirDetalhe(n)} style={{ cursor: 'pointer' }}>
                  <td><b>{n.numero ?? '—'}</b></td><td>{n.serie ?? '—'}</td>
                  <td><span className="selo-tipo">{(n.tipo ?? '—').toUpperCase()}</span></td>
                  <td>{n.direcao ?? '—'}</td><td>{brl(n.valor_total)}</td>
                  <td>{n.emissao
                    ? new Date(`${n.emissao.slice(0, 10)}T12:00:00`).toLocaleDateString('pt-BR') : '—'}</td>
                  <td><span className="selo-status">{n.status ?? '—'}</span></td>
                  <td style={{ fontSize: 11 }}>{n.chave ?? '—'}</td>
                  <td className="acoes">
                    {vinculo?.perfil === 'admin' && (
                      <button title="Excluir nota (admin, com log)"
                        onClick={(e) => { e.stopPropagation(); excluirNota(n); }}>🗑</button>
                    )}
                  </td>
                </tr>
              ))}
              {lista.length === 0 &&
                <tr><td colSpan={9} className="vazio">Nenhuma nota fiscal registrada.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>
      {detalhe && (
        <div className="modal-fundo" onClick={() => setDetalhe(null)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-topo">
              <h3>{(detalhe.nota.tipo ?? '').toUpperCase()} {detalhe.nota.numero}
                {detalhe.nota.serie ? `/${detalhe.nota.serie}` : ''}</h3>
              <button onClick={() => setDetalhe(null)}>✕</button>
            </div>
            <div className="campos">
              <label>Emitente<input readOnly value={detalhe.emitente} /></label>
              <label>Valor total<input readOnly value={brl(detalhe.nota.valor_total)} /></label>
              <label>Status<input readOnly value={detalhe.nota.status ?? ''} /></label>
              <label>Chave<input readOnly value={detalhe.nota.chave ?? ''} /></label>
            </div>
            {detalhe.itens.length > 0 && (
              <>
                <div className="grafico-titulo" style={{ marginTop: 14 }}>Produtos da nota</div>
                <table className="grade">
                  <thead><tr><th>Produto</th><th>Qtd</th><th>Valor</th></tr></thead>
                  <tbody>
                    {detalhe.itens.map((i, idx) => (
                      <tr key={idx}><td>{i.descricao}</td>
                        <td>{i.quantidade}</td><td>{brl(i.valor)}</td></tr>
                    ))}
                  </tbody>
                </table>
                <p className="subtitulo">Deseja cadastrar estes produtos e dar entrada no estoque?</p>
              </>
            )}
            <div style={{ display: 'flex', gap: 10, marginTop: 12 }}>
              {detalhe.itens.length > 0 && (
                <button className="btn-salvar" onClick={cadastrarProdutos}>
                  Sim, cadastrar produtos</button>
              )}
              <button className="btn-exportar" onClick={() => setDetalhe(null)}>Fechar</button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
