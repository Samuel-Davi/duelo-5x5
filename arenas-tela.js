// Caminho das arenas: as alcançadas em cores, a atual em destaque e as próximas em cinza, com cadeado.
// As faixas são as de trofeus.js. Os desenhos são feitos em código, sem imagem de fora.
(function (raiz) {
  "use strict";
  const no = typeof require === "function" && typeof module !== "undefined";
  const T = raiz.Trofeus || (no ? require("./trofeus.js") : null);

  // Da Várzea à Lenda, pelos troféus do modo competitivo: a arena cai junto com eles.
  function caminho(trofeus = 0) {
    const atual = T.arenaDe(trofeus);
    return T.ARENAS.map((a) => ({ ...a, estado: a === atual ? "atual" : a.de < atual.de ? "alcancada" : "bloqueada", faltam: a.de > atual.de ? a.de - trofeus : 0 }));
  }

  // A arena para comemorar no fim de uma partida, ou null. `vista`: a faixa mais alta já comemorada neste aparelho.
  function estreia(antes, total, vista = T.arenaDe(antes).de) {
    const arena = T.arenaDe(total);
    return total > antes && arena.de > vista ? arena : null;
  }

  // ---------- Desenhos, em uma caixa de 320 x 130 ----------
  function s(tag, props, ...filhos) {
    const e = document.createElementNS("http://www.w3.org/2000/svg", tag);
    for (const [k, v] of Object.entries(props)) e.setAttribute(k, v);
    e.append(...filhos.flat(Infinity));
    return e;
  }
  const r = (x, y, width, height, fill, mais) => s("rect", { x, y, width, height, fill, ...mais });
  const f = (d, fill, mais) => s("path", { d, fill, ...mais });
  const l = (d, stroke, largura, mais) => s("path", { d, fill: "none", stroke, "stroke-width": largura, ...mais });
  const c = (cx, cy, raio, fill, mais) => s("circle", { cx, cy, r: raio, fill, ...mais });
  const oval = (cx, cy, rx, ry, fill, mais) => s("ellipse", { cx, cy, rx, ry, fill, ...mais });
  const vezes = (n, fazer) => Array.from({ length: n }, (_, i) => fazer(i));
  // Sempre o mesmo desenho: os números "sorteados" saem de uma conta fixa (como em cena.js).
  const sorteio = (semente) => { let x = semente; return () => (x = (x * 16807) % 2147483647) / 2147483647; };

  const CORES = ["#c4161c", "#1a1a1a", "#ffffff", "#1473b8", "#0b7a43", "#ffd22e", "#7a1632", "#e2f5df", "#223a8f"];
  const PELES = ["#f1c9a5", "#8d5a3b", "#c68a5e", "#5a3825"];
  const OUROS = ["#ffd22e", "#e0a800", "#fff1a8", "#c98a12", "#ffffff"];
  const sortear = (sorte, lista) => lista[Math.floor(sorte() * lista.length)];

  // Uma fileira de torcedores entre x0 e x1. `curva` sobe o meio, para arquibancada em arco.
  function fila(sorte, x0, x1, n, y, tam, curva = 0, cores = CORES) {
    return s("g", { class: "ar-fila" }, vezes(n, (i) => {
      const x = x0 + (i * (x1 - x0)) / (n - 1), sobe = curva * (1 - ((x - 160) / 160) ** 2);
      return s("g", { transform: `translate(${(x - tam / 2).toFixed(1)} ${(y - sobe + sorte() * 1.5).toFixed(1)}) scale(${tam / 100})` },
        f("M36-30h28l6 7v26l-9 12H39l-9-12v-26z", sortear(sorte, PELES)),
        f("M36 7L42 14L58 14L64 7L84 14L98 40L82 50L76 41L76 84L24 84L24 41L18 50L2 40L16 14Z", sortear(sorte, cores)));
    }));
  }
  // Gramado com faixas, linha de fundo e meia-lua.
  const gramado = (y, grama, faixa) => [r(0, y, 320, 130 - y, grama), [0, 2, 4, 6].map((i) => f(`M${i * 46} ${y}h46L${(i + 1) * 58 - 46} 130h-58z`, faixa)),
    l(`M0 ${y + 6}H320`, "#f3fbf1", 2), l(`M100 130c10-24 110-24 120 0`, "#f3fbf1", 2)];
  const gol = (x, y, w, h) => [l(vezes(5, (i) => `M${x + ((i + 1) * w) / 6} ${y}v${h}`).join("") + `M${x} ${y + h / 3}h${w}M${x} ${y + (2 * h) / 3}h${w}`, "#f3fbf1", 0.7, { opacity: 0.6 }),
    l(`M${x} ${y + h}V${y}h${w}v${h}`, "#ffffff", 3)];
  const torre = (x, y, ate) => [l(`M${x - 4} ${ate}L${x} ${y + 12}L${x + 4} ${ate}M${x - 3} ${ate - 12}h6M${x - 2} ${ate - 28}h4`, "#5b6b64", 2),
    r(x - 13, y, 26, 14, "#0b3d2c"), vezes(8, (i) => r(x - 11 + (i % 4) * 6, y + 2 + Math.floor(i / 4) * 6, 4, 4, "#fff6c2"))];
  const bandeira = (x, y, [a, b]) => [l(`M${x} ${y}v34`, "#e2f5df", 1.6), f(`M${x} ${y}q10-4 18 0t18 0v18q-9 4-18 0t-18 0z`, a), f(`M${x} ${y + 6}q10-4 18 0t18 0v6q-9 4-18 0t-18 0z`, b)];
  const estrela = (x, y, raio, fill) => f(`M${x} ${y - raio}L${x + raio * 0.3} ${y - raio * 0.3}L${x + raio} ${y}L${x + raio * 0.3} ${y + raio * 0.3}L${x} ${y + raio}L${x - raio * 0.3} ${y + raio * 0.3}L${x - raio} ${y}L${x - raio * 0.3} ${y - raio * 0.3}Z`, fill);
  const picado = (sorte, n, y0, y1, cores) => vezes(n, () => { const x = sorte() * 320, y = y0 + sorte() * (y1 - y0); return r(x.toFixed(1), y.toFixed(1), 3, 6, sortear(sorte, cores), { transform: `rotate(${Math.round(sorte() * 140 - 70)} ${x.toFixed(1)} ${y.toFixed(1)})` }); });
  const fogos = (x, y, raio, cor) => [l(vezes(10, (i) => { const a = (i * Math.PI) / 5, cos = Math.cos(a), sen = Math.sin(a); return `M${(x + cos * raio * 0.4).toFixed(1)} ${(y + sen * raio * 0.4).toFixed(1)}L${(x + cos * raio).toFixed(1)} ${(y + sen * raio).toFixed(1)}`; }).join(""), cor, 2), c(x, y, 2, cor)];

  const CENAS = {
    // Campo de terra, trave de madeira sem rede, pipa no céu e a vizinhança na beira.
    "Várzea": () => {
      const sorte = sorteio(11);
      return [r(0, 0, 320, 130, "#a9dcf0"), c(266, 24, 12, "#ffd22e", { class: "ar-sol" }), f("M0 74Q62 46 134 70T320 62V90H0Z", "#6fb36a"),
        r(20, 56, 28, 28, "#f4ead6"), f("M16 58L34 43L52 58Z", "#c4161c"), r(30, 68, 8, 16, "#5a3825"),
        r(50, 62, 24, 22, "#e9b44c"), f("M47 64L62 52L77 64Z", "#b9540a"), r(58, 70, 8, 7, "#0b3d2c"),
        r(281, 56, 7, 30, "#5a3825"), c(284, 48, 17, "#2f7d46"), c(271, 59, 11, "#2f7d46"), c(298, 58, 12, "#2a7040"),
        s("g", { class: "ar-pipa" }, f("M106 12l13 14-13 18-13-18z", "#c4161c"), f("M106 12l13 14h-26z", "#ffd22e"), l("M106 44c-12 8 6 12-2 20s-12 4-14 10", "#0b3d2c", 1)),
        r(0, 80, 320, 50, "#c98b4f"), oval(70, 108, 34, 7, "#b97a40"), oval(236, 100, 42, 8, "#b97a40"), oval(152, 124, 56, 7, "#d99c60"),
        l("M22 130L66 92H254L298 130M160 92v-1", "#f3e3c6", 2), l("M118 98V60H202V98", "#e8d3a8", 4.5),
        fila(sorte, 14, 58, 3, 84, 15), fila(sorte, 246, 306, 4, 85, 15),
        c(168, 111, 7, "#ffffff"), f("M168 107l4 3-1.5 5h-5l-1.5-5z", "#1a1a1a")];
    },
    // Arquibancada de concreto, uma torre de luz e placar de mão.
    "Estadual": () => {
      const sorte = sorteio(23);
      return [r(0, 0, 320, 130, "#c5ecdf"), oval(96, 22, 24, 7, "#ffffff"), oval(226, 16, 18, 6, "#ffffff"),
        r(60, 36, 200, 16, "#c9d0ca"), fila(sorte, 70, 250, 12, 41, 11), r(50, 52, 220, 16, "#aeb7b0"), fila(sorte, 60, 260, 14, 57, 11), r(40, 68, 240, 16, "#939e96"), fila(sorte, 50, 270, 15, 73, 11),
        r(0, 82, 320, 10, "#0b3d2c"), [14, 82, 150, 218, 286].map((x, i) => r(x, 84, 36, 6, ["#ffd22e", "#e2f5df", "#ff8a24"][i % 3])),
        torre(24, 14, 82), r(294, 58, 4, 24, "#5b6b64"), r(274, 30, 44, 28, "#062a1e"), r(280, 36, 13, 16, "#ffd22e"), r(299, 36, 13, 16, "#e2f5df"),
        gramado(92, "#5fae62", "#6dbb6e"), gol(128, 76, 64, 22)];
    },
    // Cobertura, dois lances de arquibancada cheios e bandeirões.
    "Nacional": () => {
      const sorte = sorteio(37);
      return [r(0, 0, 320, 130, "#7cc4ee"), r(12, 34, 296, 54, "#1c4d3b"),
        fila(sorte, 24, 296, 26, 41, 10), fila(sorte, 22, 298, 24, 52, 11), r(12, 61, 296, 5, "#e2f5df"), fila(sorte, 22, 298, 23, 71, 11), fila(sorte, 24, 296, 21, 80, 12),
        f("M18 16H302L316 32H4Z", "#0b3d2c"), r(4, 32, 312, 4, "#e2f5df"), [12, 304].map((x) => r(x, 36, 5, 52, "#e2f5df")),
        bandeira(52, 40, ["#c4161c", "#ffffff"]), bandeira(228, 40, ["#1473b8", "#ffd22e"]),
        r(0, 86, 320, 8, "#062a1e"), gramado(94, "#4f9f57", "#62b266"), gol(126, 76, 68, 24)];
    },
    // Noite de copa: refletores, papel picado e estádio em arco.
    "Continental": () => {
      const sorte = sorteio(41);
      return [r(0, 0, 320, 130, "#101c44"), [[62, 12], [112, 24], [160, 8], [214, 20], [258, 10]].map(([x, y]) => estrela(x, y, 3, "#e2f5df")),
        f("M0 46Q160 20 320 46V90H0Z", "#2b3f7a"), [[50, 0], [61, 0], [72, 0]].map(([y], i) => fila(sorte, 10, 310, 28 - i, y, 10 + i * 0.5, 13 - i * 3)), fila(sorte, 14, 306, 24, 81, 12, 3),
        f("M28 18L190 130H76Z", "#ffffff", { opacity: 0.13 }), f("M292 18L130 130H244Z", "#ffffff", { opacity: 0.13 }),
        torre(28, 8, 90), torre(292, 8, 90), picado(sorte, 46, 16, 88, ["#ffd22e", "#ffffff", "#ff8a24", "#7fd0ff"]),
        r(0, 88, 320, 6, "#ffd22e"), gramado(94, "#2f8f55", "#3aa062"), gol(128, 76, 64, 24)];
    },
    // Estádio gigante, anel branco de cobertura, bandeiras na borda e fogos.
    "Mundial": () => {
      const sorte = sorteio(53);
      return [r(0, 0, 320, 130, "#3a2a6e"), r(0, 34, 320, 62, "#6b3f8f"),
        fogos(52, 18, 14, "#ffd22e"), fogos(268, 16, 15, "#e2f5df"), fogos(208, 12, 9, "#ff8a24"), fogos(106, 14, 8, "#7fd0ff"),
        [30, 76, 122, 198, 244, 290].map((x, i) => { const y = 50 - 34 * (1 - ((x - 160) / 160) ** 2); return [l(`M${x} ${y + 4}v-14`, "#e2f5df", 1.4), f(`M${x} ${y - 10}l13 4-13 5z`, CORES[[0, 5, 3, 4, 0, 5][i]])]; }),
        f("M-8 52Q160-12 328 52V96H-8Z", "#e2f5df"), f("M2 56Q160 4 318 56V94H2Z", "#0b3d2c"),
        vezes(5, (i) => fila(sorte, 14 - i, 306 + i, 33 - i * 2, 55 + i * 7.5, 8 + i * 0.7, 22 - i * 4)),
        l("M2 66Q160 24 318 66", "#ffd22e", 2.5), r(148, 30, 24, 9, "#062a1e"), r(152, 32, 7, 5, "#ffd22e"), r(161, 32, 7, 5, "#e2f5df"),
        r(0, 90, 320, 6, "#062a1e"), gramado(96, "#3f9a50", "#55ae5e"), gol(126, 78, 68, 24), picado(sorte, 18, 4, 60, ["#ffd22e", "#ffffff"])];
    },
    // Templo do futebol: a camisa dourada no alto, colunas, estrelas e a torcida de ouro.
    "Lenda": () => {
      const sorte = sorteio(67);
      return [r(0, 0, 320, 130, "#3b2606"), vezes(9, (i) => { const a = Math.PI * (1.04 + i * 0.109), p = (x) => `${(160 + Math.cos(x) * 240).toFixed(0)} ${(78 + Math.sin(x) * 240).toFixed(0)}`; return f(`M160 78L${p(a)}L${p(a + 0.055)}Z`, "#7a560c"); }),
        fila(sorte, 8, 118, 11, 68, 11, 0, OUROS), fila(sorte, 202, 312, 11, 68, 11, 0, OUROS), fila(sorte, 6, 122, 10, 80, 13, 0, OUROS), fila(sorte, 198, 314, 10, 80, 13, 0, OUROS),
        [34, 274].map((x) => [r(x, 30, 12, 62, "#e0a800"), r(x + 3, 30, 3, 62, "#fff1a8"), r(x - 4, 26, 20, 6, "#ffd22e"), estrela(x + 6, 14, 10, "#fff1a8")]),
        r(0, 90, 320, 6, "#ffd22e"), gramado(96, "#1f6b43", "#278152"),
        s("g", { class: "ar-marco" }, r(128, 98, 64, 12, "#c98a12"), r(136, 86, 48, 12, "#e0a800"), r(144, 76, 32, 10, "#ffd22e"),
        s("g", { transform: "translate(126 8) scale(.68)" }, f("M36 7L42 14L58 14L64 7L84 14L98 40L82 50L76 41L76 100L24 100L24 41L18 50L2 40L16 14Z", "#ffd22e", { stroke: "#fff1a8", "stroke-width": 3 }),
          estrela(50, 56, 19, "#8a5a00"))),
        estrela(100, 30, 7, "#ffd22e"), estrela(220, 24, 8, "#ffd22e"), estrela(78, 12, 4, "#fff1a8"), estrela(248, 46, 5, "#fff1a8"), estrela(202, 56, 3.5, "#ffffff"), estrela(112, 58, 3.5, "#ffffff"),
        picado(sorte, 30, 2, 70, OUROS)];
    },
  };
  const desenho = (nome) => s("svg", { class: "ar-desenho", viewBox: "0 0 320 130", preserveAspectRatio: "xMidYMid slice", "aria-hidden": "true", focusable: "false" }, CENAS[nome]());

  // Só o céu, a torcida e as placas, sem o gramado e com céu de sobra em cima, para caixas altas como a do celular.
  function comCeu(nome) {
    const cena = desenho(nome);
    cena.setAttribute("viewBox", "0 -40 320 136");
    cena.setAttribute("preserveAspectRatio", "xMidYMax slice");
    cena.prepend(r(0, -200, 320, 201, cena.firstChild.getAttribute("fill")));
    return cena;
  }

  // O fundo do início é o cenário da arena, no lugar da torcida do ginásio; a mureta e a quadra continuam.
  // Devolve como trocar de arena. A caixa não muda de tamanho, então nada pula quando a arena chega do banco.
  function noInicio(ginasio) {
    const caixa = ginasio.querySelector(".torcida");
    let atual = null;
    ginasio.classList.add("ar-inicio");
    return (nome) => {
      if (nome === atual) return;
      atual = nome;
      const cena = comCeu(nome);
      ginasio.classList.toggle("ar-terrao", nome === T.ARENAS[0].nome);
      // Já na tela, a arena nova aparece por cima da antiga, sem piscar.
      if (!caixa.isConnected) return caixa.replaceChildren(cena);
      cena.classList.add("ar-chega");
      caixa.append(cena);
      while (caixa.childElementCount > 2) caixa.firstChild.remove();
    };
  }

  // Traços em 24 x 24, como os de cena.js.
  const ICONES = { arenas: "M3 10l9-5 9 5v9H3zM9 19v-5h6v5M12 5V2h4", cadeado: "M6 11h12v10H6zM8.5 11V7a3.5 3.5 0 0 1 7 0v4M12 15v3", visto: "M4 12l5 6 11-12" };
  const traco = (nome) => s("svg", { class: "icone", viewBox: "0 0 24 24", "aria-hidden": "true" }, s("path", { d: ICONES[nome] }));

  const quantos = (n) => (n === 1 ? "1 troféu" : `${n} troféus`);
  const faltam = (n) => `${n === 1 ? "Falta" : "Faltam"} ${quantos(n)}`;

  // ---------- Festa de quem chega a uma arena nova ----------
  // Em tela cheia, por cima do resultado: a arena nova sobe na frente da anterior. Devolve como fechar.
  function festejar({ h, icone }, total) {
    const i = T.ARENAS.indexOf(T.arenaDe(total)), arena = T.ARENAS[i], prox = T.ARENAS[i + 1], sorte = sorteio(41);
    const nova = comCeu(arena.nome);
    nova.classList.add("ar-sobe");
    const papel = vezes(44, () => {
      const p = h("i");
      for (const [k, v] of [["left", `${Math.round(sorte() * 100)}%`], ["background", sortear(sorte, prox ? CORES : OUROS)], ["animationDelay", `${(0.7 + sorte() * 1.4).toFixed(2)}s`], ["animationDuration", `${(1.9 + sorte() * 1.4).toFixed(2)}s`]]) p.style[k] = v;
      return p;
    });
    const janela = h("dialog", { class: "ar-festa", "aria-labelledby": "ar-festa-nome", "aria-describedby": "ar-festa-total", onclose: () => janela.remove() },
      h("div", { class: "ar-festa-cena", "aria-hidden": "true" }, comCeu(T.ARENAS[i - 1].nome), nova),
      h("div", { class: "ar-festa-dados" },
        h("h2", { id: "ar-festa-nome" }, h("span", null, prox ? "Você chegou à" : "Você chegou à arena mais alta"), " ", h("b", null, `Arena ${arena.nome}`)),
        h("p", { class: "comp-total", id: "ar-festa-total" }, icone("trofeu"), String(total), h("span", { class: "so-leitor" }, " troféus")),
        prox ? h("p", null, `Próxima: ${prox.nome}, em ${prox.de}`) : null,
        h("button", { class: "acao", type: "button", onclick: () => janela.close() }, "Continuar")),
      h("div", { class: "ar-papel", "aria-hidden": "true" }, papel));
    document.body.append(janela);
    janela.showModal();
    return () => janela.close();
  }

  // ---------- Tela ----------
  function criar({ h, icone, cabeca, pagina, mostrar, avisar, quandoSair, limparEndereco, telaInicio, conta, botaoEntrar, aoTrocarConta, competitivo, telaCompetir, barraDeTrofeus }) {
    // A placa na mureta do início, que leva até aqui.
    const botaoDoInicio = () => h("button", { class: "ar-atalho", type: "button", onclick: () => tela() }, traco("arenas"), h("span", null, "Arenas"));

    // O que vai dentro da arena atual: quanto falta, ou por onde começar. `t`: troféus, ou null sem conta.
    function daAtual(a, t) {
      if (t !== null) {
        const prox = T.ARENAS[T.ARENAS.findIndex((x) => x.nome === a.nome) + 1];
        return [barraDeTrofeus({ mudou: 0, agora: t, arena: a.nome }),
          h("p", null, prox ? `${faltam(prox.de - t)} para a arena ${prox.nome}.` : "Você chegou à arena mais alta."),
          h("button", { class: "acao", type: "button", onclick: telaCompetir }, "Jogar no Competir"),
          h("p", { class: "ar-mes" }, "Os troféus de arena não zeram. A arena cai junto com eles.")];
      }
      const porque = h("p", null, "Os troféus de arena valem nas partidas do modo Competir.");
      if (!conta.ligada) return [porque, h("p", null, "Abra o jogo pelo site para entrar.")];
      const retorno = h("p", { role: "status" });
      return [porque, botaoEntrar("acao", "Entrar com o Google", retorno), retorno];
    }

    function passo(a, t) {
      const atual = a.estado === "atual", id = `ar-${a.de}`;
      const estado = atual ? (t !== null ? "Você está aqui" : "Você começa aqui") : a.estado === "alcancada" ? "Alcançada" : `Bloqueada. ${faltam(a.faltam)}`;
      return h("li", { class: `ar-passo ${a.estado}`, "aria-current": atual ? "step" : null }, h("div", { class: "ar-quadro" }, h("div", { class: "ar-miolo" },
        h("div", { class: "ar-cena" }, desenho(a.nome), atual ? null : h("span", { class: "ar-selo" }, traco(a.estado === "bloqueada" ? "cadeado" : "visto"))),
        h("div", { class: "ar-dados" },
          h("div", { class: "ar-nome" }, h("h2", { tabindex: atual ? "-1" : null, "aria-describedby": id }, `Arena ${a.nome}`),
            h("p", { class: "ar-de" }, icone("trofeu"), h("span", { class: "so-leitor" }, "A partir de "), String(a.de), h("span", { class: "so-leitor" }, " troféus"))),
          h("p", { class: "ar-estado", id }, estado),
          atual ? daAtual(a, t) : null))));
    }

    function desenhar(t) {
      const total = t === null ? null : h("p", { class: "ar-total" }, icone("trofeu"), String(t), h("span", { class: "so-leitor" }, " troféus"));
      const lista = h("ol", { class: "ar-caminho", reversed: true }, caminho(t || 0).reverse().map((a) => passo(a, t)));
      mostrar(h("div", { class: "tela sala ar-tela" }, h("div", { class: "ar-topo" }, cabeca("Arenas", telaInicio, "Início", total)), h("div", { class: "corpo" }, lista)));
      aoTrocarConta(() => tela());
      // A tela abre na arena atual, e o leitor de tela começa por ela.
      lista.querySelector(".atual").scrollIntoView({ block: "center" });
      lista.querySelector(".atual h2").focus({ preventScroll: true });
    }

    async function tela() {
      limparEndereco();
      const eu = conta.atual();
      if (!eu) return desenhar(null);
      mostrar(pagina(cabeca("Arenas", telaInicio, "Início"), h("p", { class: "carregando", role: "status" }, "Carregando...")));
      let aqui = true;
      quandoSair(() => { aqui = false; });
      aoTrocarConta(() => tela());
      const s = await competitivo.estado();
      if (!aqui) return;
      if (s.ok) return desenhar(s.t);
      mostrar(pagina(cabeca("Arenas", telaInicio, "Início"), h("p", { class: "recado erro", role: "alert" }, "Não deu certo agora. Confira a internet e tente de novo."),
        h("button", { class: "acao", type: "button", onclick: () => tela() }, "Tentar de novo")));
    }

    return { tela, botaoDoInicio, noInicio };
  }

  const api = { caminho, estreia, desenho, festejar, criar };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else raiz.ArenasTela = api;
})(typeof window !== "undefined" ? window : globalThis);
