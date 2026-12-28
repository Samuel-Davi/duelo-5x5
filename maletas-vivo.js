// Lógica e rede das maletas ao vivo. Sem tela aqui: testável com `node --test`.
// A partida é uma lista de 25 jogadas, cinco por rodada, sempre nesta ordem:
//   0 quem começa escolhe a posição; 1 abre; 2 o outro abre; 3 quem começa decide; 4 o outro decide (v = -1 é ficar).
// Os tempos e a ordem precisam bater com `malas` em banco.regras.json.
(function (raiz) {
  "use strict";
  const no = typeof require === "function" && typeof module !== "undefined";
  const R = raiz.Regras || (no ? require("./regras.js") : null);
  const M = raiz.Maletas || (no ? require("./maletas.js") : null);
  const V = raiz.Vivo || (no ? require("./vivo.js") : null);
  const { novoId } = raiz.Rede || (no ? require("./rede.js") : {});
  const { AGORA } = raiz.Banco || (no ? require("./banco.js") : {});

  const JOGADAS = 25;
  // Quem joga vê TEMPO. Passado LIMITE, o banco deixa o rival jogar no lugar de quem sumiu.
  const TEMPO = { vaga: 38000, resto: 25000 }, LIMITE = { vaga: 45000, resto: 30000 };
  const ACOES = ["vaga", "abrir", "abrir", "decidir", "decidir"];
  const tipoDa = (n) => (n % 5 ? "resto" : "vaga");
  const outro = (q) => (q === "a" ? "b" : "a");
  const quemJoga = (primeiro, n) => ((Math.floor(n / 5) % 2 === 0) === [0, 1, 3].includes(n % 5) ? primeiro : outro(primeiro));
  const passosDe = (jogo) => (jogo && jogo.passos ? Object.values(jogo.passos).filter(Boolean) : []);
  const acabou = (jogo) => passosDe(jogo).length === JOGADAS;
  // Desde quando corre o tempo da próxima jogada.
  const desdeQuando = (jogo) => { const p = passosDe(jogo); return p.length ? p.at(-1).em : jogo.jogadores.b.em; };

  // Nos troféus e nos desafios do grupo, a sala de maletas é "<sala>_m": o nome diz onde procurar a partida,
  // e quem ainda usa o site antigo passa por cima.
  const chave = (sala) => `${sala}_m`;
  const daChave = (k) => (typeof k === "string" && k.endsWith("_m") ? k.slice(0, -2) : null);

  const sorte = (texto) => V.proximoNumero(V.sementeDe(texto));
  // Quem pode sair em cada posição: a gente do tema dividida sem repetir ninguém, igual nos dois aparelhos.
  function reservas(tema, sala, gente = M.temas.get(tema).gente) {
    let i = 0;
    const rng = () => sorte(`${sala}:${i++}`);
    const grupos = M.encher(tema, rng, gente), usados = new Set(grupos.flat().map((x) => x.join("|")));
    for (const { s, n, j } of gente) {
      const cabe = R.FORMACAO.map((_, k) => k).filter((k) => j.vagas.includes(R.FORMACAO[k]));
      if (!usados.has(`${s}|${n}`) && cabe.length) grupos[cabe[Math.floor(rng() * cabe.length)]].push([s, n]);
    }
    return grupos;
  }

  // Refaz a partida no formato de maletas.js, com "a" sendo sempre quem está neste aparelho.
  // O que há numa maleta sai dos segredos dos dois para aquela jogada, que o banco só mostra depois que ela é aberta.
  // Devolve null se falta algum segredo ou se alguma jogada não vale.
  function montar(sala, jogo, segredos, eu, ate = passosDe(jogo).length) {
    // Partida valendo troféus: a lista é a que está nela, não a deste aparelho.
    const gente = jogo.gente === undefined ? M.temas.get(jogo.tema).gente : M.lerElenco(jogo.gente);
    if (!gente) return null;
    const lado = (q) => (q === eu ? "a" : "b"), passos = passosDe(jogo), grupos = reservas(jogo.tema, sala, gente);
    const m = { tema: jogo.tema, disputa: R.disputaDe(jogo.disputa), nivel: null, primeiro: lado(jogo.primeiro), maletas: R.FORMACAO.map(() => Array(M.POR_RODADA).fill(null)), rodadas: [M.rodada()] };
    for (let n = 0; n < ate; n++) {
      const { v } = passos[n], q = lado(quemJoga(jogo.primeiro, n)), etapa = n % 5;
      if (!etapa) {
        if (n) M.proxima(m);
        if (!M.escolherVaga(m, q, v)) return null;
        continue;
      }
      const vaga = m.rodadas.at(-1).vaga, dentro = m.maletas[vaga], par = segredos[n];
      const por = (k) => {
        const livres = grupos[vaga].filter((x) => !dentro.includes(x));
        dentro[k] = livres[Math.floor(sorte(`${par.a}:${par.b}:${k}`) * livres.length)];
      };
      if ((v >= 0 || etapa === 4) && !par) return null;
      if (v >= 0) por(v);
      if (!(etapa < 3 ? M.abrir(m, q, v) : v < 0 ? M.ficar(m, q) : M.trocar(m, q, v))) return null;
      // Acabou a rodada: as que ninguém abriu também aparecem.
      if (etapa === 4) dentro.forEach((x, k) => { if (!x) por(k); });
    }
    return m;
  }

  // Vencedor de uma partida acabada, para os troféus: "a" (quem criou a sala), "b" ou "-". `segredos` como o banco guarda,
  // { a: { jogada: código }, b }. null se não dá para refazer: uma partida estragada não pode derrubar o ranking.
  function julgar(sala, jogo, segredos) {
    try {
      if (!acabou(jogo)) return null;
      const pares = Object.fromEntries(Array.from({ length: JOGADAS }, (_, n) => n).filter((n) => segredos.a[n] && segredos.b[n]).map((n) => [n, { a: segredos.a[n], b: segredos.b[n] }]));
      const m = montar(sala, jogo, pares, "a");
      if (!m) return null;
      const lado = (q) => ({ time: M.time(m, q), tempo: 0 });
      return R.comparar(lado("a"), lado("b"), m.disputa).vencedor || "-";
    } catch { return null; }
  }

  // A jogada de quem deixou o tempo acabar: fica com o que tem, ou uma escolha qualquer entre as que valem.
  function jogadaQualquer(m, n, rng = Math.random) {
    const um = (l) => l[Math.floor(rng() * l.length)], etapa = n % 5;
    if (etapa > 2) return -1;
    if (!etapa) return um(R.FORMACAO.map((_, i) => i).filter((i) => !m.rodadas.some((r) => r.vaga === i)));
    const r = m.rodadas.at(-1);
    return um(Array.from({ length: M.POR_RODADA }, (_, k) => k).filter((k) => ![...r.a, ...r.b].includes(k)));
  }

  // Serve para a tela? A sala vem do banco, mas pode ser de uma versão mais nova do jogo.
  const conhecida = (jogo) => Boolean(jogo && jogo.jogadores && jogo.jogadores.a && M.temas.has(jogo.tema) && R.disputaDe(jogo.disputa) === jogo.disputa);

  function criar({ banco, pessoa, vivo, gerarId = novoId }) {
    const eu = () => { const p = pessoa(); return p && p.uid ? p : null; };
    const falha = (r, motivo) => ({ ok: false, motivo: r.tentarDepois ? "rede" : motivo });
    // O que cada um grava ao chegar: quem é, os segredos das suas jogadas e a hora, que acerta o relógio.
    const chegada = (sala, lado, p) => ({
      [`malas/${sala}/donos/${lado}`]: p.uid,
      [`malas/${sala}/segredos/${lado}`]: Object.fromEntries(Array.from({ length: JOGADAS }, (_, n) => n).filter((n) => n % 5).map((n) => [n, gerarId()])),
      [`malas/${sala}/relogio/${lado}`]: AGORA,
      ...(R.ID.test(p.jogador) ? { [`malas/${sala}/ids/${lado}`]: p.jogador } : {}),
    });
    const ficha = (nome) => ({ nome: R.limparNome(nome, 24) || "Jogador", em: AGORA });

    async function criarSala({ tema, disputa, grupo = null, revanche = null, primeiro = Math.random() < 0.5 ? "a" : "b" }) {
      const p = eu();
      if (!p) return { ok: false, motivo: "login" };
      const sala = gerarId();
      const r = await vivo.gravarComRelogio({
        ...chegada(sala, "a", p),
        [`malas/${sala}/jogo`]: { criada: AGORA, tema, disputa, primeiro, jogadores: { a: ficha(p.nome) }, ...(grupo ? { grupo, gente: M.elenco(tema) } : {}) },
        ...(revanche ? { [`malas/${revanche.sala}/jogo/revanche`]: { sala, por: revanche.lado, em: AGORA } } : {}),
      }, `malas/${sala}/relogio/a`);
      return r.ok ? { ok: true, sala, lado: "a" } : falha(r, "recusado");
    }
    async function entrarSala(sala) {
      const p = eu();
      if (!p) return { ok: false, motivo: "login" };
      const j = await ler(sala);
      if (!j.ok) return falha(j, "cheia");
      // A lista que vale troféus vem de quem criou a sala: só entra se for a mesma deste aparelho.
      const { gente, tema } = j.valor || {};
      if (gente !== undefined && (!M.temas.has(tema) || gente !== M.elenco(tema))) return { ok: false, motivo: "versao" };
      const r = await vivo.gravarComRelogio({ ...chegada(sala, "b", p), [`malas/${sala}/jogo/jogadores/b`]: ficha(p.nome) }, `malas/${sala}/relogio/b`);
      return r.ok ? { ok: true, sala, lado: "b" } : falha(r, "cheia");
    }
    const ler = (sala) => banco.ler(`malas/${sala}/jogo`);
    async function identificarLado(sala) {
      const p = eu();
      if (!p) return { ok: true, lado: null };
      const [a, b] = await Promise.all(["a", "b"].map((q) => banco.ler(`malas/${sala}/donos/${q}`)));
      if (a.ok && a.valor === p.uid) return { ok: true, lado: "a" };
      if (b.ok && b.valor === p.uid) return { ok: true, lado: "b" };
      return a.tentarDepois || b.tentarDepois ? { ok: false, motivo: "rede" } : { ok: true, lado: null };
    }
    const acertarRelogio = (sala, lado) => vivo.gravarComRelogio({ [`malas/${sala}/relogio/${lado}`]: AGORA }, `malas/${sala}/relogio/${lado}`);
    // `por`: quem está gravando. Só é diferente de quem tem a vez quando o tempo dele acabou.
    async function jogar(sala, n, v, por) {
      const r = await banco.gravar({ [`malas/${sala}/jogo/passos/${n}`]: { n, v, por, em: AGORA } });
      return r.ok ? r : falha(r, "recusado");
    }
    async function lerSegredos(sala, n) {
      const [a, b] = await Promise.all(["a", "b"].map((q) => banco.ler(`malas/${sala}/segredos/${q}/${n}`)));
      return a.ok && b.ok && a.valor && b.valor ? { a: a.valor, b: b.valor } : null;
    }
    const lerIds = (sala) => banco.ler(`malas/${sala}/ids`);
    // Abre a revanche, ou entra na que o rival abriu. Se os dois pedirem juntos, caem na mesma sala.
    async function pedirRevanche(sala, lado, opcoes) {
      for (let vez = 0; vez < 2; vez++) {
        const j = await ler(sala);
        if (!j.ok || !j.valor) return { ok: false, motivo: "rede" };
        const { revanche } = j.valor;
        if (revanche && revanche.por === lado) return { ok: true, sala: revanche.sala, lado: "a" };
        if (revanche) {
          const e = await entrarSala(revanche.sala);
          if (e.ok || e.motivo !== "cheia") return e;
          const meu = await identificarLado(revanche.sala);
          return meu.lado ? { ok: true, sala: revanche.sala, lado: meu.lado } : { ok: false, motivo: "cheia" };
        }
        const c = await criarSala({ ...opcoes, revanche: { sala, lado } });
        if (c.ok || c.motivo !== "recusado") return c;
      }
      return { ok: false, motivo: "recusado" };
    }
    const acompanhar = (sala, aoMudar, aoErro) => vivo.acompanhar(sala, aoMudar, aoErro, `malas/${sala}/jogo`);
    return { criarSala, entrarSala, ler, identificarLado, acertarRelogio, jogar, lerSegredos, lerIds, pedirRevanche, acompanhar, agora: vivo.agoraServidor };
  }

  const api = { JOGADAS, TEMPO, LIMITE, ACOES, tipoDa, quemJoga, passosDe, acabou, desdeQuando, chave, daChave, reservas, montar, julgar, jogadaQualquer, conhecida, criar };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else raiz.MaletasVivo = api;
})(typeof window !== "undefined" ? window : globalThis);
