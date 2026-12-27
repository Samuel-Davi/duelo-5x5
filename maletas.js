// Regras do modo Maletas, sem tela. "a" é quem joga neste aparelho, "b" é o computador.
(function (raiz) {
  "use strict";
  const R = raiz.Regras || (typeof require === "function" ? require("./regras.js") : null);
  // No navegador, temas.js cria a constante na página.
  const LISTA = typeof TEMAS !== "undefined" ? TEMAS : require("./temas.js").TEMAS;
  const POR_RODADA = 5;
  const outro = (q) => (q === "a" ? "b" : "a");

  // Cada tema com a sua gente: [{ s: clube, n: nome, j: ficha em Regras.clubes }].
  const temas = new Map(LISTA.map((t) => [t.id, { id: t.id, titulo: t.titulo, gente: Object.entries(t.quem).flatMap(([s, nomes]) => nomes.split(", ").map((n) => {
    const j = R.clubes.get(s)?.jogadores.get(n);
    if (!j) throw new Error(`Tema ${t.id}: ${n} não está em ${s}`);
    return { s, n, j };
  })) }]));

  function sortearTema(rng = Math.random, recentes = []) {
    const ids = [...temas.keys()], novos = ids.filter((id) => !recentes.includes(id)), l = novos.length ? novos : ids;
    return l[Math.floor(rng() * l.length)];
  }

  // Cinco maletas para cada vaga do time, sem ninguém repetido na partida. Primeiro as vagas com menos gente.
  function encher(tema, rng) {
    const usados = new Set(), maletas = [], daVaga = (v) => temas.get(tema).gente.filter((x) => x.j.vagas.includes(v));
    for (const i of R.FORMACAO.map((_, k) => k).sort((x, y) => daVaga(R.FORMACAO[x]).length - daVaga(R.FORMACAO[y]).length)) {
      maletas[i] = R.embaralhar(daVaga(R.FORMACAO[i]).filter((x) => !usados.has(x)), rng).slice(0, POR_RODADA);
      maletas[i].forEach((x) => usados.add(x));
    }
    return maletas.map((l) => l.map(({ s, n }) => [s, n]));
  }

  // Rodada: { vaga: posição em FORMACAO ou null, a e b: maletas abertas em ordem (a última é a que vale), ok: quem já decidiu }
  const rodada = () => ({ vaga: null, a: [], b: [], ok: { a: false, b: false } });
  function criar({ tema, disputa, nivel, rng = Math.random }) {
    return { tema, disputa: R.disputaDe(disputa), nivel, primeiro: rng() < 0.5 ? "a" : "b", maletas: encher(tema, rng), rodadas: [rodada()] };
  }

  const atual = (m) => m.rodadas.at(-1);
  const comeca = (m, i = m.rodadas.length - 1) => (i % 2 ? outro(m.primeiro) : m.primeiro);
  const podeTrocar = (m, q) => !m.rodadas.some((r) => r[q].length > 1);
  const abertas = (r) => [...r.a, ...r.b];
  const vagasQueFaltam = (m) => R.FORMACAO.map((_, i) => i).filter((i) => !m.rodadas.some((r) => r.vaga === i));

  // De quem é a vez e o que falta fazer: vaga, abrir, decidir, mostrar (todas as maletas) ou fim.
  function vez(m) {
    const r = atual(m), c = comeca(m);
    if (r.vaga === null) return { quem: c, acao: "vaga" };
    for (const quem of [c, outro(c)]) {
      if (!r[quem].length) return { quem, acao: "abrir" };
      if (!r.ok[quem]) return { quem, acao: "decidir" };
    }
    return { quem: null, acao: m.rodadas.length < R.RODADAS ? "mostrar" : "fim" };
  }

  // Cada jogada confere a vez e devolve true se valeu.
  function escolherVaga(m, q, vaga) {
    const v = vez(m);
    if (v.acao !== "vaga" || v.quem !== q || !vagasQueFaltam(m).includes(vaga)) return false;
    atual(m).vaga = vaga;
    return true;
  }
  const livre = (m, k) => Number.isInteger(k) && k >= 0 && k < POR_RODADA && !abertas(atual(m)).includes(k);
  function abrir(m, q, k) {
    const v = vez(m), podia = podeTrocar(m, q);
    if (v.acao !== "abrir" || v.quem !== q || !livre(m, k)) return false;
    atual(m)[q].push(k);
    // Quem já usou a troca não tem o que decidir.
    if (!podia) atual(m).ok[q] = true;
    return true;
  }
  function trocar(m, q, k) {
    const v = vez(m);
    if (v.acao !== "decidir" || v.quem !== q || !podeTrocar(m, q) || !livre(m, k)) return false;
    atual(m)[q].push(k);
    atual(m).ok[q] = true;
    return true;
  }
  function ficar(m, q) {
    const v = vez(m);
    if (v.acao !== "decidir" || v.quem !== q) return false;
    return (atual(m).ok[q] = true);
  }
  function proxima(m) {
    if (vez(m).acao !== "mostrar") return false;
    m.rodadas.push(rodada());
    return true;
  }

  const jogador = (m, vaga, k) => { const [s, n] = m.maletas[vaga][k]; return { v: R.FORMACAO[vaga], s, n }; };
  // O time até aqui, no formato de Regras.comparar.
  const time = (m, q) => m.rodadas.filter((r) => r.vaga !== null && r[q].length).map((r) => jogador(m, r.vaga, r[q].at(-1)));

  // ---------- Computador ----------
  // Ele só usa o que uma pessoa saberia: quem já foi aberto e quem costuma aparecer no tema. Nunca olha uma maleta fechada.
  const EXIGE = { facil: null, normal: [0.45, 0.4, 0.3, 0.2, 0.05], dificil: [0.3, 0.25, 0.2, 0.12, 0] };
  function valeTrocar(m, q) {
    const exige = EXIGE[m.nivel], r = atual(m), melhor = R.DISPUTAS[m.disputa].melhor;
    if (!exige) return false;
    const valor = (item) => R.ficha(item, m.disputa).valor * melhor, v = R.FORMACAO[r.vaga];
    const mundo = temas.get(m.tema).gente.filter((x) => x.j.vagas.includes(v)).map((x) => valor({ v, s: x.s, n: x.n }));
    // Chance de vencer: contra a maleta já aberta do rival ou, se ele ainda não abriu, contra alguém do tema.
    const rivais = r[outro(q)].length ? [valor(jogador(m, r.vaga, r[outro(q)].at(-1)))] : mundo;
    const chance = (x) => rivais.reduce((t, y) => t + (x > y ? 1 : x === y ? 0.5 : 0), 0) / rivais.length;
    const agora = chance(valor(jogador(m, r.vaga, r[q].at(-1)))), trocando = mundo.reduce((t, x) => t + chance(x), 0) / mundo.length;
    return trocando - agora > exige[m.rodadas.length - 1];
  }
  // Faz a próxima jogada do computador. Devolve o nome dela, ou null se não é a vez dele.
  function computador(m, rng = Math.random) {
    const { quem, acao } = vez(m), um = (l) => l[Math.floor(rng() * l.length)];
    if (quem !== "b") return null;
    const fechadas = Array.from({ length: POR_RODADA }, (_, k) => k).filter((k) => livre(m, k));
    if (acao === "vaga") escolherVaga(m, "b", um(vagasQueFaltam(m)));
    else if (acao === "abrir") abrir(m, "b", um(fechadas));
    else if (m.nivel === "facil" ? rng() < 0.2 : valeTrocar(m, "b")) { trocar(m, "b", um(fechadas)); return "trocar"; }
    else { ficar(m, "b"); return "ficar"; }
    return acao;
  }

  // A partida guardada no aparelho pode ser de uma versão antiga ou ter sido mexida: só volta se fizer sentido.
  function valida(m) {
    try {
      if (!m || !temas.has(m.tema) || !Object.hasOwn(EXIGE, m.nivel) || R.disputaDe(m.disputa) !== m.disputa || !["a", "b"].includes(m.primeiro)) return false;
      if (m.maletas.length !== R.RODADAS || !m.maletas.every((l, i) => l.length === POR_RODADA && l.every(([s, n]) => R.clubes.get(s).jogadores.get(n).vagas.includes(R.FORMACAO[i])))) return false;
      const serve = (r) => (r.vaga === null || (Number.isInteger(r.vaga) && r.vaga >= 0 && r.vaga < R.RODADAS)) && new Set(abertas(r)).size === abertas(r).length && abertas(r).every((k) => Number.isInteger(k) && k >= 0 && k < POR_RODADA)
        && r.a.length < 3 && r.b.length < 3 && typeof r.ok.a === "boolean" && typeof r.ok.b === "boolean";
      const vagas = m.rodadas.map((r) => r.vaga);
      return m.rodadas.length >= 1 && m.rodadas.length <= R.RODADAS && m.rodadas.every(serve) && new Set(vagas).size === vagas.length && vagas.slice(0, -1).every((v) => v !== null);
    } catch { return false; }
  }

  const api = { POR_RODADA, temas, sortearTema, criar, vez, comeca, podeTrocar, vagasQueFaltam, escolherVaga, abrir, trocar, ficar, proxima, jogador, time, computador, valida };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else raiz.Maletas = api;
})(typeof window !== "undefined" ? window : globalThis);
