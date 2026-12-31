import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ROTULO_PERFIL } from '../lib/sessao';
import { supabase } from '../lib/supabase';
import type { Vinculo } from '../lib/sessao';
import { mascaraTelefone, mascaraTelefoneDigitando, mascaraMoedaDigitando } from '../lib/formato';

interface Pessoa {
  id: string; nome: string; nome_social: string | null; tipos: string[];
  documento_mascara: string | null; email: string | null;
  telefone: string | null; celular: string | null; ativo: boolean; setor_id: string | null;
}

const TIPOS: [string, string][] = [
  ['', 'Todas'], ['doador', 'Doadores'], ['atendido', 'Atendidos'],
  ['funcionario', 'Funcionários'], ['voluntario', 'Voluntários'],
  ['prestador_fornecedor', 'Prestadores/Fornecedores'], ['profissional', 'Profissionais'],
];
const FINALIDADES_LGPD = [
  'Contato para campanhas de doação',
  'Envio de comprovantes fiscais',
  'Divulgação de eventos',
  'Compartilhamento de resultados anuais',
];
const ROTULO: Record<string, string> = Object.fromEntries(TIPOS.slice(1).map(([k, v]) => [k, v.replace(/s$/, '')]));

const ROTULOS_CORROMPIDOS = ['cpf *', 'cnpj *', 'nome social', 'nome *', 'cpf', 'cnpj'];
export function nomeExibicao(p: Pessoa): string {
  const social = (p.nome_social ?? '').trim();
  if (social && !ROTULOS_CORROMPIDOS.includes(social.toLowerCase())) return social;
  const nome = (p.nome ?? '').trim();
  if (nome && !ROTULOS_CORROMPIDOS.includes(nome.toLowerCase())) return nome;
  return 'Nome a corrigir';
}

