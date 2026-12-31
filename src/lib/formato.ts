// Máscaras padrão SIGO: celular (99)99999-9999, fixo (99)9999-9999.
export function mascaraTelefone(v: string | null | undefined): string {
  const d = (v ?? '').replace(/\D/g, '');
  if (d.length === 11) return `(${d.slice(0, 2)})${d.slice(2, 7)}-${d.slice(7)}`;
  if (d.length === 10) return `(${d.slice(0, 2)})${d.slice(2, 6)}-${d.slice(6)}`;
  return v ?? '—';
}
// Máscara enquanto digita (campos de edição).
export function mascaraTelefoneDigitando(v: string): string {
  const d = v.replace(/\D/g, '').slice(0, 11);
  if (d.length <= 2) return d ? `(${d}` : '';
  if (d.length <= 6) return `(${d.slice(0, 2)})${d.slice(2)}`;
  if (d.length <= 10) return `(${d.slice(0, 2)})${d.slice(2, 6)}-${d.slice(6)}`;
  return `(${d.slice(0, 2)})${d.slice(2, 7)}-${d.slice(7)}`;
}
// Máscara de moeda enquanto digita: 123456 -> 1.234,56
export function mascaraMoedaDigitando(v: string): string {
  const d = v.replace(/\D/g, '');
  if (!d) return '';
  const n = Number(d) / 100;
  return n.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}
export function moedaParaNumero(v: string): number {
  return Number(v.replace(/\./g, '').replace(',', '.')) || 0;
}
