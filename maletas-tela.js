// Telas do modo Maletas. As regras ficam em maletas.js; as ferramentas vêm de jogo.js.
(function (raiz) {
  "use strict";
  const R = raiz.Regras, M = raiz.Maletas;
  const { novoId } = raiz.Rede;

  function criar({ h, visitas, botao, icone, Cena, Camisa, VAGA, NIVEIS, EXPLICACAO, som, mostrar, avisar, depois, ler, guardar, quadrado, marca, botaoDeSom, vence, mais, telaInicio, telaDuelos, vitrine }) {
    let m = null;
    const salvar = () => guardar("maletas", m);
    // Tempo para a pessoa ver o que o computador fez.
    const PAUSA = 1100;
    const tema = () => M.temas.get(m.tema);

    // ---------- Antes da partida ----------
    function comecar({ nivel, disputa, fama }) {
      guardar("partida", null);
      nova({ nivel, disputa, fama });
      telaTema();
    }
    function nova({ nivel, disputa, fama }) {
      const recentes = ler("temas", []), id = M.sortearTema(Math.random, Array.isArray(recentes) ? recentes : [], fama);
      guardar("temas", [M.temas.get(id).base, ...(Array.isArray(recentes) ? recentes : [])].slice(0, 12));
      m = M.criar({ tema: id, nivel, disputa });
      // `vitrine`: o código com que os grupos assistem a esta partida. `reveladas`: rodadas com as cinco maletas já mostradas.
      Object.assign(m, { aberta: false, vitrine: novoId(), criada: Date.now(), reveladas: 0 });
      salvar();
    }
    function telaTema() {
      const titulo = h("h1", { id: "tema-titulo", tabindex: "-1" }, tema().titulo);
      const linha = (i, texto) => h("li", null, icone(i), h("span", null, texto));
      const jogar = h("button", { class: "acao grande", type: "button", onclick: () => { som.apito(); visitas.comecou(); m.aberta = true; salvar(); telaPartida(); } }, "Começar");
      mostrar(h("section", { class: "tela tela-modo", "aria-labelledby": "tema-titulo" }, Cena.ginasio(),
        h("header", { class: "topo-jogo" }, quadrado("fechar", "Sair", sair), marca(), botaoDeSom()),
        h("div", { class: "modo-corpo" },
          h("div", { class: "quadro-modo" }, titulo, h("p", null, `É quem pode estar dentro das maletas. ${M.FAMAS[tema().fama].texto}.`),
            h("button", { class: "leve", type: "button", onclick: () => { nova({ ...m, fama: tema().fama }); telaTema(); } }, "Sortear outro tema")),
          h("ul", { class: "modo-detalhes" },
            linha("trofeu", `${vence(m.disputa)}. ${EXPLICACAO[m.disputa]}`),
            linha("maleta", "Cinco maletas por rodada, todas da mesma posição"),
            linha("mudar", "Uma troca por rodada, depois que os dois abrirem"),
            linha("pc", `Computador no nível ${NIVEIS[m.nivel].toLowerCase()}`),
            vitrine.linha((texto) => linha("grupo", texto)))),
        h("div", { class: "pe" }, jogar)));
      avisar(`Tema: ${tema().titulo}. ${M.FAMAS[tema().fama].texto}. ${vence(m.disputa)}.`);
      jogar.focus({ preventScroll: true });
    }

    // ---------- Partida ----------
    function sair() {
      if (m.aberta && !confirm("Sair da partida? O que você jogou até aqui será perdido.")) return;
      vitrine.fechar(m, "saiu");
      m = null;
      guardar("maletas", null);
      telaInicio();
    }

    function terminar() {
      const fim = m, eu = { nome: ler("nome", ""), time: M.time(m, "a"), tempo: 0 }, rival = { nome: "Computador", time: M.time(m, "b"), tempo: 0 };
      // Quem assiste só recebe o fim quando o resultado aparece aqui.
      const aoMostrar = vitrine.aoFim(fim);
      m = null;
      visitas.terminou("maletas");
      guardar("maletas", null);
      guardar("ultimoTime", eu.time);
      telaDuelos({ modo: "pc", aoMostrar, maletas: fim, nivel: fim.nivel, disputa: fim.disputa, ids: [], eu, rival }, true);
    }

    // Contra o computador as jogadas valem na hora, e ele joga depois de uma pausa.
    function telaPartida() {
      // Cada jogada vai para a vitrine depois de aparecer aqui.
      const transmitir = () => {
        const p = m, cod = p && p.vitrine;
        const sinal = p && vitrine.mostrar(p, () => Boolean(m && m.vitrine === cod));
        if (sinal) sinal.colar(document.querySelector(".tela-maletas"));
        return sinal;
      };
      const jogou = (quem, acao, k) => { salvar(); tela.jogou(quem, acao, k); transmitir(); };
      const tela = mesaDeJogo({
        rival: "O computador", vezDe: "do computador", etiqueta: "Computador", icone: "pc", trocou: "Ele trocou",
        partida: () => m,
        agir(acao, k) {
          if ({ vaga: M.escolherVaga, abrir: M.abrir, trocar: M.trocar, ficar: M.ficar }[acao](m, "a", k)) jogou("a", acao, k);
        },
        vezDele: () => depois(PAUSA, () => { const acao = M.computador(m), r = m.rodadas.at(-1); jogou("b", acao, r.b.at(-1)); }),
        revelou() {
          m.reveladas = m.rodadas.length;
          salvar();
          const plateia = transmitir();
          if (plateia) plateia.fimDaRodada();
        },
        proxima() { M.proxima(m); salvar(); transmitir(); },
        sair, terminar,
      });
      tela.passo();
      transmitir();
    }

    // As cinco maletas da rodada. `donos`: por lado, o nome de quem ficou com a maleta e o que dizer da que foi trocada.
    // `toque`: o que a maleta faz ao ser tocada; sem ele, ela só está ali. `tudo`: mostra também as que ninguém abriu. `abriu`: a que acabou de abrir.
    function desenharMaletas(m, donos, { toque = null, tudo = false, abriu = null } = {}) {
      const r = m.rodadas.at(-1);
      return Array.from({ length: M.POR_RODADA }, (_, k) => {
        const quem = r.a.includes(k) ? "a" : r.b.includes(k) ? "b" : null, vale = quem && r[quem].at(-1) === k, aberta = quem || tudo;
        const j = aberta && M.jogador(m, r.vaga, k);
        const dentro = aberta ? [h("span", { class: "dentro" }, botao(r.vaga, j.s)), h("b", null, j.n), h("small", null, quem ? donos[quem][vale ? 0 : 1] : "Ninguém pegou")]
          : [h("span", { class: "alca" }), h("span", { class: "casco" }, Camisa.numero(k + 1))];
        const classe = `maleta${aberta ? " aberta" : ""}${vale ? ` de-${quem}` : ""}${quem && !vale ? " largada" : ""}${k === abriu ? " abriu" : ""}`;
        return aberta || !toque ? h("div", { class: classe, role: aberta ? null : "img", "aria-label": aberta ? null : `Maleta ${k + 1}, fechada` }, dentro)
          : h("button", { class: classe, type: "button", "aria-label": `Abrir a maleta ${k + 1}`, onclick: () => toque(k) }, dentro);
      });
    }

    // A mesa das maletas, para qualquer adversário. Uma tela só para a rodada inteira: as peças mudam no lugar, e o foco segue a jogada.
    // `mesa` diz contra quem é e o que fazer com cada toque: agir("vaga" | "abrir" | "trocar" | "ficar", número).
    function mesaDeJogo(mesa) {
      const titulo = h("h1"), meu = h("ol", { class: "escalacao" }), dele = h("ol", { class: "escalacao" });
      const chamada = h("h2", { class: "chamada-maleta", tabindex: "-1" }), sub = h("p", { class: "sub-maleta" });
      const fileira = h("div", { class: "maletas" }), pe = h("div", { class: "pe pe-maletas" });
      let mostrada = null, trocando = false, espera = null;
      const m = () => mesa.partida(), rodada = () => m().rodadas.at(-1);
      const nomeDe = (k) => M.jogador(m(), rodada().vaga, k).n, posicao = () => VAGA[R.FORMACAO[rodada().vaga]].toLowerCase();
      // Um recado só espera a sua vez se nenhum outro passo chegar antes.
      const daquiA = (ms, f) => { const minha = (espera = {}); depois(ms, () => { if (espera === minha) f(); }); };
      mostrar(...[mesa.aviso, h("div", { class: "tela jogada tela-maletas" }, Cena.ginasio(),
        h("header", { class: "topo-jogo" }, titulo, quadrado("fechar", "Sair", mesa.sair)),
        h("div", { class: "times" }, h("b", null, "Você"), meu, h("b", null, icone(mesa.icone), h("span", { class: "so-leitor" }, mesa.etiqueta)), dele),
        h("p", { class: "tema" }, h("span", null, M.temas.get(m().tema).titulo)),
        chamada, sub, mesa.tempo, fileira, pe)].filter(Boolean));

      function pintarTime(lista, quem) {
        const time = M.time(m(), quem), r = rodada(), novo = r.vaga !== null && r[quem].length ? time.at(-1) : null;
        const itens = m().rodadas.filter((x) => x.vaga !== null && x[quem].length);
        lista.replaceChildren(...R.FORMACAO.map((v, i) => {
          const k = itens.findIndex((x) => x.vaga === i), j = k >= 0 ? time[k] : null;
          return h("li", { class: j ? (j === novo ? "novo" : null) : i === r.vaga ? "vaga novo" : "vaga" }, h("span", { class: "assento" }, botao(i, j && j.s)), h("span", null, j ? j.n : VAGA[v]));
        }));
      }

      const pintarMaletas = (toque, tudo) => fileira.replaceChildren(...desenharMaletas(m(), { a: ["Você", "Você trocou"], b: [mesa.etiqueta, mesa.trocou] }, { toque, tudo, abriu: mostrada }));

      const acao = (texto, fazer, classe = "acao grande") => h("button", { class: classe, type: "button", onclick: fazer }, texto);
      function dizer(grande, pequeno = "") {
        chamada.textContent = grande;
        sub.textContent = pequeno;
        avisar(`${grande}. ${pequeno}`);
      }
      // O foco vai para o que a pessoa pode fazer agora; sem nada a fazer, para o recado.
      const focar = (e) => (e || chamada).focus({ preventScroll: true });

      // Conta a jogada que acabou de acontecer e segue. `atrasou`: o tempo acabou, e a escolha foi do jogo.
      function jogou(quem, fez, k, atrasou) {
        const eu = quem === "a";
        mostrada = fez === "abrir" || fez === "trocar" ? k : null;
        if (mostrada !== null) som.ponto();
        const texto = fez === "vaga" ? (eu && !atrasou ? "" : `${eu ? "Posição sorteada:" : `${mesa.rival} escolheu`} ${posicao()}`)
          : fez === "ficar" ? (eu ? (atrasou ? `Você ficou com ${nomeDe(rodada().a.at(-1))}` : "") : `${mesa.rival} ficou com ${nomeDe(rodada().b.at(-1))}`)
            : `${eu ? "Você" : mesa.rival} ${fez === "trocar" && !eu ? "trocou e abriu" : "abriu"} a ${k + 1}: ${nomeDe(k)}`;
        passo(texto && atrasou ? `O tempo acabou. ${texto}` : texto);
      }

      function passo(recado = "") {
        espera = null;
        trocando = false;
        const { quem, acao: falta } = M.vez(m()), r = rodada(), n = m().rodadas.length;
        titulo.textContent = `Rodada ${n} de ${R.RODADAS}: ${mais(m().disputa)}`;
        pintarTime(meu, "a");
        pintarTime(dele, "b");
        pe.replaceChildren();
        fileira.classList.remove("todas");
        fileira.hidden = r.vaga === null;

        if (quem === "b") {
          if (r.vaga !== null) pintarMaletas();
          const agora = () => dizer({ vaga: `${mesa.rival} escolhe a posição`, abrir: `Vez ${mesa.vezDe}`, decidir: `${mesa.rival} decide se troca` }[falta], falta === "decidir" ? `${mesa.rival} tem ${nomeDe(r.b.at(-1))}, e você tem ${nomeDe(r.a.at(-1))}.` : "");
          focar();
          if (!recado) { agora(); return mesa.vezDele(falta); }
          dizer(recado);
          return daquiA(PAUSA * 1.3, () => { agora(); mesa.vezDele(falta); });
        }
        if (falta === "vaga") {
          dizer("Escolha a posição", n === 1 ? "Você começa. Os dois abrem maletas da mesma posição." : "Nesta rodada você começa.");
          const faltam = M.vagasQueFaltam(m()), tipos = [...new Set(faltam.map((i) => R.FORMACAO[i]))];
          pe.replaceChildren(h("div", { class: "posicoes-livres" }, tipos.map((t) => acao(VAGA[t], () => mesa.agir("vaga", faltam.find((i) => R.FORMACAO[i] === t)), "acao"))));
          return focar(pe.querySelector("button"));
        }
        if (falta === "abrir") {
          dizer("Abra uma maleta", recado || `Em cada uma há um ${posicao()}.`);
          pintarMaletas((k) => mesa.agir("abrir", k));
          return focar(fileira.querySelector("button"));
        }
        if (falta === "decidir") return decidir(recado);
        // Todas as maletas abertas. Quem acabou de abrir ainda vê a jogada antes das outras.
        const revelar = () => {
          mostrada = null;
          dizer("O que tinha em cada uma", `${{ forca: "A nota", antigo: "O ano de nascimento" }[m().disputa] || "A altura"} de cada um aparece nos duelos.`);
          pintarMaletas(null, true);
          fileira.classList.add("todas");
          const seguir = falta === "fim" ? acao("Ver os duelos", mesa.terminar) : acao("Próxima rodada", proxima);
          pe.replaceChildren(seguir);
          focar(seguir);
          mesa.revelou(falta);
        };
        if (!recado) return revelar();
        dizer(recado);
        pintarMaletas();
        focar();
        daquiA(PAUSA * 1.3, revelar);
      }
      function proxima() { mesa.proxima(); passo(); }

      function decidir(recado) {
        const r = rodada(), minha = nomeDe(r.a[0]);
        if (trocando) {
          dizer("Abra outra maleta", `${minha} fica para trás.`);
          pintarMaletas((k) => mesa.agir("trocar", k));
          pe.replaceChildren(acao(`Ficar com ${minha}`, () => mesa.agir("ficar", -1), "acao escura"));
          return focar(fileira.querySelector("button"));
        }
        dizer(`Ficar com ${minha}?`, recado ? `${recado}. Você pode trocar uma vez nesta rodada.` : `${mesa.rival} tem ${nomeDe(r.b.at(-1))}. Você pode trocar uma vez nesta rodada.`);
        pintarMaletas();
        const ficar = acao("Ficar com ele", () => mesa.agir("ficar", -1));
        pe.replaceChildren(h("div", { class: "decidir" }, ficar, acao("Trocar", () => { trocando = true; mostrada = null; decidir(); }, "acao escura grande")));
        focar(ficar);
      }

      // Enquanto a jogada vai para o banco, nada mais pode ser tocado.
      function travar(sim) { for (const b of [...fileira.querySelectorAll("button"), ...pe.querySelectorAll("button")]) b.disabled = sim; }
      return { passo, jogou, proxima, travar, dizer };
    }

    // No resultado: as 25 maletas, agora com o que valia cada uma.
    function oQueTinha(fim) {
      return h("details", { class: "lembrar" }, h("summary", null, "O que tinha em cada maleta"), h("ul", null, fim.rodadas.map((r) => h("li", null, h("strong", null, VAGA[R.FORMACAO[r.vaga]]),
        fim.maletas[r.vaga].map((_, k) => { const j = M.jogador(fim, r.vaga, k); return `${j.n} (${R.ficha(j, fim.disputa).texto})`; }).join(", ")))));
    }

    // Volta para a partida guardada, se houver. Devolve se voltou.
    function retomar() {
      const guardada = ler("maletas", null);
      if (guardada) guardada.tema = M.renovar(guardada.tema);
      if (!M.valida(guardada)) return false;
      m = guardada;
      if (m.aberta) telaPartida(); else telaTema();
      return true;
    }
    return { comecar, retomar, oQueTinha, mesaDeJogo, desenharMaletas };
  }

  raiz.MaletasTela = { criar };
})(window);
