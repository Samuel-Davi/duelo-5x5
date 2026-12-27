// Telas do modo Maletas. As regras ficam em maletas.js; as ferramentas vêm de jogo.js.
(function (raiz) {
  "use strict";
  const R = raiz.Regras, M = raiz.Maletas;

  function criar({ h, botao, icone, Cena, Camisa, VAGA, NIVEIS, EXPLICACAO, som, mostrar, avisar, depois, ler, guardar, quadrado, marca, botaoDeSom, vence, mais, telaInicio, telaDuelos }) {
    let m = null;
    const salvar = () => guardar("maletas", m);
    // Tempo para a pessoa ver o que o computador fez.
    const PAUSA = 1100;
    const tema = () => M.temas.get(m.tema);
    const minuscula = (v) => VAGA[v].toLowerCase();
    const nomeDe = (k) => M.jogador(m, m.rodadas.at(-1).vaga, k).n;

    // ---------- Antes da partida ----------
    function comecar({ nivel, disputa }) {
      guardar("partida", null);
      nova({ nivel, disputa });
      telaTema();
    }
    function nova({ nivel, disputa }) {
      const recentes = ler("temas", []), id = M.sortearTema(Math.random, Array.isArray(recentes) ? recentes : []);
      guardar("temas", [id, ...(Array.isArray(recentes) ? recentes : [])].slice(0, 12));
      m = M.criar({ tema: id, nivel, disputa });
      m.aberta = false;
      salvar();
    }
    function telaTema() {
      const titulo = h("h1", { id: "tema-titulo", tabindex: "-1" }, tema().titulo);
      const linha = (i, texto) => h("li", null, icone(i), h("span", null, texto));
      const jogar = h("button", { class: "acao grande", type: "button", onclick: () => { som.apito(); m.aberta = true; salvar(); telaPartida(); } }, "Começar");
      mostrar(h("section", { class: "tela tela-modo", "aria-labelledby": "tema-titulo" }, Cena.ginasio(),
        h("header", { class: "topo-jogo" }, quadrado("fechar", "Sair", sair), marca(), botaoDeSom()),
        h("div", { class: "modo-corpo" },
          h("div", { class: "quadro-modo" }, titulo, h("p", null, "É quem pode estar dentro das maletas."),
            h("button", { class: "leve", type: "button", onclick: () => { nova(m); telaTema(); } }, "Sortear outro tema")),
          h("ul", { class: "modo-detalhes" },
            linha("trofeu", `${vence(m.disputa)}. ${EXPLICACAO[m.disputa]}`),
            linha("maleta", "Cinco maletas por rodada, todas da mesma posição"),
            linha("mudar", "Você pode trocar de maleta uma vez na partida"),
            linha("pc", `Computador no nível ${NIVEIS[m.nivel].toLowerCase()}`))),
        h("div", { class: "pe" }, jogar)));
      avisar(`Tema: ${tema().titulo}. ${vence(m.disputa)}.`);
      jogar.focus({ preventScroll: true });
    }

    // ---------- Partida ----------
    function sair() {
      if (m.aberta && !confirm("Sair da partida? O que você jogou até aqui será perdido.")) return;
      m = null;
      guardar("maletas", null);
      telaInicio();
    }

    function terminar() {
      const fim = m, eu = { nome: ler("nome", ""), time: M.time(m, "a"), tempo: 0 }, rival = { nome: "Computador", time: M.time(m, "b"), tempo: 0 };
      m = null;
      guardar("maletas", null);
      guardar("ultimoTime", eu.time);
      telaDuelos({ modo: "pc", maletas: fim, nivel: fim.nivel, disputa: fim.disputa, ids: [], eu, rival }, true);
    }

    // Uma tela só para a rodada inteira: as peças mudam no lugar, e o foco segue a jogada.
    function telaPartida() {
      const titulo = h("h1"), meu = h("ol", { class: "escalacao" }), dele = h("ol", { class: "escalacao" });
      const chamada = h("h2", { class: "chamada-maleta", tabindex: "-1" }), sub = h("p", { class: "sub-maleta" });
      const mesa = h("div", { class: "maletas" }), pe = h("div", { class: "pe pe-maletas" });
      let mostrada = null, trocando = false;
      mostrar(h("div", { class: "tela jogada tela-maletas" }, Cena.ginasio(),
        h("header", { class: "topo-jogo" }, titulo, quadrado("fechar", "Sair", sair)),
        h("div", { class: "times" }, h("b", null, "Você"), meu, h("b", null, icone("pc"), h("span", { class: "so-leitor" }, "Computador")), dele),
        h("p", { class: "tema" }, h("span", null, tema().titulo)),
        chamada, sub, mesa, pe));

      function pintarTime(lista, quem) {
        const time = M.time(m, quem), r = m.rodadas.at(-1), novo = r.vaga !== null && r[quem].length ? time.at(-1) : null;
        const itens = m.rodadas.filter((x) => x.vaga !== null && x[quem].length);
        lista.replaceChildren(...R.FORMACAO.map((v, i) => {
          const k = itens.findIndex((x) => x.vaga === i), j = k >= 0 ? time[k] : null;
          return h("li", { class: j ? (j === novo ? "novo" : null) : i === r.vaga ? "vaga novo" : "vaga" }, h("span", { class: "assento" }, botao(i, j && j.s)), h("span", null, j ? j.n : VAGA[v]));
        }));
      }

      // `toque`: o que a maleta faz ao ser tocada; sem ele, ela só está ali.
      function pintarMaletas(toque, tudo) {
        const r = m.rodadas.at(-1);
        mesa.replaceChildren(...Array.from({ length: M.POR_RODADA }, (_, k) => {
          const quem = r.a.includes(k) ? "a" : r.b.includes(k) ? "b" : null, vale = quem && r[quem].at(-1) === k, aberta = quem || tudo;
          const dono = !quem ? "Ninguém pegou" : vale ? (quem === "a" ? "Você" : "Computador") : quem === "a" ? "Você trocou" : "Ele trocou";
          const dentro = aberta ? [h("span", { class: "dentro" }, botao(r.vaga, M.jogador(m, r.vaga, k).s)), h("b", null, nomeDe(k)), h("small", null, dono)]
            : [h("span", { class: "alca" }), h("span", { class: "casco" }, Camisa.numero(k + 1))];
          const classe = `maleta${aberta ? " aberta" : ""}${vale ? ` de-${quem}` : ""}${quem && !vale ? " largada" : ""}${k === mostrada ? " abriu" : ""}`;
          return aberta || !toque ? h("div", { class: classe, role: aberta ? null : "img", "aria-label": aberta ? null : `Maleta ${k + 1}, fechada` }, dentro)
            : h("button", { class: classe, type: "button", "aria-label": `Abrir a maleta ${k + 1}`, onclick: () => toque(k) }, dentro);
        }));
      }

      const acao = (texto, fazer, classe = "acao grande") => h("button", { class: classe, type: "button", onclick: fazer }, texto);
      function dizer(grande, pequeno = "") {
        chamada.textContent = grande;
        sub.textContent = pequeno;
        avisar(`${grande}. ${pequeno}`);
      }
      // O foco vai para o que a pessoa pode fazer agora; sem nada a fazer, para o recado.
      const focar = (e) => (e || chamada).focus({ preventScroll: true });

      function abriu(quem, k) {
        mostrada = k;
        som.ponto();
        return `${quem === "a" ? "Você abriu" : "O computador abriu"} a ${k + 1}: ${nomeDe(k)}`;
      }

      function passo(recado = "") {
        salvar();
        const { quem, acao: falta } = M.vez(m), r = m.rodadas.at(-1), n = m.rodadas.length, v = r.vaga === null ? null : R.FORMACAO[r.vaga];
        titulo.textContent = `Rodada ${n} de ${R.RODADAS}: ${mais(m.disputa)}`;
        pintarTime(meu, "a");
        pintarTime(dele, "b");
        pe.replaceChildren();
        mesa.hidden = v === null;
        if (quem === "b") return vezDele(falta, recado);

        if (falta === "vaga") {
          dizer("Escolha a posição", n === 1 ? "Você começa. Os dois abrem maletas da mesma posição." : "Nesta rodada você começa.");
          const faltam = M.vagasQueFaltam(m), tipos = [...new Set(faltam.map((i) => R.FORMACAO[i]))];
          pe.replaceChildren(h("div", { class: "posicoes-livres" }, tipos.map((t) => acao(VAGA[t], () => { M.escolherVaga(m, "a", faltam.find((i) => R.FORMACAO[i] === t)); passo(); }, "acao"))));
          return focar(pe.querySelector("button"));
        }
        if (falta === "abrir") {
          dizer("Abra uma maleta", recado || `Em cada uma há um ${minuscula(v)}.`);
          pintarMaletas((k) => { M.abrir(m, "a", k); passo(abriu("a", k)); });
          return focar(mesa.querySelector("button"));
        }
        if (falta === "decidir") {
          if (trocando) {
            dizer("Abra outra maleta", `${nomeDe(r.a[0])} fica para trás.`);
            pintarMaletas((k) => { trocando = false; M.trocar(m, "a", k); passo(abriu("a", k)); });
            pe.replaceChildren(acao(`Ficar com ${nomeDe(r.a[0])}`, () => { trocando = false; M.ficar(m, "a"); mostrada = null; passo(); }, "acao escura"));
            return focar(mesa.querySelector("button"));
          }
          dizer(nomeDe(r.a[0]), "Quer ficar com ele? Só dá para trocar uma vez na partida.");
          pintarMaletas();
          const ficar = acao("Ficar com ele", () => { M.ficar(m, "a"); mostrada = null; passo(); });
          pe.replaceChildren(h("div", { class: "decidir" }, ficar, acao("Trocar", () => { trocando = true; mostrada = null; passo(); }, "acao escura grande")));
          return focar(ficar);
        }
        // Todas as maletas abertas. Quem acabou de abrir ainda vê a jogada antes das outras.
        const revelar = () => {
          mostrada = null;
          dizer("O que tinha em cada uma", `${{ forca: "A nota", antigo: "O ano de nascimento" }[m.disputa] || "A altura"} de cada um aparece nos duelos.`);
          pintarMaletas(null, true);
          mesa.classList.add("todas");
          const seguir = falta === "fim" ? acao("Ver os duelos", terminar) : acao("Próxima rodada", () => { M.proxima(m); mesa.classList.remove("todas"); passo(); });
          pe.replaceChildren(seguir);
          focar(seguir);
        };
        if (!recado) return revelar();
        dizer(recado);
        pintarMaletas();
        focar();
        depois(PAUSA * 1.3, revelar);
      }

      function vezDele(falta, recado) {
        const v = m.rodadas.at(-1).vaga;
        if (v !== null) pintarMaletas();
        dizer(recado || { vaga: "O computador escolhe a posição", abrir: "Vez do computador", decidir: "O computador está pensando" }[falta]);
        focar();
        depois(recado ? PAUSA * 1.3 : PAUSA, () => {
          const fez = M.computador(m), r = m.rodadas.at(-1);
          if (fez === "vaga") passo(`O computador escolheu ${minuscula(R.FORMACAO[r.vaga])}`);
          else if (fez === "abrir") passo(abriu("b", r.b.at(-1)));
          else if (fez === "trocar") passo(abriu("b", r.b.at(-1)).replace("abriu", "trocou e abriu"));
          else { mostrada = null; passo(`O computador ficou com ${nomeDe(r.b.at(-1))}`); }
        });
      }
      passo();
    }

    // No resultado: as 25 maletas, agora com o que valia cada uma.
    function oQueTinha(fim) {
      return h("details", { class: "lembrar" }, h("summary", null, "O que tinha em cada maleta"), h("ul", null, fim.rodadas.map((r) => h("li", null, h("strong", null, VAGA[R.FORMACAO[r.vaga]]),
        fim.maletas[r.vaga].map((_, k) => { const j = M.jogador(fim, r.vaga, k); return `${j.n} (${R.ficha(j, fim.disputa).texto})`; }).join(", ")))));
    }

    // Volta para a partida guardada, se houver. Devolve se voltou.
    function retomar() {
      const guardada = ler("maletas", null);
      if (!M.valida(guardada)) return false;
      m = guardada;
      if (m.aberta) telaPartida(); else telaTema();
      return true;
    }
    return { comecar, retomar, oQueTinha };
  }

  raiz.MaletasTela = { criar };
})(window);
