// Grupos, ranking geral e envio do desafio do dia. O que cada um pode ler e gravar está em banco.regras.json.
// Tudo aqui ou dá certo ou lança um erro com `motivo` e `message` pronta para a tela.
(function (raiz) {
  "use strict";
  const no = typeof require === "function" && typeof module !== "undefined";
  const R = raiz.Regras || (no ? require("./regras.js") : null);
  const { novoId } = raiz.Rede || (no ? require("./rede.js") : {});
  const { AGORA } = raiz.Banco || (no ? require("./banco.js") : {});
  const { semana } = raiz.Dia || (no ? require("./dia.js") : {});
  const GERAL = "geral", PESSOAS = 50, GRUPOS = 10, NO_GERAL = 200;

  const TEXTOS = {
    rede: "Não deu certo agora. Confira a internet e tente de novo.",
    fora: "Você não faz mais parte deste grupo.",
    convite: "Este convite não vale mais. Peça um novo a quem mandou.",
    cheio: `Este grupo já tem ${PESSOAS} pessoas.`,
    muitos: `Você já está em ${GRUPOS} grupos. Saia de um para entrar em outro.`,
    nome: "Escolha um nome para o grupo.",
    dono: "Só quem é dono do grupo pode fazer isso.",
    donoSai: "Passe o grupo para alguém, ou apague o grupo, antes de sair.",
    jogou: "Você já começou o desafio de hoje em outro aparelho. Ele vale uma vez por dia.",
    relogio: "A data ou a hora deste aparelho parece errada. Acerte e tente de novo.",
    geral: "Não foi possível entrar no ranking geral.",
    times: "Os times de hoje aparecem depois que você envia o seu.",
  };
  const erro = (motivo) => Object.assign(new Error(TEXTOS[motivo]), { motivo });
  const certo = (r, recusado) => { if (!r.ok) throw erro(r.tentarDepois ? "rede" : recusado); return r.valor; };

  // pessoa() -> { uid, nome } de quem entrou na conta, ou null.
  function criar(banco, pessoa) {
    const eu = () => { const p = pessoa(); if (!p) throw erro("rede"); return p; };
    const entrada = (p, gid, convite) => ({ [`membros/${gid}/${p.uid}`]: { nome: p.nome, em: AGORA, ...(convite ? { convite } : {}) }, [`meus_grupos/${p.uid}/${gid}`]: "dentro" });
    const fora = (uid, gid) => ({ [`membros/${gid}/${uid}`]: null, [`meus_grupos/${uid}/${gid}`]: "saiu" });
    // Quem sai leva junto o desafio que deixou aberto, o sinal de partida em andamento e o que o liga à plateia.
    const saida = (uid, gid) => ({ ...fora(uid, gid), [`chamadas/${gid}/${uid}`]: null, [`assistir/${gid}/${uid}`]: null, [`plateia_chaves/${gid}/${uid}`]: null });

    // Códigos dos grupos em que a pessoa está, com "geral" se participa do ranking geral.
    async function codigos() {
      const v = certo(await banco.ler(`meus_grupos/${eu().uid}`), "rede") || {};
      return Object.keys(v).filter((g) => v[g] === "dentro");
    }
    const lerGrupo = async (gid) => {
      const g = certo(await banco.ler(`grupos/${gid}`), "fora");
      if (!g) throw erro("fora");
      return { gid, nome: R.limparNome(g.nome, 30) || "Grupo", dono: g.dono, convite: g.convite };
    };
    const lerMembros = async (gid) => certo(await banco.ler(`membros/${gid}`, gid === GERAL ? { orderBy: "$key", limitToFirst: NO_GERAL } : {}), "fora") || {};

    async function meus() {
      const todos = await codigos();
      const lidos = await Promise.all(todos.filter((g) => g !== GERAL).map((g) => lerGrupo(g).catch((e) => { if (e.motivo === "fora") return null; throw e; })));
      return { geral: todos.includes(GERAL), grupos: lidos.filter(Boolean).sort((a, b) => a.nome.localeCompare(b.nome)) };
    }
    const cabeMais = async () => { const c = (await codigos()).filter((g) => g !== GERAL); if (c.length >= GRUPOS) throw erro("muitos"); };

    async function criarGrupo(nome) {
      const p = eu(), limpo = R.limparNome(nome, 30);
      if (!limpo) throw erro("nome");
      await cabeMais();
      const gid = novoId(), convite = novoId();
      certo(await banco.gravar({ [`grupos/${gid}`]: { nome: limpo, dono: p.uid, em: AGORA, convite }, [`convites/${convite}`]: gid, ...entrada(p, gid, convite) }), "rede");
      return gid;
    }
    async function entrar(convite) {
      const p = eu();
      if (!R.ID.test(convite)) throw erro("convite");
      const gid = certo(await banco.ler(`convites/${convite}`), "convite");
      if (!gid) throw erro("convite");
      if ((await codigos()).includes(gid)) return gid;
      await cabeMais();
      certo(await banco.gravar(entrada(p, gid, convite)), "convite");
      // As regras não contam pessoas, e só quem está dentro vê a lista: confere logo depois de entrar.
      const ordem = Object.entries(await lerMembros(gid)).sort(([a, x], [b, y]) => x.em - y.em || (a < b ? -1 : 1)).map(([uid]) => uid);
      if (ordem.indexOf(p.uid) >= PESSOAS) { await sair(gid); throw erro("cheio"); }
      return gid;
    }
    const entrarNoGeral = async () => { certo(await banco.gravar(entrada(eu(), GERAL)), "geral"); };
    async function sair(gid) {
      const uid = eu().uid;
      // Se ficou um sinal de plateia, ele vai no mesmo pedido.
      const r = await banco.ler(`plateia_chaves/${gid}/${uid}`), p = r.ok && r.valor;
      // A torcida que estava com o jogador acompanhado também sai.
      const resto = p ? { [`plateia/${gid}/${p.sala}/${p.chave}`]: null, ...(p.j ? { [`torcida/${p.j}/${uid}`]: null } : {}) } : {};
      certo(await banco.gravar({ ...saida(uid, gid), ...resto }), "donoSai");
    }

    const novoConvite = (g) => { const convite = novoId(); return { [`grupos/${g.gid}/convite`]: convite, [`convites/${convite}`]: g.gid, [`convites/${g.convite}`]: null }; };
    async function trocarConvite(gid) { certo(await banco.gravar(novoConvite(await lerGrupo(gid))), "dono"); }
    // Quem sai removido ainda conhece o convite, por isso ele muda junto.
    async function remover(gid, uid) { certo(await banco.gravar({ ...saida(uid, gid), ...novoConvite(await lerGrupo(gid)) }), "dono"); }
    async function passar(gid, uid) { certo(await banco.gravar({ [`grupos/${gid}/dono`]: uid }), "dono"); }
    async function apagar(gid) {
      // Se alguém entrar entre a leitura e o pedido, o banco recusa: lê de novo uma vez.
      for (let vez = 0; ; vez++) {
        const [g, membros] = await Promise.all([lerGrupo(gid), lerMembros(gid)]);
        const r = await banco.gravar({ [`grupos/${gid}`]: null, [`convites/${g.convite}`]: null, [`placar/${gid}`]: null, [`times/${gid}`]: null, [`trofeus/${gid}`]: null, [`chamadas/${gid}`]: null, [`assistir/${gid}`]: null, [`plateia/${gid}`]: null, [`plateia_chaves/${gid}`]: null, ...Object.assign({}, ...Object.keys(membros).map((uid) => fora(uid, gid))) });
        if (r.ok) return;
        if (r.tentarDepois || vez) certo(r, "dono");
      }
    }

    // Tudo o que a tela do grupo mostra em uma semana.
    async function abrir(gid, qualSemana) {
      const consulta = gid === GERAL ? { orderBy: "$key", limitToFirst: NO_GERAL } : {};
      const [g, membros, placar] = await Promise.all([gid === GERAL ? { gid, nome: "Ranking geral", dono: null, convite: null } : lerGrupo(gid), lerMembros(gid),
        banco.ler(`placar/${gid}/${qualSemana}`, consulta).then((r) => certo(r, "fora") || {})]);
      return { ...g, membros, placar };
    }
    async function times(gid, dia) {
      const r = await banco.ler(`times/${gid}/${dia}`);
      // O banco recusa igual quem ainda não jogou e quem foi tirado do grupo.
      const fora = !r.ok && !r.tentarDepois && !(await codigos()).includes(gid);
      return certo(r, fora ? "fora" : "times") || {};
    }

    // Marca o início antes do primeiro sorteio aparecer. Devolve os grupos que vão receber o resultado.
    // `jaTentei`: este aparelho pediu antes e não soube a resposta. Então o início que está no banco é dele.
    async function comecarDia(dia, jaTentei = false) {
      const { uid } = eu(), grupos = await codigos();
      const r = await banco.gravar({ [`diario/${uid}/${dia}`]: AGORA });
      if (r.ok) return grupos;
      if (r.tentarDepois) throw erro("rede");
      if (!certo(await banco.ler(`diario/${uid}/${dia}`), "rede")) throw erro("relogio");
      if (jaTentei) return grupos;
      throw erro("jogou");
    }
    // Vale o dia em que a partida começou, mesmo que o envio seja depois. Devolve em quantos grupos entrou.
    async function enviarDia({ dia, codigo, f, t, grupos }) {
      const { uid } = eu(), para = (g) => ({ [`placar/${g}/${semana(dia)}/${uid}/${dia}`]: { f, t }, [`times/${g}/${dia}/${uid}`]: codigo });
      if (!grupos.length) return 0;
      const juntos = await banco.gravar(Object.assign({}, ...grupos.map(para)));
      if (juntos.ok) return grupos.length;
      if (juntos.tentarDepois) throw erro("rede");
      // Um grupo recusou, por exemplo porque a pessoa saiu dele: os outros não podem perder o time.
      let entrou = 0;
      for (const g of grupos) {
        const r = await banco.gravar(para(g));
        if (r.ok) { entrou++; continue; }
        if (r.tentarDepois) throw erro("rede");
        // Já estava lá: a resposta de um envio anterior se perdeu no caminho.
        const la = await banco.ler(`placar/${g}/${semana(dia)}/${uid}/${dia}`);
        if (!la.ok && la.tentarDepois) throw erro("rede");
        if (la.ok && la.valor) entrou++;
      }
      return entrou;
    }
    async function renomear(nome) {
      const { uid } = eu(), grupos = await codigos(), para = (g) => [`membros/${g}/${uid}/nome`, nome];
      if (!grupos.length) return;
      const r = await banco.gravar(Object.fromEntries(grupos.map(para)));
      if (r.ok) return;
      if (r.tentarDepois) throw erro("rede");
      // Um grupo recusou, por exemplo o geral para quem está bloqueado: os outros recebem o nome mesmo assim.
      for (const g of grupos) if ((await banco.gravar(Object.fromEntries([para(g)]))).tentarDepois) throw erro("rede");
    }
    return { meus, criarGrupo, entrar, entrarNoGeral, sair, remover, trocarConvite, passar, apagar, abrir, times, comecarDia, enviarDia, renomear };
  }

  const api = { criar, GERAL, PESSOAS, GRUPOS, NO_GERAL, TEXTOS };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else raiz.Grupos = api;
})(typeof window !== "undefined" ? window : globalThis);
