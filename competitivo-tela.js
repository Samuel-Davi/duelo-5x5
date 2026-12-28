// As telas do modo competitivo. A rodada e os duelos são as do jogo (jogo.js); aqui fica o que é só do competitivo.
(function (raiz) {
  "use strict";
  const K = raiz.Competitivo, R = raiz.Regras, T = raiz.Trofeus;

  const RECADOS = {
    rede: "Precisa de internet para valer troféus.",
    recusado: "Não deu para começar. Tente de novo. Se continuar, confira a data e a hora do celular.",
    conta: "Entre na sua conta para valer troféus.",
    pendente: "O resultado da última partida ainda não foi enviado. Confira a internet e tente de novo.",
  };
  const PERDIDA = "Sua última partida ficou pela metade e contou como derrota.";

  function criar({ h, icone, cabeca, pagina, mostrar, menu, conta, botaoEntrar, aoTrocarConta, quandoSair, limparEndereco, ler, guardar, som, comp, garantirTermos, iniciarComp, continuarComp, jogarComputador, desenho, estreia, festejar, barraDeTrofeus, busca, abrirSalaComp }) {
    // ---------- Começar ----------
    let ocupado = false;
    // `aviso` recebe o recado quando a partida não começa.
    async function jogar(aviso) {
      if (ocupado) return;
      ocupado = true;
      try {
        if (!(await garantirTermos())) return;
        // Primeiro o que ficou por enviar: começar por cima faria o resultado se perder.
        if (await comp.pendente()) return aviso(RECADOS.pendente);
        const volta = await comp.retomar();
        if (volta.tipo === "continuar") return continuarComp(volta);
        if (volta.tipo === "perdida") return aviso(PERDIDA);
        const s = await comp.estado();
        if (!s.ok) return aviso(RECADOS[s.motivo]);
        if (s.aberta && !confirm("Há uma partida aberta em outro aparelho. Começar aqui encerra a de lá como derrota.")) return;
        await procurar();
      } finally { ocupado = false; }
    }
    // Dez segundos atrás de uma pessoa; sem ninguém, o robô. Cancelar aqui não custa nada.
    async function procurar() {
      let aqui = true, cancelar = false, resta = K.ESPERA / 1000;
      const numero = h("p", { class: "comp-contagem", "aria-hidden": "true" }, String(resta));
      const situacao = h("p", { role: "status" }, "Se ninguém aparecer, entra um robô.");
      const parar = h("button", { class: "acao segunda", type: "button", onclick: () => { cancelar = true; parar.disabled = true; situacao.textContent = "Cancelando..."; } }, "Cancelar");
      mostrar(pagina(cabeca("Competir"), h("section", { class: "comp-procura" }, h("h2", null, "Procurando adversário..."), numero, situacao), parar));
      limparEndereco();
      const relogio = setInterval(() => { resta = Math.max(0, resta - 1); numero.textContent = String(resta); }, 1000);
      quandoSair(() => { aqui = false; cancelar = true; clearInterval(relogio); });
      const b = await comp.procurar({ ...busca(), cancelado: () => cancelar, achou: () => {
        clearInterval(relogio);
        numero.textContent = "";
        parar.hidden = true;
        situacao.textContent = "Adversário encontrado. Entrando na sala...";
      } });
      clearInterval(relogio);
      // Quem saiu desta tela não é puxado de volta.
      if (!aqui) return;
      if (b.tipo === "cancelado" || (cancelar && b.tipo !== "pessoa")) return telaCompetir();
      if (b.tipo === "erro") return telaCompetir(RECADOS[b.motivo] || RECADOS.rede);
      if (b.tipo === "pessoa") return abrirSalaComp(b.sala, b.lado);
      // Daqui em diante a partida é gravada: não há mais o que cancelar.
      parar.hidden = true;
      numero.textContent = "";
      situacao.textContent = "Entrando o robô...";
      const r = await comp.comecar();
      if (!aqui) return;
      if (!r.ok) return telaCompetir(RECADOS[r.motivo]);
      iniciarComp(r.partida);
    }

    // ---------- Fim ----------
    // Manda o resultado na hora, sem esperar a animação dos duelos. `partida` é a do jogo.js; `eu`: { nome, time, tempo }.
    const enviar = (partida, eu) => comp.terminar(K.registroDe(partida, eu));
    // Sair no meio é derrota, qualquer que seja o time.
    const desistir = (partida, eu) => comp.terminar({ ...K.registroDe(partida, eu), r: "d" });
    // Contra pessoa o resultado sai da sala.
    const enviarSala = (sala, r) => comp.terminarSala(sala, r);
    // O pé do resultado de uma sala competitiva, no lugar da revanche.
    function acoesDaSala(envio) {
      const aviso = h("p", { class: "recado", role: "alert" });
      return [faixaDoFim(envio), h("button", { class: "acao", type: "button", onclick: () => jogar((texto) => (aviso.textContent = texto)) }, "Jogar outra"), aviso];
    }

    const sinal = (n) => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : "0");
    function trocaDeArena(antes, total) {
      const a = T.arenaDe(antes), b = T.arenaDe(total);
      return a === b ? null : `Você ${total > antes ? "subiu" : "caiu"} para a ${b.nome}.`;
    }
    // Primeira vez em uma arena: festa de tela cheia, depois de a pessoa ver o resultado. "compArena" guarda, por conta, a mais alta já comemorada.
    function talvezFesta({ antes, total }, caixa) {
      const eu = conta.atual();
      if (!eu) return;
      const vistas = ler("compArena", {}), nova = estreia(antes, total, vistas[eu.uid]), marcar = (de) => guardar("compArena", { ...ler("compArena", {}), [eu.uid]: de });
      if (!nova) return;
      // Quem sair antes da festa ainda a vê na próxima vitória.
      if (vistas[eu.uid] === undefined) marcar(T.arenaDe(antes).de);
      let fechar = () => clearTimeout(espera);
      const espera = setTimeout(() => {
        if (!caixa.isConnected) return;
        marcar(nova.de);
        fechar = festejar({ h, icone }, total);
        som.vitoria();
      }, 1400);
      quandoSair(() => fechar());
    }
    // O quadro de troféus do resultado. `envio` é a promessa de enviar(); num treino guardado de antes da v=27 não há envio.
    function faixaDoFim(envio) {
      const caixa = h("div", { class: "comp-fim", role: "status" });
      if (!envio) {
        caixa.append(h("p", null, "Treino: não vale troféus."));
        return caixa;
      }
      caixa.append(h("p", null, "Enviando o resultado..."));
      const pintar = (r) => {
        if (r === "fora") return (caixa.hidden = true);
        if (r === "naovale") return caixa.replaceChildren(h("p", null, "Esta partida não entrou nos troféus."));
        if (!r) return caixa.replaceChildren(h("p", null, "Resultado enviado."));
        if (r.ok) {
          const troca = trocaDeArena(r.antes, r.total);
          talvezFesta(r, caixa);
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

    async function telaCompetir(mensagem) {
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
      let total = guardado && guardado.uid === eu.uid ? guardado.t : null;
      let quadro = quadroDaArena(total);
      const salvo = () => { const c = ler("comp", null); return c && c.uid === eu.uid; };
      const recado = h("p", { class: "recado", role: "alert" }, typeof mensagem === "string" ? mensagem : null), contagem = h("p", { class: "comp-hoje" });
      const botao = h("button", { class: "acao grande", type: "button", onclick: () => {
        recado.textContent = "";
        jogar((texto) => { recado.textContent = texto; atualizar(); });
      } });
      const rotular = () => (botao.textContent = salvo() ? "Continuar a partida" : "Jogar");
      async function atualizar() {
        const s = await comp.estado();
        if (!aqui || !conta.atual() || conta.atual().uid !== eu.uid) return;
        if (!s.ok) { contagem.textContent = ""; if (!recado.textContent) recado.textContent = RECADOS.rede; return rotular(); }
        total = s.t;
        const novo = quadroDaArena(total);
        quadro.replaceWith(novo);
        quadro = novo;
        contagem.textContent = `Hoje: ${s.hoje} ${s.hoje === 1 ? "partida" : "partidas"}`;
        rotular();
      }
      rotular();
      montar(quadro, botao, contagem, recado,
        h("div", { class: "comp-atalhos" }, h("button", { class: "acao segunda", type: "button", onclick: telaRanking }, "Ranking geral"), h("button", { class: "acao segunda", type: "button", onclick: telaPartidas }, "Minhas partidas")),
        h("p", { class: "comp-regra" }, REGRA));
      // Um resultado que não chegou ao banco vai primeiro, para o total já aparecer certo.
      await comp.reenviar();
      if (aqui) atualizar();
    }

    // ---------- Ranking geral ----------
    // Uma tela dentro da aba, com volta para o Competir. `estaAqui()` diz se ela ainda está na frente.
    function subtela(titulo, ...corpo) {
      let aqui = true;
      mostrar(pagina(cabeca(titulo, telaCompetir, "Competir"), ...corpo));
      menu("competir");
      aoTrocarConta(() => telaCompetir());
      quandoSair(() => { aqui = false; });
      return () => aqui;
    }
    const tentarDeNovo = (texto, tela) => [h("p", null, texto), h("button", { class: "acao segunda", type: "button", onclick: tela }, "Tentar de novo")];
    const STATUS = { confere: "Confere", nao: "Não confere", sem: "Sem conferir" };
    const SEM_RANKING = { semjogo: "Jogue uma partida valendo antes de entrar no ranking.", rede: "Precisa de internet.", recusado: "Não deu para entrar no ranking." };

    async function telaRanking() {
      const eu = conta.atual();
      if (!eu) return telaCompetir();
      const marcar = h("input", { type: "checkbox", disabled: true }), retorno = h("p", { class: "recado", role: "status" });
      const corpo = h("div", { class: "comp-lista" }, h("p", null, "Carregando...")), anuncio = h("p", { class: "so-leitor", role: "status" });
      const aqui = subtela("Ranking geral",
        h("section", { class: "bloco" }, h("label", { class: "caixa-aceite" }, marcar, h("span", null, "Aparecer no ranking")),
          h("p", { class: "comp-visivel" }, "Quem tem conta passa a ver seu nome no jogo, seus troféus, vitórias e derrotas, e os times e horários das suas últimas 20 partidas."), retorno),
        h("p", { class: "comp-aviso" }, "Sem garantia contra trapaça."), corpo, anuncio);

      let carga = 0;
      async function carregar() {
        const vez = ++carga, r = await comp.ranking();
        if (!aqui() || vez !== carga) return;
        if (!r.ok) return corpo.replaceChildren(...tentarDeNovo("Precisa de internet para ver o ranking.", telaRanking));
        if (!r.lista.length) return corpo.replaceChildren(h("p", null, "Ainda não há ninguém no ranking."));
        const linhas = r.lista.map((x) => {
          const estado = h("small", null, "Tocar para conferir");
          const conferir = async () => {
            estado.textContent = "Conferindo...";
            const c = await comp.conferirPessoa(x.uid);
            estado.textContent = c.ok ? STATUS[c.status] : c.motivo === "rede" ? "Tocar para conferir" : STATUS.sem;
          };
          const li = h("li", { class: x.eu ? "eu" : null }, h("b", { class: "lugar" }, `${x.posicao}º`),
            h("span", null, h("button", { class: "comp-quem", type: "button", onclick: async () => { await conferir(); anuncio.textContent = `${x.nome}: ${estado.textContent}`; } }, x.nome, estado)),
            h("b", { class: "total" }, String(x.t), h("span", { class: "so-leitor" }, " troféus")));
          return { li, conferir };
        });
        corpo.replaceChildren(h("ol", { class: "ranking" }, linhas.map((l) => l.li)));
        // Os dez primeiros são conferidos sozinhos, um de cada vez.
        for (const l of linhas.slice(0, 10)) {
          if (!aqui() || vez !== carga) return;
          await l.conferir();
        }
      }

      marcar.addEventListener("change", async () => {
        marcar.disabled = true;
        retorno.textContent = "";
        const r = await (marcar.checked ? comp.entrarNoRanking() : comp.sairDoRanking());
        if (!r.ok) { marcar.checked = !marcar.checked; retorno.textContent = SEM_RANKING[r.motivo] || SEM_RANKING.rede; }
        marcar.disabled = false;
        if (r.ok) carregar();
      });

      await comp.reenviar();
      const s = await comp.estado();
      if (!aqui()) return;
      if (s.ok) {
        marcar.checked = Boolean(s.ranking);
        marcar.disabled = false;
        // O nome no jogo mudou depois de entrar no ranking.
        if (s.ranking && s.ranking.nome !== eu.nome) await comp.entrarNoRanking();
      }
      carregar();
    }

    // ---------- Minhas partidas ----------
    const RESULTADO = { v: "Vitória", d: "Derrota", e: "Empate" };
    const quando = (em) => new Date(em).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
    async function telaPartidas() {
      if (!conta.atual()) return telaCompetir();
      const corpo = h("div", { class: "comp-lista" }, h("p", null, "Carregando..."));
      const aqui = subtela("Minhas partidas", corpo, h("p", { class: "comp-regra" }, "Partida que ficou pela metade conta como derrota e não aparece aqui."));
      await comp.reenviar();
      const r = await comp.minhasPartidas();
      if (!aqui()) return;
      if (!r.ok) return corpo.replaceChildren(...tentarDeNovo("Precisa de internet para ver as partidas.", telaPartidas));
      if (!r.partidas.length) return corpo.replaceChildren(h("p", null, "Você ainda não jogou no Competir."));
      corpo.replaceChildren(h("ol", { class: "ranking comp-partidas" }, r.partidas.map((p) => h("li", null,
        h("span", null, p.placar ? `${RESULTADO[p.r]} por ${p.placar.a} a ${p.placar.b}` : RESULTADO[p.r],
          h("small", null, p.rival ? `Contra ${p.rival}, robô nível ${p.nivel}` : "Contra uma pessoa"), h("small", null, quando(p.em))),
        h("b", { class: "total" }, sinal(p.mudou), h("span", { class: "so-leitor" }, " troféus"))))));
    }

    return { telaCompetir, jogar, enviar, desistir, enviarSala, acoesDaSala, faixaDoFim, RECADOS, PERDIDA };
  }

  raiz.CompetitivoTela = { criar };
})(typeof window !== "undefined" ? window : globalThis);
