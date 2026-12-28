// A vitrine: a cópia, no banco, do que já aconteceu numa partida contra robô ou computador, para os grupos assistirem.
// Só sai do aparelho o que o jogador já viu: nunca um sorteio por vir, a reserva, o time do robô antes do fim,
// uma maleta fechada ou o que está sendo digitado. Sem tela. O banco é o de banco.js.
(function (raiz) {
  "use strict";
  const no = typeof require === "function" && typeof module !== "undefined";
  const R = raiz.Regras || (no ? require("./regras.js") : null);
  const { AGORA } = raiz.Banco || (no ? require("./banco.js") : {});

  // No aviso do grupo, a partida de vitrine é o código com "_s" no fim.
  const chave = (cod) => `${cod}_s`;
  const daChave = (sala) => (typeof sala === "string" && sala.endsWith("_s") ? sala.slice(0, -2) : null);

  const item = ({ v, s, n, x }) => ({ v, s, n, ...(x ? { x: 1 } : {}) });

  // Anota em `P.historico` como a rodada atual do jogo de nomes terminou.
  function anotar(P, escolhido) {
    P.historico ||= [];
    const a = escolhido ? (({ v, n, x }) => ({ v, n, ...(x ? { x: 1 } : {}) }))(escolhido) : { m: P.passou ? "passou" : "tempo" };
    P.historico[P.rodada] = { s: P.atual, ...(P.trocouEm === P.rodada ? { trocou: true } : {}), a };
  }

  // O que se pode mostrar de um jogo de nomes, ou null se esta partida não vai para a vitrine.
  // `fim`: "acabou" (leva os dois times), "semTimes" (acabou sem o jogador ter visto o resultado) ou "saiu".
  function deNomes(P, { nome, fim = null }) {
    if (!P || !P.vitrine || !P.rival || (P.modo !== "pc" && P.modo !== "comp")) return null;
    const rodadas = {};
    (P.historico || []).forEach((r, i) => { if (r) rodadas[i] = r; });
    // O sorteio da vez só entra depois de aparecer na tela.
    if (P.fase === "jogando") rodadas[P.rodada] = { s: P.atual, ...(P.trocouEm === P.rodada ? { trocou: true } : {}) };
    const primeiro = R.sorteioDe(P.ids[0]);
    const estado = {
      tipo: "nomes", criada: P.criada, nome,
      rival: { nome: P.modo === "comp" ? P.rival.nome : "Computador", robo: true, ...(P.nivel === undefined ? {} : { nivel: P.nivel }) },
      disputa: R.disputaDe(P.disputa), ...(P.modo === "comp" ? { comp: P.treino ? "treino" : "vale" } : {}),
      pacote: P.pacote || (primeiro && primeiro.pacote) || "TODOS", clube: R.soClube(P.ids), rodadas,
    };
    if (fim) estado.fim = fim === "saiu" ? "saiu" : "acabou";
    if (fim === "acabou") {
      estado.times = {
        a: { t: Math.round(P.tempo), j: P.time.map(item) },
        b: { t: Math.round(P.rival.tempo), j: P.rival.time.map(item) },
      };
    }
    return estado;
  }

  // Uma partida de maletas contra o computador. `m.reveladas`: em quantas rodadas as cinco maletas já apareceram na tela.
  // Fora delas, só as que alguém abriu.
  function deMaletas(m, { nome, fim = null }) {
    if (!m || !m.vitrine || !m.aberta) return null;
    const maletas = {};
    const rodadas = m.rodadas.map((r, i) => {
      if (r.vaga !== null) {
        const abertas = i < (m.reveladas || 0) ? m.maletas[r.vaga].map((_, k) => k) : [...r.a, ...r.b];
        maletas[r.vaga] = Object.fromEntries(abertas.map((k) => [k, m.maletas[r.vaga][k]]));
      }
      return { ...(r.vaga === null ? {} : { vaga: r.vaga }), a: r.a, b: r.b, ok: r.ok };
    });
    return {
      tipo: "maletas", criada: m.criada, nome, rival: { nome: "Computador", robo: true, nivel: m.nivel },
      disputa: R.disputaDe(m.disputa), tema: m.tema, primeiro: m.primeiro, rodadas, maletas,
      ...(fim ? { fim: fim === "saiu" ? "saiu" : "acabou" } : {}),
    };
  }

  // O banco devolve listas sem as partes vazias, e às vezes como objeto: aqui voltam a ser listas inteiras.
  const lista = (v) => {
    const fim = Math.max(-1, ...Object.keys(v || {}).map(Number).filter((n) => Number.isInteger(n) && n >= 0 && n < R.RODADAS));
    return Array.from({ length: fim + 1 }, (_, i) => v[i] ?? null);
  };
  function arrumar(e) {
    if (!e || (e.tipo !== "nomes" && e.tipo !== "maletas") || !e.rival) return null;
    const limpo = { ...e, rodadas: lista(e.rodadas) };
    // As maletas voltam ao formato de maletas.js: cinco por vaga, vazias as fechadas.
    if (e.tipo === "maletas") {
      const cinco = (v) => Array.from({ length: R.RODADAS }, (_, i) => (v || {})[i]);
      limpo.rodadas = limpo.rodadas.map((r) => ({ vaga: Number.isInteger(r && r.vaga) ? r.vaga : null, a: Object.values((r && r.a) || {}), b: Object.values((r && r.b) || {}),
        ok: { a: Boolean(r && r.ok && r.ok.a), b: Boolean(r && r.ok && r.ok.b) } }));
      limpo.maletas = cinco(e.maletas).map((l) => cinco(l).map((x) => (x ? [x[0], x[1]] : null)));
    }
    if (e.times) limpo.times = Object.fromEntries(["a", "b"].map((q) => [q, { t: (e.times[q] || {}).t || 0, j: lista((e.times[q] || {}).j).filter(Boolean) }]));
    return limpo;
  }

  // Grava a vitrine: um pedido por vez, e dos que esperam só o mais novo. O jogo nunca espera.
  // `pode()`: se vale transmitir agora (conta, termos, grupo). Sem isso, ou sem internet, o último fica para `insistir`.
  function criar({ banco, pessoa, pode = async () => true }) {
    const gravadas = new Set();
    let pendente = null, ocupado = false;
    async function rodar() {
      if (ocupado || !pendente) return;
      ocupado = true;
      const atual = pendente, p = pessoa();
      pendente = null;
      let guardar = true;
      try {
        if (p && (await pode())) {
          const r = await banco.gravar({ [`vitrine/${p.uid}`]: { [atual.cod]: { ...atual.estado, em: AGORA } } });
          if (r.ok) gravadas.add(atual.cod);
          guardar = !r.ok && r.tentarDepois;
        }
      } catch { /* sem internet: fica para depois */ }
      ocupado = false;
      if (pendente) rodar();
      else if (guardar) pendente = atual;
    }
    return {
      publicar(cod, estado) { pendente = { cod, estado }; rodar(); },
      insistir() { rodar(); },
      // Se alguma versão desta partida já está no banco: só então se avisa o grupo.
      confirmado: (cod) => gravadas.has(cod),
    };
  }

  const api = { chave, daChave, anotar, deNomes, deMaletas, arrumar, criar };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else raiz.Vitrine = api;
})(typeof window !== "undefined" ? window : globalThis);