export default function Pessoas({ vinculo }: { vinculo: Vinculo | null }) {
  const [busca, setBusca] = useState('');
  const [tipo, setTipo] = useState('');
  const [lista, setLista] = useState<Pessoa[]>([]);
  const [sel, setSel] = useState<Pessoa | null>(null);
  const [erro, setErro] = useState('');
  const [carregando, setCarregando] = useState(false);
  const [setores, setSetores] = useState<Record<string, string>>({});
  const [editando, setEditando] = useState<Pessoa | null>(null);
  const [form, setForm] = useState({ nome: '', nome_social: '', email: '', celular: '', telefone: '',
    natureza: 'PF', setor_id: '', logradouro: '', numero: '', complemento: '',
    bairro: '', cep: '', cidade: '', uf: '' });
  const [msg, setMsg] = useState('');
  const [tiposSel, setTiposSel] = useState<string[]>([]);
  const [abaTipo, setAbaTipo] = useState('doador');
  const [doador, setDoador] = useState({ status: 'novo', aceita_contato: true });
  const [consent, setConsent] = useState<Record<string, boolean>>({});
  const [consentOriginal, setConsentOriginal] = useState<Record<string, boolean>>({});
  const [consentData, setConsentData] = useState('');
  const [subAbaFunc, setSubAbaFunc] = useState('dados');
  const [func, setFunc] = useState({ cargo: '', vinculo: 'CLT', admissao: '', jornada: '44',
    pis: '', ctps: '', salario: '', salario_familia: '', comissao_tipo: 'percentual',
    comissao_valor: '', banco: '', agencia: '', conta: '' });
  const [qtdDependentes, setQtdDependentes] = useState(0);
  const [acesso, setAcesso] = useState<{ email: string; ativo: boolean } | null>(null);
  const [atendido, setAtendido] = useState({ suportes: [] as string[], diagnostico: '', responsavel: '' });
  const [buscaResp, setBuscaResp] = useState<{ id: string; nome: string }[]>([]);
  const [voluntario, setVoluntario] = useState({ area: '', dias: [] as string[], de: '', ate: '' });
  const [prestador, setPrestador] = useState({ tipo: 'prestador', especialidade: '' });
  const [dependentes, setDependentes] = useState<{ id: string; nome: string;
    parentesco: string | null; data_nascimento: string | null;
    documento_mascara: string | null }[]>([]);
  const [novoDep, setNovoDep] = useState({ nome: '', parentesco: 'Filho(a)', data_nascimento: '' });
  const [acessoForm, setAcessoForm] = useState({ criar: false, login: '', perfil: '',
    senha: '', confirmar: '', mostrarSenha: false, exigirTroca: true, ativo: true });
  const [historico, setHistorico] = useState<{ id: string; acao: string;
    criado_em: string; detalhes: unknown }[]>([]);

  useEffect(() => {
    if (!supabase || !vinculo) return;
    (async () => {
      let { data } = await supabase.from('setores').select('id,nome')
        .eq('empresa_id', vinculo.empresaId).eq('ativo', true).order('nome');
      if (!data?.length) {
        ({ data } = await supabase.from('setores').select('id,nome')
          .eq('ativo', true).order('nome'));
      }
      setSetores(Object.fromEntries((data ?? []).map((x) => [x.id, x.nome])));
    })();
  }, [vinculo]);

  async function abrirEdicao(p: Pessoa) {
    setEditando(p); setSel(null); setErro(''); setMsg('');
    const base = { nome: nomeExibicao(p) === 'Nome a corrigir' ? '' : p.nome,
      nome_social: ROTULOS_CORROMPIDOS.includes((p.nome_social ?? '').trim().toLowerCase()) ? '' : (p.nome_social ?? ''),
      email: p.email ?? '', celular: p.celular ?? '', telefone: p.telefone ?? '',
      natureza: (p.documento_mascara ?? '').includes('/') ? 'PJ' : 'PF',
      setor_id: p.setor_id ?? '', logradouro: '', numero: '', complemento: '',
      bairro: '', cep: '', cidade: '', uf: '' };
    setForm(base);
    if (!supabase) return;
    setTiposSel(p.tipos ?? []);
    setAbaTipo((p.tipos ?? [])[0] ?? 'doador');
    const [{ data }, { data: doa }, { data: cons }] = await Promise.all([
      supabase.from('pessoas').select('endereco, natureza_juridica').eq('id', p.id).maybeSingle(),
      supabase.from('doadores').select('aceita_contato').eq('pessoa_id', p.id).maybeSingle(),
      supabase.from('consentimentos').select('finalidade,concedido,registrado_em')
        .eq('pessoa_id', p.id).order('registrado_em', { ascending: false }).limit(200),
    ]);
    const [{ data: f }, { count: qtdDep }, { data: vinc }] = await Promise.all([
      supabase!.from('funcionarios').select('*').eq('pessoa_id', p.id).maybeSingle(),
      supabase!.from('funcionario_dependentes').select('id', { count: 'exact', head: true })
        .eq('funcionario_id', p.id),
      supabase!.from('usuarios_empresas').select('ativo,perfil').eq('pessoa_id', p.id).maybeSingle(),
    ]);
    setQtdDependentes(qtdDep ?? 0);
    const [{ data: deps }, { data: logs }] = await Promise.all([
      supabase!.from('funcionario_dependentes')
        .select('id,nome,parentesco,data_nascimento,documento_mascara')
        .eq('funcionario_id', p.id).order('nome'),
      supabase!.from('logs_auditoria').select('id,acao,criado_em,detalhes')
        .eq('registro_id', p.id).order('criado_em', { ascending: false }).limit(50),
    ]);
    setDependentes(deps ?? []); setHistorico(logs ?? []);
    setAcesso(vinc ? { email: p.email ?? '—', ativo: vinc.ativo } : null);
    setAcessoForm((a) => ({ ...a, criar: Boolean(vinc), login: p.email ?? '',
      perfil: vinc?.perfil ?? a.perfil, ativo: vinc?.ativo ?? true }));
    const { data: at } = await supabase!.from('atendidos').select('*')
      .eq('pessoa_id', p.id).maybeSingle();
    if (at) setAtendido({
      suportes: at.tipos_suporte ?? at.suportes ?? [],
      diagnostico: at.diagnostico ?? '', responsavel: at.responsavel ?? '',
    });
    const { data: vo } = await supabase!.from('voluntarios').select('*')
      .eq('pessoa_id', p.id).maybeSingle();
    if (vo) {
      const disp = String(vo.disponibilidade ?? '');
      const horas = disp.match(/(\d{2}:\d{2})\s*-\s*(\d{2}:\d{2})/);
      setVoluntario({
        area: vo.area_interesse ?? '',
        dias: ['Seg','Ter','Qua','Qui','Sex','Sáb','Dom'].filter((d) => disp.includes(d)),
        de: horas?.[1] ?? '', ate: horas?.[2] ?? '',
      });
    }
    const { data: pr } = await supabase!.from('prestadores_fornecedores').select('*')
      .eq('pessoa_id', p.id).maybeSingle();
    if (pr) setPrestador({ tipo: pr.tipo ?? 'prestador', especialidade: pr.especialidade ?? '' });
    if (f) setFunc({
      cargo: f.cargo ?? '', vinculo: f.tipo_contrato ?? 'CLT',
      admissao: f.admissao ?? '', jornada: String(f.jornada ?? '44'),
      pis: f.pis ?? '', ctps: f.ctps ?? '',
      salario: f.salario != null ? String(f.salario) : '',
      salario_familia: f.salario_familia != null ? String(f.salario_familia) : '',
      comissao_tipo: f.comissao_tipo ?? 'percentual',
      comissao_valor: f.comissao_valor != null ? String(f.comissao_valor) : '',
      banco: f.banco ?? '', agencia: f.agencia ?? '', conta: f.conta ?? '',
    });
    setDoador({ status: 'novo', aceita_contato: doa?.aceita_contato ?? true });
    const mapa: Record<string, boolean> = {}; let dataUlt = '';
    for (const c of cons ?? []) {
      if (!(c.finalidade in mapa)) { mapa[c.finalidade] = c.concedido; if (!dataUlt) dataUlt = c.registrado_em; }
    }
    setConsent(mapa); setConsentOriginal(mapa);
    setConsentData(dataUlt ? new Date(dataUlt).toLocaleDateString('pt-BR') : '');
    const end = (data?.endereco ?? {}) as Record<string, string>;
    setForm({ ...base,
      natureza: data?.natureza_juridica === 'PJ' || data?.natureza_juridica === 'juridica' ? 'PJ' : base.natureza,
      logradouro: end.logradouro ?? '', numero: end.numero ?? '',
      complemento: end.complemento ?? '', bairro: end.bairro ?? '',
      cep: end.cep ?? '', cidade: end.cidade ?? '', uf: end.uf ?? '' });
  }

  function novaPessoa() {
    setSel(null); setErro(''); setMsg('');
    setTiposSel(['doador']);
    setForm({ nome: '', nome_social: '', email: '', celular: '', telefone: '',
      natureza: 'PF', setor_id: '', logradouro: '', numero: '', complemento: '',
      bairro: '', cep: '', cidade: '', uf: '' });
    setEditando({ id: '', nome: '', nome_social: null, tipos: ['doador'],
      documento_mascara: null, email: null, telefone: null, celular: null,
      ativo: true, setor_id: null } as Pessoa);
  }

  async function salvar() {
    if (!supabase || !editando) return;
    if (!form.nome.trim()) { setErro('Informe o nome completo / razão social.'); return; }
    const mai = (v: string) => v.trim().toUpperCase();
    if (!editando.id) {
      const { data: nova, error: erroNova } = await supabase.from('pessoas')
        .insert({
          empresa_id: vinculo?.empresaId, tipos: tiposSel,
          nome: mai(form.nome),
          nome_social: form.nome_social.trim() ? mai(form.nome_social) : null,
          email: form.email.trim() || null,
          celular: form.celular.trim() || null,
          telefone: form.telefone.trim() || null,
          setor_id: form.setor_id || null, ativo: true,
          endereco: { logradouro: mai(form.logradouro), numero: form.numero.trim(),
            complemento: mai(form.complemento), bairro: mai(form.bairro),
            cep: form.cep.replace(/\D/g, ''), cidade: mai(form.cidade), uf: mai(form.uf) },
        }).select('id').single();
      if (erroNova || !nova) {
        setErro(`Não foi possível cadastrar: ${erroNova?.message}`); return;
      }
      if (tiposSel.includes('doador')) {
        await supabase.from('doadores').insert({
          pessoa_id: nova.id, aceita_contato: doador.aceita_contato });
      }
      setLista((l) => [{ id: nova.id, nome: mai(form.nome),
        nome_social: form.nome_social.trim() ? mai(form.nome_social) : null,
        tipos: tiposSel, documento_mascara: null,
        email: form.email || null, telefone: form.telefone || null,
        celular: form.celular || null, ativo: true,
        setor_id: form.setor_id || null } as Pessoa, ...l]);
      setEditando(null); setErro(''); setMsg('Pessoa cadastrada.');
      return;
    }
    const { error } = await supabase.from('pessoas').update({
      tipos: tiposSel,
      nome: mai(form.nome),
      nome_social: form.nome_social.trim() ? mai(form.nome_social) : null,
      email: form.email.trim() || null,
      celular: form.celular.trim() || null,
      telefone: form.telefone.trim() || null,
      setor_id: form.setor_id || null,
      endereco: { logradouro: mai(form.logradouro), numero: form.numero.trim(),
        complemento: mai(form.complemento), bairro: mai(form.bairro),
        cep: form.cep.replace(/\D/g, ''), cidade: mai(form.cidade), uf: mai(form.uf) },
    }).eq('id', editando.id);
    if (error) { setErro(`Não foi possível salvar: ${error.message}`); return; }
    if (tiposSel.includes('doador')) {
      const { data: existe } = await supabase.from('doadores')
        .select('pessoa_id').eq('pessoa_id', editando.id).maybeSingle();
      if (existe) await supabase.from('doadores')
        .update({ aceita_contato: doador.aceita_contato }).eq('pessoa_id', editando.id);
      else await supabase.from('doadores')
        .insert({ pessoa_id: editando.id, aceita_contato: doador.aceita_contato });
    }
    if (tiposSel.includes('funcionario')) {
      const num = (v: string) => v.trim() === '' ? null : Number(v.replace(',', '.'));
      const completo: Record<string, unknown> = {
        cargo: func.cargo || null, tipo_contrato: func.vinculo,
        admissao: func.admissao || null, jornada: num(func.jornada),
        salario: num(func.salario), pis: func.pis || null, ctps: func.ctps || null,
        salario_familia: num(func.salario_familia),
        comissao_tipo: func.comissao_tipo, comissao_valor: num(func.comissao_valor),
        banco: func.banco || null, agencia: func.agencia || null, conta: func.conta || null,
      };
      const conhecido = { cargo: completo.cargo, tipo_contrato: completo.tipo_contrato,
        admissao: completo.admissao, jornada: completo.jornada, salario: completo.salario };
      const { data: existeF } = await supabase!.from('funcionarios')
        .select('pessoa_id').eq('pessoa_id', editando.id).maybeSingle();
      const gravar = async (corpo: Record<string, unknown>) => existeF
        ? supabase!.from('funcionarios').update(corpo).eq('pessoa_id', editando.id)
        : supabase!.from('funcionarios').insert({ pessoa_id: editando.id, ...corpo });
      const r1 = await gravar(completo);
      if (r1.error) {
        const r2 = await gravar(conhecido);
        // Comissão gravada à parte para não se perder no reserva
        const r3 = await gravar({ comissao_tipo: func.comissao_tipo,
          comissao_valor: num(func.comissao_valor) });
        if (r2.error || r3.error)
          setErro(`Funcionário: ${(r3.error ?? r2.error)?.message}`);
      }
    }
    if (tiposSel.includes('atendido')) {
      const completoA: Record<string, unknown> = {
        diagnostico: atendido.diagnostico || null,
        responsavel: atendido.responsavel || null,
        tipos_suporte: atendido.suportes,
      };
      const conhecidoA = { diagnostico: completoA.diagnostico, responsavel: completoA.responsavel };
      const { data: existeA } = await supabase!.from('atendidos')
        .select('pessoa_id').eq('pessoa_id', editando.id).maybeSingle();
      const gravarA = async (corpo: Record<string, unknown>) => existeA
        ? supabase!.from('atendidos').update(corpo).eq('pessoa_id', editando.id)
        : supabase!.from('atendidos').insert({ pessoa_id: editando.id, ...corpo });
      const rA = await gravarA(completoA);
      if (rA.error) await gravarA(conhecidoA);
    }
    if (tiposSel.includes('voluntario')) {
      const disp = [voluntario.dias.join(','),
        voluntario.de && voluntario.ate ? `${voluntario.de}-${voluntario.ate}` : '']
        .filter(Boolean).join(' ');
      const corpoV = { area_interesse: voluntario.area || null, disponibilidade: disp || null };
      const { data: existeV } = await supabase!.from('voluntarios')
        .select('pessoa_id').eq('pessoa_id', editando.id).maybeSingle();
      if (existeV) await supabase!.from('voluntarios').update(corpoV).eq('pessoa_id', editando.id);
      else await supabase!.from('voluntarios').insert({ pessoa_id: editando.id, ...corpoV });
    }
    if (tiposSel.includes('prestador_fornecedor')) {
      const completoP: Record<string, unknown> = {
        tipo: prestador.tipo, especialidade: prestador.especialidade || null };
      const { data: existeP } = await supabase!.from('prestadores_fornecedores')
        .select('pessoa_id').eq('pessoa_id', editando.id).maybeSingle();
      const gravarP = async (corpo: Record<string, unknown>) => existeP
        ? supabase!.from('prestadores_fornecedores').update(corpo).eq('pessoa_id', editando.id)
        : supabase!.from('prestadores_fornecedores').insert({ pessoa_id: editando.id, ...corpo });
      const rP = await gravarP(completoP);
      if (rP.error) await gravarP({ tipo: prestador.tipo });
    }
    for (const f of FINALIDADES_LGPD) {
      if (Boolean(consent[f]) !== Boolean(consentOriginal[f])) {
        await supabase.from('consentimentos').insert({
          empresa_id: vinculo?.empresaId, pessoa_id: editando.id,
          finalidade: f, concedido: Boolean(consent[f]), canal: 'web',
        });
      }
    }
    setLista((l) => l.map((p) => p.id === editando.id ? { ...p, tipos: tiposSel, nome: mai(form.nome),
      nome_social: form.nome_social.trim() ? mai(form.nome_social) : null,
      email: form.email || null, celular: form.celular || null,
      telefone: form.telefone || null, setor_id: form.setor_id || null } : p));
    setEditando(null); setErro(''); setMsg('Pessoa salva.');
  }

  async function inativar(p: Pessoa) {
    if (!supabase) return;
    if (!window.confirm(`Inativar ${nomeExibicao(p)}? Ela sai das listas, sem apagar o histórico.`)) return;
    const { error } = await supabase.from('pessoas').update({ ativo: false }).eq('id', p.id);
    if (error) { setErro(`Não foi possível inativar: ${error.message}`); return; }
    setLista((l) => l.filter((x) => x.id !== p.id));
    setMsg('Pessoa inativada.');
  }

  useEffect(() => {
    if (!supabase || !vinculo) return;
    const t = setTimeout(async () => {
      setCarregando(true);
      let q = supabase!.from('pessoas')
        .select('id,nome,nome_social,tipos,documento_mascara,email,telefone,celular,ativo,setor_id')
        .eq('empresa_id', vinculo.empresaId).eq('ativo', true)
        .order('nome').limit(100);
      if (tipo) q = q.contains('tipos', [tipo]);
      const termo = busca.trim();
      if (termo) q = q.or(`nome.ilike.*${termo}*,nome_social.ilike.*${termo}*,email.ilike.*${termo}*`);
      const { data, error } = await q;
      setCarregando(false);
      if (error) { setErro(`Não foi possível carregar pessoas: ${error.message}`); return; }
      setErro('');
      setLista((data ?? []) as Pessoa[]);
    }, 300);
    return () => clearTimeout(t);
  }, [vinculo, busca, tipo]);

  async function salvarAcesso() {
    if (!supabase || !editando || !vinculo) return;
    if (!acessoForm.perfil) { setErro('Selecione o perfil (RBAC) do usuário.'); return; }
    if (acesso) {
      if (acessoForm.senha || acessoForm.confirmar) {
        if (acessoForm.senha.length < 8 || !/[A-Za-zÀ-ÿ]/.test(acessoForm.senha)
            || !/[0-9]/.test(acessoForm.senha)) {
          setErro('Nova senha: mínimo 8 caracteres, com letra e número.'); return;
        }
        if (acessoForm.senha !== acessoForm.confirmar) {
          setErro('A confirmação não confere com a nova senha.'); return;
        }
        const { data: red, error: erroRed } = await supabase.functions.invoke('criar-usuario', {
          body: { acao: 'redefinir_senha', email: acesso.email,
            empresa_id: vinculo.empresaId, senha_inicial: acessoForm.senha,
            exigir_troca: acessoForm.exigirTroca },
        });
        if (erroRed || !red?.ok) {
          let detalhe = red?.erro ?? '';
          if (!detalhe && erroRed) {
            try {
              const corpo = await (erroRed as { context?: Response }).context?.json();
              detalhe = corpo?.erro ?? '';
            } catch { /* mantém genérico */ }
          }
          setErro(`Não foi possível redefinir: ${detalhe || erroRed?.message || 'a função ainda não foi republicada no Supabase'}`);
          return;
        }
        setAcessoForm((a) => ({ ...a, senha: '', confirmar: '' }));
        setMsg(acessoForm.exigirTroca
          ? 'Senha redefinida. No próximo acesso o usuário troca a senha.'
          : 'Senha redefinida, sem troca obrigatória.');
        return;
      }
      const { error } = await supabase.from('usuarios_empresas')
        .update({ perfil: acessoForm.perfil, ativo: acessoForm.ativo })
        .eq('pessoa_id', editando.id).eq('empresa_id', vinculo.empresaId);
      if (error) { setErro(`Não foi possível salvar acesso: ${error.message}`); return; }
      setAcesso({ ...acesso, ativo: acessoForm.ativo });
      setMsg('Usuário de acesso salvo.'); return;
    }
    if (acessoForm.senha.length < 8 || !/[A-Za-zÀ-ÿ]/.test(acessoForm.senha)
        || !/[0-9]/.test(acessoForm.senha)) {
      setErro('Senha inicial: mínimo 8 caracteres, com letra e número.'); return;
    }
    if (acessoForm.senha !== acessoForm.confirmar) {
      setErro('A confirmação não confere com a senha inicial.'); return;
    }
    const { data, error } = await supabase.functions.invoke('criar-usuario', {
      body: { email: acessoForm.login.trim().toLowerCase(),
        nome: nomeExibicao(editando), empresa_id: vinculo.empresaId,
        senha_inicial: acessoForm.senha,
        exigir_troca: acessoForm.exigirTroca },
    });
    if (error || !data?.user_id) {
      setErro(`Não foi possível criar o login: ${error?.message ?? data?.erro ?? 'resposta inesperada'}`);
      return;
    }
    const { error: erroVinc } = await supabase.from('usuarios_empresas').insert({
      user_id: data.user_id, empresa_id: vinculo.empresaId,
      pessoa_id: editando.id, perfil: acessoForm.perfil,
      unidade_id: vinculo.unidadeId, ativo: acessoForm.ativo,
    });
    if (erroVinc) { setErro(`Login criado, mas o vínculo falhou: ${erroVinc.message}`); return; }
    setAcesso({ email: acessoForm.login.trim().toLowerCase(), ativo: acessoForm.ativo });
    setAcessoForm((a) => ({ ...a, senha: '', confirmar: '' }));
    setMsg(data.ja_existia
      ? 'Login já existia (senha mantida); vínculo criado.'
      : 'Usuário criado. No primeiro acesso ele troca a senha inicial.');
  }

  async function adicionarDependente() {
    if (!supabase || !editando || !vinculo || !novoDep.nome.trim()) return;
    const { data, error } = await supabase.from('funcionario_dependentes').insert({
      funcionario_id: editando.id, empresa_id: vinculo.empresaId,
      nome: novoDep.nome.trim().toUpperCase(), parentesco: novoDep.parentesco,
      data_nascimento: novoDep.data_nascimento || null,
    }).select('id,nome,parentesco,data_nascimento,documento_mascara').single();
    if (error) { setErro(`Não foi possível cadastrar dependente: ${error.message}`); return; }
    setDependentes((d) => [...d, data]); setQtdDependentes((q) => q + 1);
    setNovoDep({ nome: '', parentesco: 'Filho(a)', data_nascimento: '' });
    setMsg('Dependente cadastrado.');
  }
  async function removerDependente(id: string, nome: string) {
    if (!supabase || !window.confirm(`Remover o dependente ${nome}?`)) return;
    const { error } = await supabase.from('funcionario_dependentes').delete().eq('id', id);
    if (error) { setErro(`Não foi possível remover: ${error.message}`); return; }
    setDependentes((d) => d.filter((x) => x.id !== id));
    setQtdDependentes((q) => Math.max(0, q - 1));
  }

  return (
    <main className="pagina">
      {!editando && (<>
      <div className="visao-topo">
        <h2>Pessoas</h2>
        <button className="btn-salvar" onClick={novaPessoa}>+ Nova pessoa</button>
      </div>
      <p className="subtitulo">Cadastro da empresa — somente leitura nesta etapa. Edição entra com a paridade do desktop.</p>
      <div className="abas">
        {TIPOS.map(([k, v]) => (
          <button key={k} className={tipo === k ? 'aba ativa' : 'aba'} onClick={() => setTipo(k)}>{v}</button>
        ))}
      </div>
      <div className="painel">
        <input className="busca-grande" placeholder="Buscar por nome, nome social ou e-mail…"
          value={busca} onChange={(e) => setBusca(e.target.value)} autoFocus />
        {erro && <p className="erro">{erro}</p>}
        {msg && <p className="delta">{msg}</p>}
        <div className="grade-wrap">
          <table className="grade">
            <thead><tr><th>Nome</th><th>Documento</th><th>Tipos</th><th>Setor</th><th>Contato</th><th>Status</th><th></th></tr></thead>
            <tbody>
              {lista.map((p) => (
                <tr key={p.id} className={sel?.id === p.id ? 'selecionada' : ''} onClick={() => setSel(p)}>
                  <td><b>{nomeExibicao(p)}</b></td>
                  <td>{p.documento_mascara ?? '—'}</td>
                  <td>{(p.tipos ?? []).map((t) => <span key={t} className="selo-tipo">{ROTULO[t] ?? t}</span>)}</td>
                  <td>{p.setor_id ? (setores[p.setor_id] ?? '—') : 'Sem setor'}</td>
                  <td>{p.email ?? mascaraTelefone(p.celular ?? p.telefone)}</td>
                  <td><span className="selo-status">{p.ativo ? 'Ativo' : 'Inativo'}</span></td>
                  <td className="acoes">
                    <button title="Editar" onClick={(e) => { e.stopPropagation(); abrirEdicao(p); }}>✎</button>
                    <button title="Inativar" className="perigo" onClick={(e) => { e.stopPropagation(); inativar(p); }}>🗑</button>
                  </td>
                </tr>
              ))}
              {lista.length === 0 && (
                <tr><td colSpan={7} className="vazio">{carregando ? 'Carregando…' : 'Nenhuma pessoa encontrada.'}</td></tr>
              )}
            </tbody>
          </table>
        </div>
        <p className="subtitulo">{lista.length} registro(s){lista.length === 100 ? ' (primeiros 100 — refine a busca)' : ''}</p>
      </div>
      </>)}
      {sel && !editando && (
        <div className="modal-fundo" onClick={() => setSel(null)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="grafico-titulo">{nomeExibicao(sel)} <span className="selo">somente leitura</span>
              <button className="modal-fechar" onClick={() => setSel(null)}>✕</button></div>
            <div className="campos">
              <label>Nome<input readOnly value={sel.nome} /></label>
              <label>Nome social<input readOnly value={sel.nome_social ?? ''} /></label>
              <label>Documento<input readOnly value={sel.documento_mascara ?? ''} /></label>
              <label>Tipos<input readOnly value={(sel.tipos ?? []).map((t) => ROTULO[t] ?? t).join(', ')} /></label>
              <label>Setor<input readOnly value={sel.setor_id ? (setores[sel.setor_id] ?? '') : 'Sem setor'} /></label>
              <label>Celular<input readOnly value={mascaraTelefone(sel.celular)} /></label>
              <label>Telefone<input readOnly value={mascaraTelefone(sel.telefone)} /></label>
              <label>E-mail<input readOnly value={sel.email ?? ''} /></label>
            </div>
            <div style={{ display: 'flex', gap: 10 }}>
              <button className="btn-salvar" onClick={() => abrirEdicao(sel)}>✎ Editar</button>
              <button className="btn-exportar" onClick={() => setSel(null)}>Fechar</button>
            </div>
          </div>
        </div>
      )}
      {editando && (
        <div className="edicao">
          <div className="visao-topo">
            <div>
              <h2>{editando.id ? 'Editar Pessoa' : 'Nova Pessoa'}</h2>
              <p className="subtitulo">Atualize os dados cadastrais, vínculos e permissões.</p>
            </div>
            <div className="filtros">
              <button className="btn-exportar" onClick={() => setEditando(null)}>← Voltar</button>
              <button className="btn-salvar" onClick={salvar}>▣ Salvar Alterações</button>
            </div>
          </div>
          {erro && <p className="erro">{erro}</p>}
          <div className="edicao-grade">
            <div className="painel">
              <div className="grafico-titulo">Dados básicos</div>
              <div className="campos" style={{ gridTemplateColumns: '1fr' }}>
                <div>
                  <div className="rotulo-campo">Tipo</div>
                  <label className="radio"><input type="radio" checked={form.natureza === 'PF'}
                    onChange={() => setForm({ ...form, natureza: 'PF' })} /> Pessoa Física</label>
                  <label className="radio"><input type="radio" checked={form.natureza === 'PJ'}
                    onChange={() => setForm({ ...form, natureza: 'PJ' })} /> Pessoa Jurídica</label>
                </div>
                <label>Nome completo / Razão social
                  <input value={form.nome} onChange={(e) => setForm({ ...form, nome: e.target.value })} /></label>
                <label>Nome social
                  <input value={form.nome_social} onChange={(e) => setForm({ ...form, nome_social: e.target.value })} /></label>
                <div className="campos" style={{ margin: 0 }}>
                  <label>{form.natureza === 'PJ' ? 'CNPJ' : 'CPF'}
                    <input readOnly value={editando.documento_mascara ?? ''} />
                    <span className="ajuda">O documento é sempre mascarado em listagens (ex.: 999.xxx.xxx-99).</span></label>
                  <label>Telefone
                    <input value={form.telefone || form.celular}
                      onChange={(e) => { const m = mascaraTelefoneDigitando(e.target.value); setForm({ ...form, telefone: m, celular: m }); }} /></label>
                </div>
                <label>E-mail
                  <input value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></label>
                <label>Setor
                  <select value={form.setor_id} onChange={(e) => setForm({ ...form, setor_id: e.target.value })}>
                    <option value="">Selecionar setor…</option>
                    {Object.entries(setores).map(([id, nome]) => <option key={id} value={id}>{nome}</option>)}
                  </select></label>
              </div>
            </div>
            <div className="painel">
              <div className="grafico-titulo">Endereço</div>
              <div className="campos" style={{ gridTemplateColumns: '1fr' }}>
                <div className="linha-end">
                  <label style={{ flex: 3 }}>Logradouro
                    <input value={form.logradouro} onChange={(e) => setForm({ ...form, logradouro: e.target.value })} /></label>
                  <label style={{ flex: 1 }}>Nº
                    <input value={form.numero} onChange={(e) => setForm({ ...form, numero: e.target.value })} /></label>
                </div>
                <label>Complemento
                  <input value={form.complemento} onChange={(e) => setForm({ ...form, complemento: e.target.value })} /></label>
                <div className="linha-end">
                  <label style={{ flex: 2 }}>Bairro
                    <input value={form.bairro} onChange={(e) => setForm({ ...form, bairro: e.target.value })} /></label>
                  <label style={{ flex: 1 }}>CEP
                    <input value={form.cep} onChange={(e) => setForm({ ...form, cep: e.target.value })} /></label>
                </div>
                <div className="linha-end">
                  <label style={{ flex: 3 }}>Cidade
                    <input value={form.cidade} onChange={(e) => setForm({ ...form, cidade: e.target.value })} /></label>
                  <label style={{ flex: 1 }}>UF
                    <input maxLength={2} value={form.uf} onChange={(e) => setForm({ ...form, uf: e.target.value })} /></label>
                </div>
              </div>
            </div>
          </div>
          <div className="painel" style={{ marginTop: 16 }}>
            <div className="grafico-titulo">Tipos de pessoa</div>
            <div className="chips">
              {TIPOS.slice(1).map(([k, v]) => {
                const ativo = tiposSel.includes(k);
                return (
                  <button key={k} className={ativo ? 'chip ativo' : 'chip'}
                    onClick={() => {
                      const novo = ativo ? tiposSel.filter((t) => t !== k) : [...tiposSel, k];
                      setTiposSel(novo);
                      if (!ativo) setAbaTipo(k);
                    }}>{ativo ? '✓ ' : ''}{v.replace(/s$/, '')}</button>
                );
              })}
            </div>
          </div>
          {tiposSel.length > 0 && (
            <div className="painel" style={{ marginTop: 16 }}>
              <div className="grafico-titulo">Detalhes por tipo</div>
              <div className="abas" style={{ marginTop: 0 }}>
                {tiposSel.map((t) => (
                  <button key={t} className={abaTipo === t ? 'aba ativa' : 'aba'}
                    onClick={() => setAbaTipo(t)}>{ROTULO[t] ?? t}</button>
                ))}
              </div>
              {abaTipo === 'doador' ? (
                <>
                  <div className="edicao-grade" style={{ gridTemplateColumns: '1fr 1fr' }}>
                    <div className="campos" style={{ gridTemplateColumns: '1fr', margin: 0 }}>
                      <label>Status
                        <select value={doador.status}
                          onChange={(e) => setDoador({ ...doador, status: e.target.value })}>
                          <option value="novo">novo</option>
                          <option value="ativo">ativo</option>
                          <option value="inativo">inativo</option>
                          <option value="suspenso">suspenso</option>
                        </select></label>
                    </div>
                    <div className="toggle-box">
                      <div><b>Aceita contato</b>
                        <div className="ajuda">Permite ligações, e-mails e visitas.</div></div>
                      <button className={doador.aceita_contato ? 'switch ligado' : 'switch'}
                        onClick={() => setDoador({ ...doador, aceita_contato: !doador.aceita_contato })}
                        aria-label="Aceita contato"><span /></button>
                    </div>
                  </div>
                  <div className="lgpd-box">
                    <b>Consentimento LGPD</b>
                    {FINALIDADES_LGPD.map((f) => (
                      <div key={f} className="lgpd-linha">
                        <span>{f}</span>
                        <button className={consent[f] ? 'switch ligado' : 'switch'}
                          onClick={() => setConsent({ ...consent, [f]: !consent[f] })}
                          aria-label={f}><span /></button>
                      </div>
                    ))}
                    {consentData && <div className="ajuda">Registrado em {consentData}</div>}
                  </div>
                </>
              ) : abaTipo === 'funcionario' ? (
                <>
                  <div className="resumo-func">
                    <div><span className="ajuda">VÍNCULO</span><b>{nomeExibicao(editando)}</b>
                      <span className="ajuda">Também: {tiposSel.filter((t) => t !== 'funcionario')
                        .map((t) => (ROTULO[t] ?? t).toLowerCase()).join(', ') || '—'}</span></div>
                    <div><span className="ajuda">CARGO</span><b>{func.cargo || 'Não informado'}</b>
                      <span className="ajuda">Vínculo {func.vinculo}</span></div>
                    <div><span className="ajuda">DEPENDENTES</span><b>{qtdDependentes}</b>
                      <span className="ajuda">{qtdDependentes ? 'cadastrados' : 'Nenhum cadastrado'}</span></div>
                    <div><span className="ajuda">USUÁRIO DE ACESSO</span>
                      {acesso ? <><b>{acesso.ativo ? 'Ativo' : 'Bloqueado'}</b>
                        <span className="ajuda">{acesso.email}</span></>
                        : <b>Sem acesso</b>}</div>
                  </div>
                  <div className="abas">
                    {[['dados', 'Dados trabalhistas'], ['dependentes', 'Dependentes'],
                      ['acesso', 'Usuário de acesso'], ['historico', 'Histórico']].map(([k, v]) => (
                      <button key={k} className={subAbaFunc === k ? 'aba ativa' : 'aba'}
                        onClick={() => setSubAbaFunc(k)}>{v}</button>
                    ))}
                  </div>
                  {subAbaFunc === 'dados' && (
                    <>
                      <div className="campos">
                        <label>Cargo<input value={func.cargo}
                          onChange={(e) => setFunc({ ...func, cargo: e.target.value })} /></label>
                        <label>Vínculo
                          <select value={func.vinculo}
                            onChange={(e) => setFunc({ ...func, vinculo: e.target.value })}>
                            {['CLT', 'PJ', 'Autônomo', 'Estágio', 'Voluntário', 'Temporário']
                              .map((v) => <option key={v}>{v}</option>)}
                          </select></label>
                        <label>Data de admissão<input type="date" value={func.admissao}
                          onChange={(e) => setFunc({ ...func, admissao: e.target.value })} /></label>
                        <label>Jornada semanal (h)<input value={func.jornada}
                          onChange={(e) => setFunc({ ...func, jornada: e.target.value })} /></label>
                        <label>PIS<input value={func.pis}
                          onChange={(e) => setFunc({ ...func, pis: e.target.value })} /></label>
                        <label>CTPS (número/série)<input value={func.ctps} placeholder="000000 / 000-SP"
                          onChange={(e) => setFunc({ ...func, ctps: e.target.value })} /></label>
                        <label>Salário<input value={func.salario} placeholder="R$ 0,00"
                          onChange={(e) => setFunc({ ...func, salario: mascaraMoedaDigitando(e.target.value) })} /></label>
                        <label>Salário família<input value={func.salario_familia} placeholder="R$ 0,00"
                          onChange={(e) => setFunc({ ...func, salario_familia: mascaraMoedaDigitando(e.target.value) })} /></label>
                      </div>
                      <label style={{ display: 'grid', gap: 8, fontWeight: 600, marginTop: 14 }}>Comissão
                        <span style={{ display: 'flex', gap: 16, alignItems: 'center', fontWeight: 400 }}>
                          <label style={{ display: 'flex', gap: 6 }}>
                            <input type="radio" checked={func.comissao_tipo === 'fixo'}
                              onChange={() => setFunc({ ...func, comissao_tipo: 'fixo' })} /> Valor fixo</label>
                          <label style={{ display: 'flex', gap: 6 }}>
                            <input type="radio" checked={func.comissao_tipo === 'percentual'}
                              onChange={() => setFunc({ ...func, comissao_tipo: 'percentual' })} /> Percentual</label>
                          <input style={{ width: 120 }} value={func.comissao_valor}
                            placeholder={func.comissao_tipo === 'percentual' ? '%' : 'R$'}
                            onChange={(e) => setFunc({ ...func, comissao_valor: e.target.value })} />
                        </span></label>
                      <div className="grafico-titulo" style={{ marginTop: 18 }}>Dados bancários</div>
                      <div className="campos" style={{ gridTemplateColumns: '1fr 1fr 1fr' }}>
                        <label>Banco<input value={func.banco} placeholder="341 — Itaú"
                          onChange={(e) => setFunc({ ...func, banco: e.target.value })} /></label>
                        <label>Agência<input value={func.agencia}
                          onChange={(e) => setFunc({ ...func, agencia: e.target.value })} /></label>
                        <label>Conta<input value={func.conta}
                          onChange={(e) => setFunc({ ...func, conta: e.target.value })} /></label>
                      </div>
                    </>
                  )}
                  {subAbaFunc === 'dependentes' && (
                    <>
                      <div className="campos" style={{ gridTemplateColumns: '2fr 1fr 1fr auto', alignItems: 'end' }}>
                        <label>Nome do dependente<input value={novoDep.nome}
                          onChange={(e) => setNovoDep({ ...novoDep, nome: e.target.value })} /></label>
                        <label>Parentesco
                          <select value={novoDep.parentesco}
                            onChange={(e) => setNovoDep({ ...novoDep, parentesco: e.target.value })}>
                            {['Filho(a)', 'Cônjuge', 'Pai', 'Mãe', 'Outro'].map((v) =>
                              <option key={v}>{v}</option>)}
                          </select></label>
                        <label>Nascimento<input type="date" value={novoDep.data_nascimento}
                          onChange={(e) => setNovoDep({ ...novoDep, data_nascimento: e.target.value })} /></label>
                        <button className="btn-salvar" onClick={adicionarDependente}>＋ Cadastrar</button>
                      </div>
                      <div className="grade-wrap" style={{ marginTop: 14 }}>
                        <table className="grade">
                          <thead><tr><th>Nome</th><th>Parentesco</th><th>Nascimento</th><th>Documento</th><th></th></tr></thead>
                          <tbody>
                            {dependentes.map((d) => (
                              <tr key={d.id}>
                                <td><b>{d.nome}</b></td>
                                <td><span className="selo-tipo">{d.parentesco ?? '—'}</span></td>
                                <td>{d.data_nascimento
                                  ? new Date(`${d.data_nascimento}T12:00:00`).toLocaleDateString('pt-BR') : '—'}</td>
                                <td>{d.documento_mascara ?? '—'}</td>
                                <td className="acoes">
                                  <button title="Remover" className="perigo"
                                    onClick={() => removerDependente(d.id, d.nome)}>🗑</button>
                                </td>
                              </tr>
                            ))}
                            {dependentes.length === 0 &&
                              <tr><td colSpan={5} className="vazio">Nenhum dependente cadastrado.</td></tr>}
                          </tbody>
                        </table>
                      </div>
                    </>
                  )}
                  {subAbaFunc === 'acesso' && (
                    <>
                      <div className="toggle-box">
                        <div><b>Criar usuário do sistema</b>
                          <div className="ajuda">Permite acesso com login e senha vinculados a esta pessoa.</div></div>
                        <button className={acessoForm.criar ? 'switch ligado' : 'switch'}
                          onClick={() => setAcessoForm({ ...acessoForm, criar: !acessoForm.criar })}
                          aria-label="Criar usuário do sistema"><span /></button>
                      </div>
                      {acessoForm.criar && (
                        <>
                          <div className="campos">
                            <label>Login<input value={acessoForm.login} readOnly={Boolean(acesso)}
                              placeholder="email@exemplo.com"
                              onChange={(e) => setAcessoForm({ ...acessoForm, login: e.target.value })} /></label>
                            <label>Perfil (RBAC)
                              <select value={acessoForm.perfil}
                                onChange={(e) => setAcessoForm({ ...acessoForm, perfil: e.target.value })}>
                                <option value="">Selecionar perfil…</option>
                                {Object.entries(ROTULO_PERFIL).map(([k, v]) =>
                                  <option key={k} value={k}>{v}</option>)}
                              </select></label>
                          </div>
                          {(
                            <>
                              <div style={{ display: 'flex', justifyContent: 'space-between',
                                alignItems: 'center', marginTop: 14 }}>
                                <b>{acesso ? 'Redefinir senha' : 'Senha inicial'}</b>
                                <span style={{ display: 'flex', gap: 8 }}>
                                  <button className="btn-exportar" onClick={() => {
                                    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789@#$%&*';
                                    let senha = Array.from(crypto.getRandomValues(new Uint8Array(12)),
                                      (n) => chars[n % chars.length]).join('');
                                    // Política do projeto: maiúscula, minúscula, número e símbolo
                                    if (!/[A-Z]/.test(senha)) senha = 'A' + senha.slice(1);
                                    if (!/[a-z]/.test(senha)) senha = senha.slice(0, 1) + 'a' + senha.slice(2);
                                    if (!/[0-9]/.test(senha)) senha = senha.slice(0, 2) + '7' + senha.slice(3);
                                    if (!/[@#$%&*]/.test(senha)) senha = senha.slice(0, 11) + '@';
                                    setAcessoForm({ ...acessoForm, senha, confirmar: senha, mostrarSenha: true });
                                  }}>↻ Gerar senha forte</button>
                                </span>
                              </div>
                              <div className="campos">
                                <label><span style={{ display: 'flex', gap: 8 }}>
                                  <input type={acessoForm.mostrarSenha ? 'text' : 'password'}
                                    value={acessoForm.senha} placeholder="Mínimo 8 caracteres"
                                    onChange={(e) => setAcessoForm({ ...acessoForm, senha: e.target.value })} />
                                  <button className="btn-exportar" title="Mostrar/ocultar"
                                    onClick={() => setAcessoForm({ ...acessoForm,
                                      mostrarSenha: !acessoForm.mostrarSenha })}>👁</button>
                                </span></label>
                                <label><input type={acessoForm.mostrarSenha ? 'text' : 'password'}
                                  value={acessoForm.confirmar} placeholder="Confirmar senha"
                                  onChange={(e) => setAcessoForm({ ...acessoForm, confirmar: e.target.value })} /></label>
                              </div>
                              <div className="toggle-box" style={{ marginTop: 14 }}>
                                <div><b>Exigir troca no 1º acesso</b>
                                  <div className="ajuda">O usuário será solicitado a redefinir a senha ao entrar.</div></div>
                                <button className={acessoForm.exigirTroca ? 'switch ligado' : 'switch'}
                                  onClick={() => setAcessoForm({ ...acessoForm, exigirTroca: !acessoForm.exigirTroca })}
                                  aria-label="Exigir troca no primeiro acesso"><span /></button>
                              </div>
                            </>
                          )}
                          <div className="toggle-box" style={{ marginTop: 14 }}>
                            <div><b>Usuário ativo</b>
                              <div className="ajuda">Desative para bloquear o acesso sem excluir a conta.</div></div>
                            <button className={acessoForm.ativo ? 'switch ligado' : 'switch'}
                              onClick={() => setAcessoForm({ ...acessoForm, ativo: !acessoForm.ativo })}
                              aria-label="Usuário ativo"><span /></button>
                          </div>
                          <div style={{ marginTop: 14, display: 'flex', gap: 10, alignItems: 'center' }}>
                            <button className="btn-salvar" onClick={salvarAcesso}>
                              {acesso ? 'Salvar acesso' : 'Criar usuário'}</button>
                            <span className="ajuda">Gerenciar todos em <Link to="/usuarios">Usuários</Link></span>
                          </div>
                        </>
                      )}
                    </>
                  )}
                  {subAbaFunc === 'historico' && (
                    <div className="grade-wrap">
                      <table className="grade">
                        <thead><tr><th>Data/hora</th><th>Ação</th><th>Detalhes</th></tr></thead>
                        <tbody>
                          {historico.map((h) => (
                            <tr key={h.id}>
                              <td>{new Date(h.criado_em).toLocaleString('pt-BR')}</td>
                              <td><span className="selo-tipo">{h.acao}</span></td>
                              <td>{h.detalhes ? JSON.stringify(h.detalhes).slice(0, 120) : '—'}</td>
                            </tr>
                          ))}
                          {historico.length === 0 &&
                            <tr><td colSpan={3} className="vazio">Sem alterações registradas para este cadastro.</td></tr>}
                        </tbody>
                      </table>
                    </div>
                  )}
                </>
              ) : abaTipo === 'atendido' ? (
                <>
                  <label style={{ display: 'grid', gap: 10, fontWeight: 600 }}>Tipos de suporte
                    <span className="chips">
                      {['Psicológico', 'Ocupacional', 'Alimentar', 'Farmacêutico'].map((t) => {
                        const ativo = atendido.suportes.includes(t);
                        return (
                          <button key={t} className={ativo ? 'chip ativo' : 'chip'}
                            onClick={() => setAtendido({ ...atendido,
                              suportes: ativo ? atendido.suportes.filter((x) => x !== t)
                                : [...atendido.suportes, t] })}>{ativo ? '✓ ' : '○ '}{t}</button>
                        );
                      })}
                    </span></label>
                  <div className="campos" style={{ gridTemplateColumns: '1fr' }}>
                    <label>Diagnóstico resumido
                      <textarea rows={4} value={atendido.diagnostico}
                        onChange={(e) => setAtendido({ ...atendido, diagnostico: e.target.value })} /></label>
                    <label>Responsável legal
                      <input value={atendido.responsavel} placeholder="Buscar pessoa cadastrada…"
                        list="resp-opcoes"
                        onChange={async (e) => {
                          const v = e.target.value;
                          setAtendido({ ...atendido, responsavel: v });
                          if (supabase && vinculo && v.trim().length >= 2) {
                            const { data } = await supabase.from('pessoas')
                              .select('id,nome').eq('empresa_id', vinculo.empresaId)
                              .ilike('nome', `%${v.trim()}%`).limit(8);
                            setBuscaResp(data ?? []);
                          }
                        }} /></label>
                    <datalist id="resp-opcoes">
                      {buscaResp.map((r) => <option key={r.id} value={r.nome} />)}
                    </datalist>
                  </div>
                </>
              ) : abaTipo === 'voluntario' ? (
                <>
                  <div className="campos" style={{ gridTemplateColumns: '1fr' }}>
                    <label>Área de atuação<input value={voluntario.area}
                      onChange={(e) => setVoluntario({ ...voluntario, area: e.target.value })} /></label>
                  </div>
                  <label style={{ display: 'grid', gap: 10, fontWeight: 600, marginTop: 14 }}>Disponibilidade
                    <span style={{ display: 'flex', gap: 16, flexWrap: 'wrap', fontWeight: 400 }}>
                      {['Seg','Ter','Qua','Qui','Sex','Sáb','Dom'].map((d) => (
                        <label key={d} style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                          <input type="checkbox" checked={voluntario.dias.includes(d)}
                            onChange={() => setVoluntario({ ...voluntario,
                              dias: voluntario.dias.includes(d)
                                ? voluntario.dias.filter((x) => x !== d)
                                : [...voluntario.dias, d] })} /> {d}</label>
                      ))}
                    </span>
                    <span style={{ display: 'flex', gap: 10, alignItems: 'center', fontWeight: 400 }}>
                      <input type="time" value={voluntario.de} style={{ width: 140 }}
                        onChange={(e) => setVoluntario({ ...voluntario, de: e.target.value })} />
                      até
                      <input type="time" value={voluntario.ate} style={{ width: 140 }}
                        onChange={(e) => setVoluntario({ ...voluntario, ate: e.target.value })} />
                    </span></label>
                </>
              ) : abaTipo === 'prestador_fornecedor' ? (
                <>
                  <span style={{ display: 'flex', gap: 20 }}>
                    {[['prestador', 'Prestador'], ['fornecedor', 'Fornecedor']].map(([k, v]) => (
                      <label key={k} style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                        <input type="radio" checked={prestador.tipo === k}
                          onChange={() => setPrestador({ ...prestador, tipo: k })} /> {v}</label>
                    ))}
                  </span>
                  <div className="campos" style={{ gridTemplateColumns: '1fr' }}>
                    <label>Especialidade<input value={prestador.especialidade}
                      onChange={(e) => setPrestador({ ...prestador, especialidade: e.target.value })} /></label>
                  </div>
                </>
              ) : (
                <p className="subtitulo">Detalhes de {ROTULO[abaTipo] ?? abaTipo} entram na paridade deste tipo.</p>
              )}
            </div>
          )}
        </div>
      )}
    </main>
  );
}
