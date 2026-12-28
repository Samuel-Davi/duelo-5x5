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

  function criar({ h, icone, comp, garantirTermos, iniciarComp, continuarComp }) {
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
          return caixa.replaceChildren(h("p", { class: "comp-placar" }, h("b", null, sinal(r.total - r.antes)), " ", icone("trofeu"), h("span", null, `${r.total} troféus`)),
            troca ? h("p", { class: "comp-arena" }, troca) : "");
        }
        const texto = { rede: "Sem internet. O resultado vai quando a conexão voltar, dentro dos 10 minutos.", prazo: "O prazo de 10 minutos acabou. A partida ficou como derrota.",
          outra: "Uma partida nova começou em outro aparelho. Esta ficou como derrota.", conta: "Entre na mesma conta para enviar o resultado.", recusado: "O banco recusou o resultado. A partida ficou como derrota." }[r.motivo];
        caixa.replaceChildren(h("p", null, texto), r.motivo === "rede" ? h("button", { class: "leve", type: "button", onclick: () => comp.reenviar().then(pintar) }, "Tentar agora") : "");
      };
      envio.then(pintar);
      return caixa;
    }

    return { jogar, treinar, enviar, desistir, faixaDoFim, RECADOS, PERDIDA };
  }

  raiz.CompetitivoTela = { criar };
})(this);
