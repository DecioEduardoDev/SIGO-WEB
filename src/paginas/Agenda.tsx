import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import type { Vinculo } from '../lib/sessao';
import { nomeExibicao } from './Pessoas';

interface Agendamento { id: string; inicio: string; tipo: string | null;
  status: string; atendidoNome: string; profissionalNome: string }
interface PessoaOpcao { id: string; nome: string }

export default function Agenda({ vinculo }: { vinculo: Vinculo | null }) {
  const [data, setData] = useState(new Date().toISOString().slice(0, 10));
  const [lista, setLista] = useState<Agendamento[]>([]);
  const [atendidos, setAtendidos] = useState<PessoaOpcao[]>([]);
  const [profissionais, setProfissionais] = useState<PessoaOpcao[]>([]);
  const [form, setForm] = useState({ atendido: '', profissional: '',
    hora: '09:00', tipo: '' });
  const [erro, setErro] = useState(''); const [msg, setMsg] = useState('');

  async function nomes(ids: string[]) {
    if (!supabase || !ids.length) return {} as Record<string, string>;
    const { data: ps } = await supabase.from('pessoas')
      .select('id,nome,nome_social').in('id', ids);
    return Object.fromEntries((ps ?? []).map((p) => [p.id, nomeExibicao(p as never)]));
  }

  async function carregar() {
    if (!supabase || !vinculo) return;
    const [{ data: ags, error }, { data: ats }, { data: pros }] = await Promise.all([
      supabase.from('agendamentos')
        .select('id,inicio,tipo,status,atendido_pessoa_id,profissional_pessoa_id')
        .eq('empresa_id', vinculo.empresaId)
        .gte('inicio', `${data}T00:00:00`).lte('inicio', `${data}T23:59:59`)
        .order('inicio').limit(300),
      supabase.from('atendidos').select('pessoa_id')
        .eq('empresa_id', vinculo.empresaId).limit(500),
      supabase.from('profissionais').select('pessoa_id,especialidade')
        .eq('empresa_id', vinculo.empresaId).limit(500),
    ]);
    if (error) { setErro(error.message); return; }
    const ids = [...new Set([
      ...(ags ?? []).flatMap((a) => [a.atendido_pessoa_id, a.profissional_pessoa_id]),
      ...(ats ?? []).map((a) => a.pessoa_id),
      ...(pros ?? []).map((p) => p.pessoa_id),
    ].filter(Boolean))] as string[];
    const mapa = await nomes(ids);
    setLista((ags ?? []).map((a) => ({ ...a,
      atendidoNome: mapa[a.atendido_pessoa_id] ?? '—',
      profissionalNome: a.profissional_pessoa_id
        ? (mapa[a.profissional_pessoa_id] ?? '—') : '—' })));
    setAtendidos((ats ?? []).map((a) => ({ id: a.pessoa_id,
      nome: mapa[a.pessoa_id] ?? '—' })));
    setProfissionais((pros ?? []).map((p) => ({ id: p.pessoa_id,
      nome: `${mapa[p.pessoa_id] ?? '—'}${p.especialidade ? ` (${p.especialidade})` : ''}` })));
  }
  useEffect(() => { carregar(); }, [data, vinculo]);

  async function agendar() {
    if (!supabase || !vinculo) return;
    if (!form.atendido) { setErro('Selecione o atendido (cadastre em Pessoas se não existir).'); return; }
    const { error } = await supabase.from('agendamentos').insert({
      empresa_id: vinculo.empresaId, atendido_pessoa_id: form.atendido,
      profissional_pessoa_id: form.profissional || null,
      inicio: `${data}T${form.hora}:00`, tipo: form.tipo.toUpperCase() || null,
      status: 'agendado',
    });
    if (error) { setErro(`Não agendado: ${error.message}`); return; }
    setMsg('Atendimento agendado.'); carregar();
  }

  async function mudarStatus(a: Agendamento, status: string) {
    if (!supabase) return;
    const { error } = await supabase.from('agendamentos')
      .update({ status }).eq('id', a.id);
    if (error) { setErro(error.message); return; }
    carregar();
  }

  return (
    <main className="pagina">
      <h2>Agenda e Prontuário</h2>
      <p className="subtitulo">Atendimentos do dia. Conteúdo de prontuário é sigiloso (admin/profissional dono).</p>
      <div className="painel">
        <div className="campos" style={{ gridTemplateColumns: '1fr 2fr 2fr 1fr 1fr auto' }}>
          <label>Data<input type="date" value={data}
            onChange={(e) => setData(e.target.value)} /></label>
          <label>Atendido<select value={form.atendido}
            onChange={(e) => setForm({ ...form, atendido: e.target.value })}>
            <option value="">Selecionar atendido…</option>
            {atendidos.map((a) => <option key={a.id} value={a.id}>{a.nome}</option>)}
          </select></label>
          <label>Profissional<select value={form.profissional}
            onChange={(e) => setForm({ ...form, profissional: e.target.value })}>
            <option value="">Selecionar profissional…</option>
            {profissionais.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}
          </select></label>
          <label>Hora<input type="time" value={form.hora}
            onChange={(e) => setForm({ ...form, hora: e.target.value })} /></label>
          <label>Tipo/especialidade<input value={form.tipo}
            onChange={(e) => setForm({ ...form, tipo: e.target.value })} /></label>
          <button className="btn-salvar" style={{ alignSelf: 'end' }}
            onClick={agendar}>+ Agendar</button>
        </div>
        {erro && <p className="erro">{erro}</p>}
        {msg && <p className="delta">{msg}</p>}
        <div className="grade-wrap">
          <table className="grade">
            <thead><tr><th>Hora</th><th>Atendido</th><th>Profissional</th>
              <th>Tipo</th><th>Status</th><th></th></tr></thead>
            <tbody>
              {lista.map((a) => (
                <tr key={a.id}>
                  <td>{new Date(a.inicio).toLocaleTimeString('pt-BR',
                    { hour: '2-digit', minute: '2-digit' })}</td>
                  <td><b>{a.atendidoNome}</b></td><td>{a.profissionalNome}</td>
                  <td>{a.tipo ?? '—'}</td>
                  <td><span className="selo-status">{a.status}</span></td>
                  <td className="acoes">
                    <select value={a.status} title="Mudar status"
                      onChange={(e) => mudarStatus(a, e.target.value)}>
                      {['agendado', 'confirmado', 'atendido', 'faltou', 'cancelado']
                        .map((s) => <option key={s} value={s}>{s}</option>)}
                    </select>
                  </td>
                </tr>
              ))}
              {lista.length === 0 &&
                <tr><td colSpan={6} className="vazio">Nenhum atendimento neste dia.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>
    </main>
  );
}
