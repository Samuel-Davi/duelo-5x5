// Regras do modo Maletas, sem tela. "a" é quem joga neste aparelho, "b" é o computador.
(function (raiz) {
  "use strict";
  const R = raiz.Regras || (typeof require === "function" ? require("./regras.js") : null);
  // No navegador, temas.js cria a constante na página.
  const LISTA = typeof TEMAS !== "undefined" ? TEMAS : require("./temas.js").TEMAS;
  const VISITAS = typeof CONHECIDOS !== "undefined" ? CONHECIDOS : require("./conhecidos.js").CONHECIDOS;
  const POR_RODADA = 5;
  const outro = (q) => (q === "a" ? "b" : "a");

  // Nível de conhecimento: que parte da gente do tema pode sair nas maletas.
  const FAMAS = {
    famosos: { rotulo: "Famosos", texto: "Só os mais conhecidos" },
    todos: { rotulo: "Variados", texto: "Conhecidos e menos conhecidos" },
    raros: { rotulo: "Raros", texto: "Só os menos conhecidos" },
  };
  const famaDe = (f) => (typeof f === "string" && Object.hasOwn(FAMAS, f) ? f : "todos");
  const visitas = new Map(Object.entries(VISITAS).flatMap(([s, l]) => l.split(", ").map((x) => { const i = x.lastIndexOf(" "); return [`${s}|${x.slice(0, i)}`, Number(x.slice(i + 1))]; })));
  // Dois em cada cinco de cada posição, e nunca menos que MINIMO: sem folga, as maletas sairiam sempre iguais.
  // A ordem não pode depender do aparelho: ao vivo os dois montam as mesmas maletas.
  const PARTE = 0.4, MINIMO = { GOL: 6, DEF: 9, MEI: 16, ATA: 9 };
  // Quantos cada posição precisa ter: cinco maletas por vaga do time.
  const PRECISA = R.FORMACAO.reduce((o, v) => ({ ...o, [v]: (o[v] || 0) + POR_RODADA }), {});
  // Quem joga em duas posições pode ser gasto na outra. Com folga, cinco maletas nunca viram quatro, seja qual for o sorteio.
  function semFolga(gente) {
    const da = (v) => gente.filter((x) => x.j.vagas.includes(v));
    return Object.keys(PRECISA).filter((v) => da(v).length - Object.keys(PRECISA).reduce((n, u) => n + (u === v ? 0 : Math.min(PRECISA[u], da(v).filter((x) => x.j.vagas.includes(u)).length)), 0) < PRECISA[v]);
  }
  function recortar(gente, fama) {
    if (fama === "todos") return gente;
    const nome = (x) => `${x.s}|${x.n}`, conta = (x) => visitas.get(nome(x)) || 0, sinal = fama === "famosos" ? 1 : -1;
    const ordem = gente.slice().sort((x, y) => sinal * (conta(y) - conta(x)) || (nome(x) < nome(y) ? -1 : 1)), ficam = new Set();
    const da = (v) => ordem.filter((x) => x.j.vagas.includes(v));
    for (const v of Object.keys(MINIMO)) da(v).slice(0, Math.max(MINIMO[v], Math.ceil(da(v).length * PARTE))).forEach((x) => ficam.add(x));
    for (;;) {
      const mais = semFolga([...ficam]).map((v) => da(v).find((x) => !ficam.has(x))).filter(Boolean);
      if (!mais.length) return gente.filter((x) => ficam.has(x));
      ficam.add(mais[0]);
    }
  }

  // Cada tema com a sua gente: [{ s: clube, n: nome, j: ficha em Regras.clubes }].
  const inteiros = LISTA.map((t) => ({ id: t.id, titulo: t.titulo, gente: Object.entries(t.quem).flatMap(([s, nomes]) => nomes.split(", ").map((n) => {
    const j = R.clubes.get(s)?.jogadores.get(n);
    if (!j) throw new Error(`Tema ${t.id}: ${n} não está em ${s}`);
    return { s, n, j };
  })) }));
  // Um tema por nível: "messifamososb", "messitodosb" e "messirarosb". Assim a partida guarda tema e nível em um campo só.
  // A letra é a edição das listas. Ao vivo as maletas são refeitas a partir delas: mudou temas.js ou conhecidos.js, suba a letra,
  // senão uma partida já jogada apareceria com outros jogadores. As que valem troféus levam a própria lista (`elenco`)
  // e não dependem da letra: o vencedor delas não muda.
  const EDICAO = "b";
  const temas = new Map(inteiros.flatMap((t) => Object.keys(FAMAS).map((fama) => {
    const id = t.id + fama + EDICAO;
    return [id, { id, base: t.id, fama, titulo: t.titulo, gente: recortar(t.gente, fama) }];
  })));
  const antigo = (id) => { const e = /(?:famosos|todos|raros)([a-z])$/.exec(id); return !e || e[1] < EDICAO; };

  // A gente do tema em texto, para gravar na partida; e de volta. O texto vem do banco: null se não fizer sentido.
  const elenco = (id) => JSON.stringify(temas.get(id).gente.map(({ s, n, j }) => [s, n, j.vagas.join(" ")]));
  function lerElenco(texto) {
    try {
      return JSON.parse(texto).map(([s, n, v]) => {
        if (!R.clubes.has(s)) throw new Error(s);
        return { s, n: String(n), j: { vagas: v.split(" ") } };
      });
    } catch { return null; }
  }

  // Contra o computador os nomes ficam guardados na partida: uma de antes dos níveis pode seguir.
  const renovar = (id) => (temas.has(`${id}todos${EDICAO}`) ? `${id}todos${EDICAO}` : id);

  // `recentes`: temas que saíram há pouco, pela `base`.
  function sortearTema(rng = Math.random, recentes = [], fama = "todos") {
    const todos = [...temas.values()].filter((t) => t.fama === famaDe(fama)), novos = todos.filter((t) => !recentes.includes(t.base)), l = novos.length ? novos : todos;
    return l[Math.floor(rng() * l.length)].id;
  }

  // Cinco maletas para cada vaga do time, sem ninguém repetido na partida. Primeiro as vagas com menos gente.
  function encher(tema, rng, gente = temas.get(tema).gente) {
    const usados = new Set(), maletas = [], daVaga = (v) => gente.filter((x) => x.j.vagas.includes(v));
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
  const abertas = (r) => [...r.a, ...r.b];
  const vagasQueFaltam = (m) => R.FORMACAO.map((_, i) => i).filter((i) => !m.rodadas.some((r) => r.vaga === i));

  // De quem é a vez e o que falta fazer: vaga, abrir, decidir, mostrar (todas as maletas) ou fim.
  function vez(m) {
    const r = atual(m), c = comeca(m);
    if (r.vaga === null) return { quem: c, acao: "vaga" };
    // A troca vem depois que os dois abriram: cada um decide vendo a maleta do outro.
    for (const quem of [c, outro(c)]) if (!r[quem].length) return { quem, acao: "abrir" };
    for (const quem of [c, outro(c)]) if (!r.ok[quem]) return { quem, acao: "decidir" };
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
    const v = vez(m);
    if (v.acao !== "abrir" || v.quem !== q || !livre(m, k)) return false;
    atual(m)[q].push(k);
    return true;
  }
  // Uma troca por rodada: trocar já encerra a decisão.
  function trocar(m, q, k) {
    const v = vez(m);
    if (v.acao !== "decidir" || v.quem !== q || !livre(m, k)) return false;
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
  // Quanto a chance de vencer precisa subir para ele trocar.
  const EXIGE = { facil: null, normal: 0.25, dificil: 0 };
  function valeTrocar(m, q) {
    const exige = EXIGE[m.nivel], r = atual(m), melhor = R.DISPUTAS[m.disputa].melhor;
    if (!exige && exige !== 0) return false;
    const valor = (item) => R.ficha(item, m.disputa).valor * melhor, v = R.FORMACAO[r.vaga];
    const meu = jogador(m, r.vaga, r[q].at(-1)), dele = jogador(m, r.vaga, r[outro(q)].at(-1));
    const mundo = temas.get(m.tema).gente.filter((x) => x.j.vagas.includes(v) && ![meu.n, dele.n].includes(x.n)).map((x) => valor({ v, s: x.s, n: x.n }));
    // No difícil ele lembra que o rival, se ainda não decidiu, troca quando está perdendo.
    const aindaTroca = m.nivel === "dificil" && !r.ok[outro(q)], y = valor(dele);
    const chance = (x) => (x < y ? 0 : x === y ? 0.5 : aindaTroca ? mundo.filter((z) => z < x).length / mundo.length : 1);
    return mundo.reduce((t, x) => t + chance(x), 0) / mundo.length - chance(valor(meu)) > exige;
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

  const api = { POR_RODADA, FAMAS, famaDe, visitas, semFolga, temas, antigo, elenco, lerElenco, renovar, sortearTema, criar, rodada, encher, vez, comeca, vagasQueFaltam, escolherVaga, abrir, trocar, ficar, proxima, jogador, time, computador, valida };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else raiz.Maletas = api;
})(typeof window !== "undefined" ? window : globalThis);
