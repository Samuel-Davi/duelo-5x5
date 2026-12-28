// Telas de assistir: "Jogando agora" no grupo e a partida de quem assiste. Recebe de jogo.js as ferramentas de tela.
// Nada aqui grava na partida. O único que grava é o sinal de quem está jogando (`sinal`), usado por vivo-tela.js.
(function (raiz) {
  "use strict";
  const R = raiz.Regras, V = raiz.Vivo, A = raiz.Assistir;
  const OLHAR = 2000, LISTA = 5000, PARADA = 90000;

  function criar({ h, cabeca, pagina, botao, vestir, veste, mostrar, avisar, quandoSair, aCada, ler, telaDuelos, conta, banco, bancoUrl, rotuloDe, vence }) {
    const cliente = V.criar({ banco, pessoa: conta.atual, url: bancoUrl });
    const lista = A.criar({ banco, pessoa: conta.atual, agora: cliente.agoraServidor });
    const btn = (classe, texto, onclick) => h("button", { class: classe, type: "button", onclick }, texto);

    // Repete `olhar` enquanto a tela está aberta e à vista, um de cada vez.
    function repetir(ms, olhar) {
      let aqui = true, ocupado = false;
      const vez = async () => {
        if (!aqui || ocupado || document.hidden) return;
        ocupado = true;
        try { await olhar(() => aqui); } catch { /* sem internet: tenta na próxima */ }
        ocupado = false;
      };
      aCada(ms, vez);
      document.addEventListener("visibilitychange", vez);
      quandoSair(() => { aqui = false; document.removeEventListener("visibilitychange", vez); });
      vez();
    }

    // Mostra em `caixa` as partidas do grupo em andamento, e some quando não há nenhuma. Chamar depois de mostrar a tela.
    function partidas(caixa, gid, voltar) {
      if (!conta.atual()) return;
      // A sala em que esta pessoa está jogando não entra na lista dela.
      const ver = lista.leitor(gid, (ler("vivoSala", null) || {}).sala);
      let pintado = "";
      repetir(LISTA, async (aqui) => {
        const achadas = await ver(), chave = JSON.stringify(achadas);
        if (!aqui() || !achadas || chave === pintado) return;
        pintado = chave;
        if (!achadas.length) return caixa.replaceChildren();
        caixa.replaceChildren(h("section", { class: "seus-duelos desafios" }, h("h2", null, "Jogando agora"), h("ul", null, achadas.map((p) => {
          const quem = p.nomes.join(" x ");
          return h("li", { class: "novo" }, h("span", null, quem, h("small", null, `Rodada ${p.rodada} de ${V.RODADAS}. ${vence(p.disputa)}.`)),
            h("button", { type: "button", "aria-label": `Assistir ${quem}`, onclick: () => assistir(p.sala, voltar) }, "Assistir"));
        }))));
      });
    }

    function assistir(sala, voltar) {
      const olhar = A.plateia(cliente, sala);
      const area = h("div", { class: "pilha assistindo" }, h("p", { role: "status" }, "Abrindo a partida..."));
      let pintado = "", mudou = Date.now(), parou = false, rodadaFalada = 0;
      mostrar(pagina(cabeca("Assistindo", voltar, "Grupo"), area));

      const aviso = (texto, ...resto) => { pintado = ""; area.replaceChildren(h("p", { role: "status" }, texto), ...resto); };
      const voltarAoGrupo = () => btn("acao", "Voltar ao grupo", voltar);

      async function mostrarResultado(aqui) {
        const res = await cliente.lerResultado(sala);
        if (!aqui()) return;
        if (!res.ok) return aviso("A partida acabou. Buscando o resultado...", voltarAoGrupo());
        const { times, abandono } = res;
        telaDuelos({ modo: "assistindo", neutro: true, eu: times.a, rival: times.b, abandono, disputa: res.vivo.disputa, pacote: res.vivo.pacote,
          clube: Boolean(res.vivo.clube), ids: res.ids, acoes: () => [voltarAoGrupo()] }, false);
      }

      // Uma escolha revelada: o nome e a nota, ou por que a vaga ficou vazia.
      const escolha = (res, disputa) => (res.item
        ? [h("strong", null, res.item.n), h("b", null, R.ficha(res.item, disputa).texto)]
        : [h("strong", null, res.motivo === "passou" ? "Passou" : res.motivo === "invalido" ? "Vaga vazia" : "Tempo esgotado")]);

      function pintar(visto) {
        const { vivo, rodadas, ids, lances, trava } = visto, r = rodadas - 1;
        const nomes = [vivo.jogadores.a, vivo.jogadores.b].map((j) => R.limparNome(j && j.nome, 24) || "Jogador");
        const disputa = R.disputaDe(vivo.disputa);
        // Só as rodadas com as respostas já lidas, em sequência: a conferência de uma depende das anteriores.
        let lidas = 0;
        while (lidas < ids.length && lances[lidas]) lidas++;
        const times = V.montarTimes(vivo, ids.slice(0, lidas), lances, trava);
        const atual = (vivo.rodadas || [])[r] || {}, s = ids[r] && R.sorteioDe(ids[r]);
        const situacao = (lado) => (atual.pronto && atual.pronto[lado] ? "Já respondeu" : atual.extra && atual.extra[lado] ? "Pensando, com 5 s a mais" : "Pensando...");
        const lados = (i) => h("ul", { class: "assistindo-lados" }, ["a", "b"].map((lado, k) => {
          const res = times.rodadas[i] && times.rodadas[i][lado], j = res && res.item;
          return h("li", null, h("span", { class: "dono" }, nomes[k]), j ? botao(R.FORMACAO.indexOf(j.v), veste(j)) : null,
            ...(res ? escolha(res, disputa) : [h("em", null, situacao(lado))]));
        }));
        const antigas = Array.from({ length: Math.min(r, lidas) }, (_, i) => r - 1 - i).filter((i) => i >= 0 && times.rodadas[i]);

        area.replaceChildren(
          h("h2", { class: "assistindo-quem" }, `${nomes[0]} x ${nomes[1]}`),
          h("p", { class: "assistindo-rodada" }, `Rodada ${r + 1} de ${V.RODADAS}. ${vence(disputa)}.`),
          s ? h("div", { class: "maquina" }, vestir(s, { emPe: true, n: r + 1 }).caixa, h("p", null, rotuloDe(s))) : null,
          lados(r),
          antigas.length ? h("section", { class: "assistindo-antes" }, h("h3", null, "Rodadas encerradas"), antigas.map((i) => h("div", null, h("p", null, `Rodada ${i + 1}: ${rotuloDe(R.sorteioDe(ids[i]))}`), lados(i)))) : null,
        );
        if (rodadaFalada !== r + 1) { rodadaFalada = r + 1; avisar(`Rodada ${r + 1}. ${s ? rotuloDe(s) : ""}`); }
      }

      repetir(OLHAR, async (aqui) => {
        if (parou) return;
        const visto = await olhar();
        if (!aqui()) return;
        if (!visto.ok) {
          if (visto.rede) return aviso("Sem conexão agora. Tentando de novo...", voltarAoGrupo());
          parou = true;
          return aviso("Não deu para abrir esta partida.", voltarAoGrupo());
        }
        if (visto.vivo.estado === "fim") return mostrarResultado(aqui);
        const chave = JSON.stringify([visto.vivo.rodadas, visto.ids, Object.keys(visto.lances)]);
        if (chave !== pintado) { pintar(visto); pintado = chave; mudou = Date.now(); }
        // Os dois saíram e nada anda: para de pedir, para não gastar a internet de ninguém.
        else if (Date.now() - mudou > PARADA) {
          parou = true;
          aviso("A partida parou. Os jogadores saíram.", btn("acao segunda", "Olhar de novo", () => { parou = false; mudou = Date.now(); }), voltarAoGrupo());
        }
      });
    }

    // Para vivo-tela.js: avisa o grupo de que esta partida está correndo.
    const sinal = (sala) => A.sinalizar(lista, sala);

    return { partidas, assistir, sinal };
  }

  raiz.AssistirTela = { criar };
})(window);
