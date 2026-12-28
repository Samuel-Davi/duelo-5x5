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
  const Vit = raiz.Vitrine || (no ? require("./vitrine.js") : null);
  const { AGORA } = raiz.Banco || (no ? require("./banco.js") : {});
  const { novoId } = raiz.Rede || (no ? require("./rede.js") : {});
  const OLHO = 5000, NA_LISTA = 12, TERMOS = 7, NA_FILA = 3, DESCANSO = 5000, CHEGAR = 10000;
  // As quatro torcidas: o código que vai ao banco e a frase da tela. Sem texto livre.
  const TORCIDAS = { palmas: "Palmas", vai: "Vai!", golaco: "Golaço!", calma: "Calma" };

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

    // Partidas de quem é do grupo que dá para assistir agora, ou null sem internet. `fora`: a sala, ou as salas, em que esta pessoa joga.
    // `de`: quem do grupo avisou que joga ali, com o lado. No máximo 12, na ordem em que apareceram.
    function leitor(gid, fora = null) {
      const fresco = C.criarVigia(), malas = new Map(), chegada = new Map();
      let vistas = 0;
      async function verMaletas(sala) {
        if (!malas.has(sala)) malas.set(sala, leitorDeMaletas(banco, L.daChave(sala)));
        const r = await malas.get(sala)(), jogo = r.ok && r.valor;
        if (!jogo || !jogo.jogadores || !jogo.jogadores.b || L.acabou(jogo)) return null;
        return { nomes: nomesDe(jogo.jogadores), rodada: Math.floor(L.passosDe(jogo).length / 5) + 1, disputa: R.disputaDe(jogo.disputa), maletas: true, criada: jogo.criada };
      }
      // Contra robô ou computador: lê a vitrine de quem avisou.
      async function verVitrine(dono, cod) {
        const r = await banco.ler(`vitrine/${dono}/${cod}`), e = r.ok && Vit.arrumar(r.valor);
        if (!e || e.fim) return null;
        return { nomes: [nome({ nome: e.nome }), nome(e.rival)], rodada: Math.max(1, e.rodadas.length), disputa: R.disputaDe(e.disputa), criada: e.criada,
          ...(e.tipo === "maletas" ? { maletas: true } : {}), ...(e.comp === "vale" ? { comp: true } : {}), ...(e.comp === "treino" ? { treino: true } : {}) };
      }
      async function verSala(sala, dono) {
        if (Vit.daChave(sala)) return verVitrine(dono, Vit.daChave(sala));
        if (L.daChave(sala)) return verMaletas(sala);
        const v = await banco.ler(`salas/${sala}/vivo`), vivo = v.ok && v.valor;
        if (!vivo || vivo.estado !== "jogando" || !vivo.jogadores) return null;
        return { nomes: nomesDe(vivo.jogadores), rodada: comecadas(vivo), disputa: R.disputaDe(vivo.disputa), criada: vivo.criada, ...(vivo.comp ? { comp: true } : {}) };
      }
      return async () => {
        const r = await banco.ler(`assistir/${gid}`);
        if (!r.ok) return r.tentarDepois ? null : [];
        const todos = Object.entries(r.valor || {}).filter(([u, s]) => s && R.ID.test(L.daChave(s.sala) || Vit.daChave(s.sala) || s.sala) && Number.isFinite(s.em) && fresco(`${u} ${s.sala}`, s.em, agora()));
        const minhas = new Set([].concat(fora, todos.filter(([u]) => u === uid()).map(([, s]) => s.sala)));
        const salas = [...new Set(todos.map(([, s]) => s.sala))].filter((s) => !minhas.has(s));
        for (const sala of salas) if (!chegada.has(sala)) chegada.set(sala, vistas++);
        salas.sort((a, b) => chegada.get(a) - chegada.get(b));
        const lidas = await Promise.all(salas.map(async (sala) => {
          const avisaram = todos.filter(([, s]) => s.sala === sala), p = await verSala(sala, avisaram[0][0]);
          return p && { sala, ...p, de: avisaram.map(([u, s]) => ({ uid: u, ...(s.lado ? { lado: s.lado } : {}) })) };
        }));
        return lidas.filter(Boolean).slice(0, NA_LISTA).sort((a, b) => a.criada - b.criada || (a.sala < b.sala ? -1 : 1))
          .map(({ sala, nomes, rodada, disputa, de, criada, ...resto }) => ({ sala, nomes, rodada, disputa, de, ...resto }));
      };
    }
    // Entrada de quem assiste na plateia. `marcar` a cada Chamadas.SINAL enquanto olha; sem isso ela deixa de contar.
    // `j`: o jogador que esta pessoa acompanha. É o aviso dele no grupo que abre a partida para ela, e é para ele que ela torce.
    function presenca(gid, sala, j = null) {
      const u = uid(), minha = `plateia_chaves/${gid}/${u}`, chave = novoId(), sinalDe = (s, c) => `plateia/${gid}/${s}/${c}`;
      let dentro = false, saiu = false, alvo = j, meuNome = null, mandouEm = -Infinity;
      async function entrar() {
        if (!u || saiu) return;
        const sinal = { [sinalDe(sala, chave)]: AGORA };
        if (dentro && (await banco.gravar(sinal)).ok) return;
        const antes = await banco.ler(minha);
        if (!antes.ok) return;
        // O sinal que ficou de outra vez sai no mesmo pedido: o banco não aceita dois. A torcida para o jogador anterior também.
        const v = antes.valor, velho = v && v.chave !== chave ? { [sinalDe(v.sala, v.chave)]: null } : {};
        if (v && v.j && v.j !== alvo) velho[`torcida/${v.j}/${u}`] = null;
        dentro = (await banco.gravar({ ...velho, [minha]: { sala, chave, ...(alvo ? { j: alvo } : {}) }, ...sinal })).ok;
      }
      return {
        marcar: () => emFila(entrar),
        seguir(novo) { if (novo !== alvo) { alvo = novo; dentro = false; } },
        mandar: (r) => emFila(async () => {
          if (!Object.hasOwn(TORCIDAS, r) || !alvo || saiu) return { ok: false };
          if (!dentro) await entrar();
          if (!meuNome) { const lido = await banco.ler(`membros/${gid}/${u}/nome`); meuNome = lido.ok && lido.valor; }
          if (!dentro || !meuNome) return { ok: false };
          const ok = (await banco.gravar({ [`torcida/${alvo}/${u}`]: { r, nome: meuNome, g: gid, sala, em: AGORA } })).ok;
          if (ok) mandouEm = agora();
          return { ok };
        }),
        sair() {
          saiu = true;
          return emFila(async () => {
            if (!dentro) return;
            dentro = false;
            // Quem acabou de torcer só sai da contagem: apagar agora não deixaria a torcida chegar.
            const tudo = agora() - mandouEm >= CHEGAR;
            await banco.gravar({ [sinalDe(sala, chave)]: null, ...(tudo ? { [minha]: null, ...(alvo ? { [`torcida/${alvo}/${u}`]: null } : {}) } : {}) });
          });
        },
      };
    }

    // Quantas pessoas assistem por aquele grupo, ou null sem resposta. Só quem joga pode perguntar.
    function quantos(gid, sala) {
      const fresco = C.criarVigia();
      return async () => {
        const r = await banco.ler(`plateia/${gid}/${sala}`);
        return r.ok ? Object.entries(r.valor || {}).filter(([c, em]) => Number.isFinite(em) && fresco(c, em, agora())).length : null;
      };
    }
    return { publicar, retirar, leitor, presenca, quantos };
  }

  // O jogador avisa os grupos dele enquanto a partida corre. Pode chamar `olhar` a toda hora: ele mesmo espaça as gravações.
  // `pessoa()` -> { uid, termos, fechada }. Sem os termos novos, avisa só o grupo da sala, como antes.
  function transmitir({ banco, pessoa, sala, lado = null, relogio = () => Date.now() }) {
    let grupos = null, feitos = [], soSala = false, desistiu = false, limpou = false, ultimo = -Infinity, fila = Promise.resolve();
    const emFila = (f) => (fila = fila.then(f).catch(() => {}));
    const avisosDe = (uid, lista, valor) => Object.fromEntries(lista.map((g) => [`assistir/${g}/${uid}`, valor]));

    async function lerGrupos(uid) {
      const r = await banco.ler(`meus_grupos/${uid}`);
      if (r.ok) grupos = Object.keys(r.valor || {}).filter((g) => r.valor[g] === "dentro" && g !== "geral");
      return r.ok;
    }
    async function soltar() {
      const p = pessoa();
      if (p && feitos.length) await banco.gravar(avisosDe(p.uid, feitos, null));
      feitos = [];
    }
    async function avisar(daSala) {
      const p = pessoa();
      if (!p || desistiu) return;
      if (p.fechada) return soltar();
      const novos = p.termos >= TERMOS;
      // Partida de vitrine só existe para quem aceitou os termos novos.
      if (!novos && (!daSala || sala.endsWith("_s"))) return;
      if (!grupos && !(await lerGrupos(p.uid))) return;
      const dados = { sala, em: AGORA, ...(novos && lado ? { lado } : {}) };
      const alvo = () => (novos && !soSala ? grupos : grupos.filter((g) => g === daSala));
      // O primeiro aviso leva junto a torcida que sobrou de outra partida.
      const tentar = async (lista) => {
        const r = await banco.gravar({ ...avisosDe(p.uid, lista, dados), ...(novos && !limpou ? { [`torcida/${p.uid}`]: null } : {}) });
        if (r.ok) { feitos = lista; limpou = true; }
        return r;
      };
      if (!alvo().length) return;
      let r = await tentar(alvo());
      if (r.ok || r.tentarDepois) return;
      // O pedido entra todo ou nada: relê os grupos (um pode ter sumido) e tenta de novo.
      if (!(await lerGrupos(p.uid))) return;
      if (alvo().length) r = await tentar(alvo());
      if (r.ok || r.tentarDepois) return;
      // Ainda recusado (o adversário pode não aparecer fora do grupo da sala): só o grupo da sala.
      if (!soSala && grupos.includes(daSala)) {
        r = await tentar([daSala]);
        if (r.ok) soSala = true;
        if (r.ok || r.tentarDepois) return;
      }
      desistiu = true;
      await soltar();
    }
    // Um pedido só: o aviso é o que dá direito de apagar a plateia.
    async function encerrar() {
      const p = pessoa();
      desistiu = true;
      if (!p || !feitos.length) return;
      const tudo = { ...avisosDe(p.uid, feitos, null), ...Object.fromEntries(feitos.map((g) => [`plateia/${g}/${sala}`, null])), [`torcida/${p.uid}`]: null };
      const r = await banco.gravar(tudo);
      if (!r.ok && !r.tentarDepois) await soltar();
      feitos = [];
    }

    let ocupado = false, fim = false;
    return {
      olhar(estado, visivel = true, daSala = null) {
        if (estado === "fim") {
          if (!fim) { fim = true; emFila(encerrar); }
          return;
        }
        if (estado !== "jogando" || desistiu || ocupado || !visivel || relogio() - ultimo < C.SINAL) return;
        ultimo = relogio();
        ocupado = true;
        emFila(() => avisar(daSala).finally(() => { ocupado = false; }));
      },
      parar() { ultimo = -Infinity; emFila(soltar); },
      grupos: () => feitos,
      // Se há a quem avisar numa partida que só quem aceitou os termos novos pode transmitir.
      async comGrupos() {
        const p = pessoa();
        if (!p || p.fechada || !(p.termos >= TERMOS)) return false;
        return Boolean(grupos || (await lerGrupos(p.uid))) && grupos.length > 0;
      },
      pronto: () => fila,
    };
  }

  // O jogador recebe a torcida. Chamar `olhar` a toda hora: lê a cada 5 s. `proxima` entrega uma de cada vez, das 3 mais novas;
  // `resumo` diz quem torceu desde a última vez.
  function receber({ banco, uid, sala, relogio = () => Date.now() }) {
    const vistas = new Map(), quem = new Map();
    let fila = [], ultimo = -Infinity, lendo = false;
    return {
      async olhar() {
        const u = uid();
        if (!u || lendo || relogio() - ultimo < OLHO) return;
        ultimo = relogio();
        lendo = true;
        const r = await banco.ler(`torcida/${u}`);
        lendo = false;
        if (!r.ok) return;
        const novas = Object.entries(r.valor || {}).filter(([de, t]) => t && t.sala === sala && Object.hasOwn(TORCIDAS, t.r) && Number.isFinite(t.em)
          // Menos de 5 s depois da anterior da mesma pessoa é repetição (apagar e gravar de novo).
          && !(t.em - vistas.get(de) < DESCANSO)).sort((a, b) => a[1].em - b[1].em);
        for (const [de, t] of novas) {
          vistas.set(de, t.em);
          quem.set(de, nome(t));
          fila.push({ nome: nome(t), frase: TORCIDAS[t.r] });
        }
        fila = fila.slice(-NA_FILA);
      },
      proxima: () => fila.shift() || null,
      resumo() {
        const nomes = [...quem.values()];
        quem.clear();
        if (!nomes.length) return "";
        return nomes.length === 1 ? `${nomes[0]} torceu por você` : `${nomes.slice(0, -1).join(", ")} e ${nomes.at(-1)} torceram por você`;
      },
    };
  }

  // O jogador conta quem assiste: um grupo por vez, somando o último de cada um. `grupos()`: onde ele avisou.
  function contar(lista, sala, grupos, mostrar, relogio = () => Date.now()) {
    const ultimos = new Map(), perguntas = new Map();
    let vez = 0, ultimo = -Infinity, ligado = false;
    const parar = () => { ligado = false; ultimo = -Infinity; ultimos.clear(); mostrar(0); };
    return {
      parar,
      olhar(estado, visivel = true) {
        if (estado !== "jogando") { if (ligado) parar(); return; }
        const onde = grupos();
        if (!visivel || !onde.length || relogio() - ultimo < OLHO) return;
        ligado = true;
        ultimo = relogio();
        const gid = onde[vez++ % onde.length];
        if (!perguntas.has(gid)) perguntas.set(gid, lista.quantos(gid, sala));
        // A resposta que chega depois do fim não traz o olho de volta.
        perguntas.get(gid)().then((n) => {
          if (!ligado || n === null) return;
          ultimos.set(gid, n);
          mostrar(grupos().reduce((soma, g) => soma + (ultimos.get(g) || 0), 0));
        });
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

  // Uma partida de vitrine. `sumiu`: já tinha sido vista e não está mais lá.
  function plateiaDeVitrine(banco, dono, cod) {
    let vista = false;
    return async () => {
      const r = await banco.ler(`vitrine/${dono}/${cod}`), estado = r.ok && Vit.arrumar(r.valor);
      if (!estado) return { ok: false, rede: Boolean(!r.ok && r.tentarDepois), sumiu: Boolean(r.ok && vista) };
      vista = true;
      return { ok: true, estado };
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

  const api = { TORCIDAS, criar, transmitir, receber, contar, plateia, plateiaDeMaletas, plateiaDeVitrine, OLHO };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else raiz.Assistir = api;
})(typeof window !== "undefined" ? window : globalThis);
