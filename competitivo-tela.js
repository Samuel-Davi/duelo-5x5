// As telas do modo competitivo. A rodada e os duelos são as do jogo (jogo.js); aqui fica o que é só do competitivo.
(function (raiz) {
  "use strict";
  const K = raiz.Competitivo, R = raiz.Regras, T = raiz.Trofeus;

  const RECADOS = {
    rede: "Precisa de internet para valer troféus.",
    limite: "Hoje você já jogou as 10 partidas que valem. Amanhã tem mais.",
    recusado: "Não deu para começar. Tente de novo. Se continuar, confira a data e a hora do celular.",
    conta: "Entre na sua conta para valer troféus.",
  };
  const PERDIDA = "Sua última partida ficou pela metade e contou como derrota.";

  function criar({ h, icone, cabeca, pagina, mostrar, menu, conta, botaoEntrar, aoTrocarConta, quandoSair, limparEndereco, ler, comp, garantirTermos, iniciarComp, continuarComp, jogarComputador, desenho, barraDeTrofeus }) {
    // ---------- Começar ----------
    let ocupado = false;
    // `aviso` recebe o recado quando a partida não começa.
    async function jogar(aviso) {
      if (ocupado) return;
      ocupado = true;
      try {
        if (!(await garantirTermos())) return;
        const volta = await comp.retomar();
        if (volta.tipo === "continuar") return continuarComp(volta);
        if (volta.tipo === "perdida") return aviso(PERDIDA);
        const s = await comp.estado();
        if (!s.ok) return aviso(RECADOS[s.motivo]);
        if (s.aberta && !confirm("Há uma partida aberta em outro aparelho. Começar aqui encerra a de lá como derrota.")) return;
        const r = await comp.comecar();
        if (!r.ok) return aviso(RECADOS[r.motivo]);
        iniciarComp(r.partida);
      } finally { ocupado = false; }
    }
    // Sem valer: a mesma partida, sem gravar nada.
    function treinar(trofeus = 0) {
      const semente = `treino:${Math.random()}`;
      iniciarComp({ ...K.partidaDe(semente, trofeus), antes: trofeus, treino: true });
    }

    // ---------- Fim ----------
    // Manda o resultado na hora, sem esperar a animação dos duelos. `partida` é a do jogo.js; `eu`: { nome, time, tempo }.
    const enviar = (partida, eu) => comp.terminar(K.registroDe(partida, eu));
    // Sair no meio é derrota, qualquer que seja o time.
    const desistir = (partida, eu) => comp.terminar({ ...K.registroDe(partida, eu), r: "d" });

    const sinal = (n) => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : "0");
    function trocaDeArena(antes, total) {
      const a = T.arenaDe(antes), b = T.arenaDe(total);
      return a === b ? null : `Você ${total > antes ? "subiu" : "caiu"} para a ${b.nome}.`;
    }
    // O quadro de troféus do resultado. `envio` é a promessa de enviar(); no treino não há envio.
    function faixaDoFim(envio) {
      const caixa = h("div", { class: "comp-fim", role: "status" });
      if (!envio) {
        caixa.append(h("p", null, "Treino: não vale troféus."));
        return caixa;
      }
      caixa.append(h("p", null, "Enviando o resultado..."));
      const pintar = (r) => {
        if (!r) return caixa.replaceChildren(h("p", null, "Resultado enviado."));
        if (r.ok) {
          const troca = trocaDeArena(r.antes, r.total);
          return caixa.replaceChildren(h("p", { class: "comp-placar" }, r.total === r.antes ? null : h("b", null, sinal(r.total - r.antes)), " ", icone("trofeu"), h("span", null, `${r.total} troféus`)),
            troca ? h("p", { class: "comp-arena" }, troca) : "");
        }
        const texto = { rede: "Sem internet. O resultado vai quando a conexão voltar, dentro dos 10 minutos.", prazo: "O prazo de 10 minutos acabou. A partida ficou como derrota.",
          outra: "Uma partida nova começou em outro aparelho. Esta ficou como derrota.", conta: "Entre na mesma conta para enviar o resultado.", recusado: "O banco recusou o resultado. A partida ficou como derrota." }[r.motivo];
        caixa.replaceChildren(h("p", null, texto), r.motivo === "rede" ? h("button", { class: "leve", type: "button", onclick: () => comp.reenviar().then(pintar) }, "Tentar agora") : "");
      };
      envio.then(pintar);
      return caixa;
    }

    // ---------- A aba Competir ----------
    const faltam = (n) => `${n === 1 ? "Falta 1 troféu" : `Faltam ${n} troféus`}`;
    // A arena desenhada, o total e quanto falta para a próxima. `t` null: ainda não se sabe.
    function quadroDaArena(t) {
      const arena = T.arenaDe(t || 0), prox = T.ARENAS[T.ARENAS.indexOf(arena) + 1];
      return h("section", { class: "comp-quadro" }, h("div", { class: "comp-cena" }, desenho(arena.nome)),
        h("div", { class: "comp-dados" }, h("div", { class: "comp-nome" }, h("h2", null, `Arena ${arena.nome}`),
          t === null ? null : h("p", { class: "comp-total" }, icone("trofeu"), String(t), h("span", { class: "so-leitor" }, " troféus"))),
        t === null ? null : barraDeTrofeus({ mudou: 0, agora: t, arena: arena.nome }),
        t === null ? null : h("p", null, prox ? `${faltam(prox.de - t)} para a arena ${prox.nome}.` : "Você chegou à arena mais alta.")));
    }
    const REGRA = `Vitória dá +${K.VITORIA} e derrota tira ${K.DERROTA}. A derrota sai quando a partida começa e volta se você vencer ou empatar.`;

    async function telaCompetir() {
      limparEndereco();
      const eu = conta.atual();
      let aqui = true;
      const montar = (...corpo) => {
        mostrar(pagina(cabeca("Competir"), ...corpo));
        menu("competir");
        aoTrocarConta(() => telaCompetir());
        quandoSair(() => { aqui = false; });
      };
      if (!eu) {
        const retorno = h("p", { role: "status" });
        return montar(quadroDaArena(null),
          h("p", null, "Cada partida vale troféus de arena, contra uma pessoa ou contra um robô. Precisa de conta e de internet."),
          conta.ligada ? botaoEntrar("acao grande", "Entrar com o Google", retorno) : h("p", null, "Abra o jogo pelo site para entrar."), retorno,
          h("button", { class: "acao segunda", type: "button", onclick: jogarComputador }, "Jogar contra o computador"),
          h("p", { class: "nota-local" }, "Contra o computador não vale troféus."));
      }
      const guardado = ler("compEu", null);
      let total = guardado && guardado.uid === eu.uid ? guardado.t : null, hoje = 0;
      let quadro = quadroDaArena(total);
      const salvo = () => { const c = ler("comp", null); return c && c.uid === eu.uid; };
      const recado = h("p", { class: "recado", role: "alert" }), contagem = h("p", { class: "comp-hoje" });
      const botao = h("button", { class: "acao grande", type: "button", onclick: () => {
        recado.textContent = "";
        if (hoje >= K.POR_DIA && !salvo()) return treinar(total || 0);
        jogar((texto) => { recado.textContent = texto; atualizar(); });
      } });
      const rotular = () => (botao.textContent = salvo() ? "Continuar a partida" : hoje >= K.POR_DIA ? "Treinar sem valer" : "Jogar");
      async function atualizar() {
        const s = await comp.estado();
        if (!aqui || !conta.atual() || conta.atual().uid !== eu.uid) return;
        if (!s.ok) { contagem.textContent = ""; if (!recado.textContent) recado.textContent = RECADOS.rede; return rotular(); }
        total = s.t;
        hoje = s.hoje;
        const novo = quadroDaArena(total);
        quadro.replaceWith(novo);
        quadro = novo;
        contagem.textContent = hoje >= K.POR_DIA ? `Hoje: ${K.POR_DIA} de ${K.POR_DIA} valendo. Amanhã tem mais.` : `Hoje: ${hoje} de ${K.POR_DIA} valendo`;
        rotular();
      }
      rotular();
      montar(quadro, botao, contagem, recado, h("p", { class: "comp-regra" }, REGRA));
      // Um resultado que não chegou ao banco vai primeiro, para o total já aparecer certo.
      await comp.reenviar();
      if (aqui) atualizar();
    }

    return { telaCompetir, jogar, treinar, enviar, desistir, faixaDoFim, RECADOS, PERDIDA };
  }

  raiz.CompetitivoTela = { criar };
})(this);
