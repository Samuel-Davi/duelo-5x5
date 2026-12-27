// Retrospecto entre dois jogadores, calculado a partir do histórico guardado neste navegador.
// Registro: { duelo, resposta, papel, rival, nome, t, v, p: [meus, dele], d: "ab-ab", m: disputa, só quando não é a força }
//   v e cada letra de d dizem quem venceu: "a" = eu, "b" = o rival, "-" = ninguém. d segue a ordem de Regras.FORMACAO.
(function (raiz) {
  "use strict";
  const R = raiz.Regras || (typeof require === "function" ? require("./regras.js") : null);
  const LIMITE = 1000;
  const chave = (e) => `${e.duelo}:${e.resposta}`;

  const modo = (m) => (R.disputaDe(m) === "forca" ? {} : { m });

  function valido(e) {
    return Boolean(e) && [e.duelo, e.resposta, e.rival].every((x) => R.ID.test(x)) && typeof e.nome === "string" && Number.isFinite(e.t)
      && /^[ab-]$/.test(e.v) && /^[ab-]{5}$/.test(e.d) && Array.isArray(e.p) && e.p.length === 2 && e.p.every(Number.isInteger)
      && (e.m === undefined || (e.m !== "forca" && R.disputaDe(e.m) === e.m));
  }
  const limpar = (lista) => (Array.isArray(lista) ? lista.filter(valido) : []);

  const placarDe = (r) => ({ v: r.vencedor || "-", p: [r.placar.a, r.placar.b], d: r.duelos.map((x) => x.vence || "-").join("") });

  // As notas da base podem mudar depois do duelo. Devolve o registro da época se hoje ele daria outro placar.
  function mudou(lista, { duelo, resposta, eu, rival, disputa }) {
    const e = limpar(lista).find((x) => x.duelo === duelo && x.resposta === resposta);
    if (!e) return null;
    const hoje = placarDe(R.comparar(eu, rival, disputa));
    return hoje.v === e.v && hoje.p.join() === e.p.join() ? null : e;
  }

  // Devolve o histórico com o duelo incluído. O mesmo duelo nunca conta duas vezes.
  // `vencedor` só vem quando não é o do placar: na partida ao vivo, quem sumiu perde.
  function incluir(lista, { duelo, resposta, papel, eu, rival, disputa, meuId, agora, vencedor }) {
    const antes = limpar(lista);
    if (!R.ID.test(rival.id) || rival.id === meuId) return antes;
    const e = { duelo, resposta, papel, rival: rival.id, nome: rival.nome, t: agora, ...placarDe(R.comparar(eu, rival, disputa)), ...(vencedor ? { v: vencedor } : {}), ...modo(disputa) };
    if (!valido(e) || antes.some((x) => chave(x) === chave(e))) return antes;
    return [...antes, e].slice(-LIMITE);
  }

  function resumir(lista, rival) {
    const jogos = limpar(lista).filter((e) => e.rival === rival).sort((x, y) => y.t - x.t);
    if (!jogos.length) return null;
    const conta = (q) => jogos.filter((e) => e.v === q).length;
    let seguidas = 0;
    while (seguidas < jogos.length && jogos[seguidas].v === jogos[0].v) seguidas++;
    const vagas = [...new Set(R.FORMACAO)].map((vaga) => {
      const soma = (q) => jogos.reduce((t, e) => t + R.FORMACAO.filter((v, i) => v === vaga && e.d[i] === q).length, 0);
      return { vaga, eu: soma("a"), ele: soma("b") };
    });
    return { rival, nome: jogos[0].nome, eu: conta("a"), ele: conta("b"), empates: conta("-"), jogos, vagas, sequencia: { quem: jogos[0].v, vezes: seguidas } };
  }

  // Um resumo por adversário, do confronto mais recente para o mais antigo.
  function rivais(lista) {
    return [...new Set(limpar(lista).map((e) => e.rival))].map((id) => resumir(lista, id)).sort((x, y) => y.jogos[0].t - x.jogos[0].t);
  }

  // ---------- Conta ----------
  // No banco, cada duelo é um texto JSON em historico/{uid}/{duelo}_{resposta}.
  const chaveNoBanco = (e) => `${e.duelo}_${e.resposta}`;
  const enxuto = ({ duelo, resposta, papel, rival, nome, t, v, p, d, m }) => ({ duelo, resposta, papel, rival, nome: R.limparNome(nome) || "Rival", t, v, p, d, ...modo(m) });
  function lerDoBanco(chave, texto) {
    try {
      const e = JSON.parse(texto);
      const ok = valido(e) && [e.duelo, e.resposta, e.rival, e.v, e.d].every((x) => typeof x === "string") && /^[ab]$/.test(e.papel) && chaveNoBanco(e) === chave;
      return ok ? enxuto(e) : null;
    } catch { return null; }
  }
  // Une o histórico do aparelho com o da conta. No mesmo duelo vale o que já está no banco.
  // `enviar` traz só o que falta lá: { "duelo_resposta": texto }.
  function juntar(local, remoto) {
    const todos = new Map(), enviar = {};
    for (const [chave, texto] of Object.entries(remoto && typeof remoto === "object" ? remoto : {})) {
      const e = lerDoBanco(chave, texto);
      if (e) todos.set(chave, e);
    }
    for (const x of limpar(local)) {
      const e = enxuto(x), chave = chaveNoBanco(e), texto = JSON.stringify(e);
      // Só entra o que o banco devolveria igual e as regras aceitam; o resto fica só no aparelho.
      if (!todos.has(chave) && texto.length <= 400 && lerDoBanco(chave, texto)) enviar[chave] = texto;
      if (!todos.has(chave)) todos.set(chave, e);
    }
    return { lista: [...todos.values()].sort((a, b) => a.t - b.t || (chaveNoBanco(a) < chaveNoBanco(b) ? -1 : 1)).slice(-LIMITE), enviar };
  }

  const api = { incluir, mudou, resumir, rivais, limpar, juntar };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else raiz.Confronto = api;
})(typeof window !== "undefined" ? window : globalThis);
