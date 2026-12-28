// Assistir partidas do grupo, sem tela. O banco guarda um sinal por jogador em assistir/{grupo}/{pessoa} = { sala, em }, renovado
// enquanto a partida corre; sem renovação ela some da lista (a mesma ideia de chamadas.js). Só membros leem a lista.
// Quem assiste só lê, por pedidos curtos: não fica ligado ao banco, então não gasta as conexões de quem joga.
// Partida de maletas: a sala é "<sala>_m", como nos troféus e nos desafios (maletas-vivo.js).
// Plateia: quem assiste grava um código sorteado em plateia/{grupo}/{sala}, sem nome; os jogadores só contam quantos há.
// O código fica ligado à conta em plateia_chaves/{grupo}/{pessoa}, que só o dono lê, para ninguém contar em dobro.
(function (raiz) {
  "use strict";
  const no = typeof require === "function" && typeof module !== "undefined";
  const R = raiz.Regras || (no ? require("./regras.js") : null);
  const V = raiz.Vivo || (no ? require("./vivo.js") : null);
  const L = raiz.MaletasVivo || (no ? require("./maletas-vivo.js") : null);
  const C = raiz.Chamadas || (no ? require("./chamadas.js") : null);
  const { AGORA } = raiz.Banco || (no ? require("./banco.js") : {});
  const { novoId } = raiz.Rede || (no ? require("./rede.js") : {});
  const OLHO = 5000;

  const comecadas = (vivo) => {
    const rodadas = vivo.rodadas || [];
    let n = 0;
    while (n < V.RODADAS && rodadas[n] && Number.isFinite(rodadas[n].inicio)) n++;
    return n;
  };
  const nome = (j) => R.limparNome(j && j.nome, 24) || "Jogador";

  const nomesDe = (jogadores) => [nome(jogadores.a), nome(jogadores.b)];

  // Lê uma partida de maletas. A lista de jogadores dela é grande e não muda: depois da primeira vez, só pede as jogadas.
  function leitorDeMaletas(banco, sala) {
    let jogo = null;
    return async () => {
      const r = await banco.ler(`malas/${sala}/jogo${jogo ? "/passos" : ""}`);
      if (!r.ok) return r;
      if (jogo) return { ok: true, valor: { ...jogo, passos: r.valor } };
      if (L.conhecida(r.valor) && r.valor.jogadores.b) jogo = r.valor;
      return { ok: true, valor: jogo };
    };
  }

  function criar({ banco, pessoa, agora = () => Date.now() }) {
    const uid = () => (pessoa() || {}).uid || null;

    // Um pedido por vez: apagar logo depois de renovar não pode chegar antes.
    let fila = Promise.resolve();
    const emFila = (f) => (fila = fila.then(f, f));
    const gravar = (gid, valor) => { const u = uid(); return emFila(() => (u ? banco.gravar({ [`assistir/${gid}/${u}`]: valor }) : { ok: false, tentarDepois: false })); };
    const publicar = (gid, sala) => gravar(gid, { sala, em: AGORA });
    const retirar = (gid) => gravar(gid, null);

    // Partidas do grupo que dá para assistir agora, ou null sem internet. `fora`: a sala, ou as salas, em que esta pessoa joga.
    function leitor(gid, fora = null) {
      const fresco = C.criarVigia(), malas = new Map();
      async function verMaletas(sala) {
        if (!malas.has(sala)) malas.set(sala, leitorDeMaletas(banco, L.daChave(sala)));
        const r = await malas.get(sala)(), jogo = r.ok && r.valor;
        if (!jogo || jogo.grupo !== gid || L.acabou(jogo)) return null;
        return { sala, nomes: nomesDe(jogo.jogadores), rodada: Math.floor(L.passosDe(jogo).length / 5) + 1, disputa: R.disputaDe(jogo.disputa), maletas: true, criada: jogo.criada };
      }
      return async () => {
        const r = await banco.ler(`assistir/${gid}`);
        if (!r.ok) return r.tentarDepois ? null : [];
        const todos = Object.entries(r.valor || {}).filter(([u, s]) => s && R.ID.test(L.daChave(s.sala) || s.sala) && Number.isFinite(s.em) && fresco(`${u} ${s.sala}`, s.em, agora()));
        const minhas = new Set([].concat(fora, todos.filter(([u]) => u === uid()).map(([, s]) => s.sala)));
        const salas = [...new Set(todos.map(([, s]) => s.sala))].filter((s) => !minhas.has(s));
        const lidas = await Promise.all(salas.map(async (sala) => {
          if (L.daChave(sala)) return verMaletas(sala);
          const v = await banco.ler(`salas/${sala}/vivo`), vivo = v.ok && v.valor;
          if (!vivo || vivo.grupo !== gid || vivo.estado !== "jogando" || !vivo.jogadores) return null;
          return { sala, nomes: nomesDe(vivo.jogadores), rodada: comecadas(vivo), disputa: R.disputaDe(vivo.disputa), criada: vivo.criada };
        }));
        return lidas.filter(Boolean).sort((a, b) => a.criada - b.criada || (a.sala < b.sala ? -1 : 1)).map(({ criada, ...p }) => p);
      };
    }
    // Entrada de quem assiste na plateia. `marcar` a cada Chamadas.SINAL enquanto olha; sem isso ela deixa de contar.
    function presenca(gid, sala) {
      const u = uid(), minha = `plateia_chaves/${gid}/${u}`, chave = novoId(), sinalDe = (s, c) => `plateia/${gid}/${s}/${c}`;
      let dentro = false, saiu = false;
      return {
        marcar: () => emFila(async () => {
          if (!u || saiu) return;
          const sinal = { [sinalDe(sala, chave)]: AGORA };
          if (dentro && (await banco.gravar(sinal)).ok) return;
          const antes = await banco.ler(minha);
          if (!antes.ok) return;
          // O sinal que ficou de outra vez sai no mesmo pedido: o banco não aceita dois.
          const velho = antes.valor && antes.valor.chave !== chave ? { [sinalDe(antes.valor.sala, antes.valor.chave)]: null } : {};
          dentro = (await banco.gravar({ ...velho, [minha]: { sala, chave }, ...sinal })).ok;
        }),
        sair() {
          saiu = true;
          return emFila(async () => { if (dentro) { dentro = false; await banco.gravar({ [sinalDe(sala, chave)]: null, [minha]: null }); } });
        },
      };
    }

    // Quantas pessoas assistem, ou null sem resposta. Só quem joga pode perguntar.
    function quantos(gid, sala) {
      const fresco = C.criarVigia();
      return async () => {
        const r = await banco.ler(`plateia/${gid}/${sala}`);
        return r.ok ? Object.entries(r.valor || {}).filter(([c, em]) => Number.isFinite(em) && fresco(c, em, agora())).length : null;
      };
    }
    // No fim, quem jogou apaga o que sobrou de quem fechou o aparelho.
    const limpar = (gid, sala) => emFila(() => banco.gravar({ [`plateia/${gid}/${sala}`]: null }));

    return { publicar, retirar, leitor, presenca, quantos, limpar };
  }

  // O jogador avisa o grupo enquanto a partida corre. Pode chamar a toda hora: ele mesmo espaça as gravações.
  function sinalizar(lista, sala, relogio = () => Date.now()) {
    let gid = null, ultimo = -Infinity;
    const parar = () => { if (gid) lista.retirar(gid); gid = null; ultimo = -Infinity; };
    return {
      parar,
      olhar(vivo, visivel = true) {
        if (!vivo || !vivo.grupo) return;
        if (vivo.estado !== "jogando") return parar();
        if (!visivel || relogio() - ultimo < C.SINAL) return;
        gid = vivo.grupo;
        ultimo = relogio();
        lista.publicar(gid, sala);
      },
    };
  }

  // O jogador conta quem assiste enquanto a partida corre. Como `sinalizar`, pode chamar a toda hora.
  function contar(lista, sala, mostrar, relogio = () => Date.now()) {
    let gid = null, perguntar = null, ultimo = -Infinity;
    const parar = () => { gid = null; ultimo = -Infinity; mostrar(0); };
    return {
      parar,
      olhar(vivo, visivel = true) {
        if (!vivo || !vivo.grupo) return;
        if (vivo.estado !== "jogando") {
          if (!gid) return;
          if (vivo.estado === "fim") lista.limpar(gid, sala);
          return parar();
        }
        if (!visivel || relogio() - ultimo < OLHO) return;
        gid = vivo.grupo;
        ultimo = relogio();
        perguntar ||= lista.quantos(gid, sala);
        // A resposta que chega depois do fim não traz o olho de volta.
        perguntar().then((n) => { if (gid && n !== null) mostrar(n); });
      },
    };
  }

  // A partida vista por quem assiste. Cada chamada devolve o que já se pode mostrar. `cliente`: o de vivo.js.
  function plateia(cliente, sala) {
    const segredos = {}, lances = {}, trava = {};
    return async () => {
      const lido = await cliente.lerVivo(sala), vivo = lido.ok && lido.valor;
      if (!vivo || !vivo.jogadores) return { ok: false, rede: Boolean(!lido.ok && lido.tentarDepois) };
      const n = comecadas(vivo);
      await Promise.all(Array.from({ length: n }, async (_, i) => {
        if (!segredos[i]) {
          const s = await cliente.lerSegredos(sala, i);
          if (s.ok && s.valor && s.valor.a && s.valor.b) segredos[i] = s.valor;
        }
        // Só pede as respostas quando o banco já as libera para o rival, sem depender do relógio deste aparelho.
        const pronto = vivo.rodadas[i].pronto || {};
        if (!lances[i] && (vivo.estado === "fim" || i < n - 1 || (pronto.a && pronto.b))) {
          const r = await cliente.lerRevelacao(sala, i);
          if (r.ok) { lances[i] = r.lances; trava[i] = r.trava; }
        }
      }));
      const ids = n ? V.sorteiosAte(segredos, n - 1, { pacote: vivo.pacote, clube: Boolean(vivo.clube) }) : [];
      return { ok: true, vivo, rodadas: n, ids: ids || [], lances, trava };
    };
  }

  // O mesmo para as maletas: a partida refeita com as jogadas até aqui, com "a" sendo quem criou a sala.
  // O banco só mostra o que há numa maleta depois que ela é aberta, então ninguém assistindo sabe mais do que quem joga.
  function plateiaDeMaletas({ banco, rede }, sala) {
    const ler = leitorDeMaletas(banco, sala), segredos = {};
    return async () => {
      const lido = await ler(), jogo = lido.ok && lido.valor;
      if (!jogo) return { ok: false, rede: Boolean(!lido.ok && lido.tentarDepois) };
      const passos = L.passosDe(jogo), precisa = (n) => n % 5 > 0 && (passos[n].v >= 0 || n % 5 === 4) && !segredos[n];
      await Promise.all(passos.map(async (_, n) => { if (precisa(n)) segredos[n] = await rede.lerSegredos(sala, n); }));
      // Faltou algum: mostra até a jogada anterior e completa na próxima vez.
      const falta = passos.findIndex((_, n) => precisa(n)), feitas = falta < 0 ? passos.length : falta;
      const m = L.montar(sala, jogo, segredos, "a", feitas);
      return m ? { ok: true, jogo, m, feitas, fim: feitas === L.JOGADAS } : { ok: false, rede: false };
    };
  }

  const api = { criar, sinalizar, contar, plateia, plateiaDeMaletas, OLHO };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else raiz.Assistir = api;
})(typeof window !== "undefined" ? window : globalThis);
