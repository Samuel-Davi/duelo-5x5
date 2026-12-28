// Telas de assistir: "Jogando agora" no grupo e a partida de quem assiste. Recebe de jogo.js as ferramentas de tela.
// Nada aqui grava na partida. Só se gravam dois sinais: o de quem joga (`sinal`, usado por vivo-tela.js e maletas-vivo-tela.js)
// e o código, sem nome, de quem assiste, que os jogadores veem como um olho com a quantidade.
(function (raiz) {
  "use strict";
  const R = raiz.Regras, V = raiz.Vivo, A = raiz.Assistir, M = raiz.Maletas, L = raiz.MaletasVivo, C = raiz.Chamadas;
  const OLHAR = 2000, LISTA = 5000, PARADA = 90000;

  function criar({ h, cabeca, pagina, botao, vestir, veste, mostrar, avisar, quandoSair, aCada, ler, telaDuelos, conta, banco, bancoUrl, rotuloDe, vence, VAGA, desenharMaletas }) {
    const cliente = V.criar({ banco, pessoa: conta.atual, url: bancoUrl });
    const lista = A.criar({ banco, pessoa: conta.atual, agora: cliente.agoraServidor });
    const rede = L.criar({ banco, pessoa: conta.atual, vivo: cliente });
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

    // Diz, antes de começar, quem pode assistir. Com os termos novos a linha nasce escondida e aparece se houver um grupo de amigos.
    // `linha` monta o item da lista da tela que chamou; `grupo`: o da sala, se ela for de um.
    function linhaDeAssistir(linha, grupo = null) {
      const p = conta.atual();
      if (!p || p.fechada) return null;
      if (!(p.termos >= 7)) return grupo ? linha("Quem é do grupo pode assistir") : null;
      const li = linha("Seus grupos podem assistir");
      li.hidden = true;
      banco.ler(`meus_grupos/${p.uid}`).then((r) => {
        li.hidden = !(r.ok && Object.entries(r.valor || {}).some(([g, v]) => v === "dentro" && g !== "geral"));
      }).catch(() => {});
      return li;
    }

    // Mostra em `caixa` as partidas do grupo em andamento, e some quando não há nenhuma. Chamar depois de mostrar a tela.
    function partidas(caixa, gid, voltar) {
      if (!conta.atual()) return;
      // A sala em que esta pessoa está jogando não entra na lista dela.
      const ver = lista.leitor(gid, [(ler("vivoSala", null) || {}).sala, L.chave((ler("maletaSala", null) || {}).sala)]);
      let pintado = "";
      repetir(LISTA, async (aqui) => {
        const achadas = await ver(), chave = JSON.stringify(achadas);
        if (!aqui() || !achadas || chave === pintado) return;
        pintado = chave;
        if (!achadas.length) return caixa.replaceChildren();
        caixa.replaceChildren(h("section", { class: "seus-duelos desafios" }, h("h2", null, "Jogando agora"), h("ul", null, achadas.map((p) => {
          const quem = p.nomes.join(" x "), tipo = `${p.comp ? "Competir. " : ""}${p.maletas ? "Maletas. " : ""}`;
          return h("li", { class: "novo" }, h("span", null, quem, h("small", null, `${tipo}Rodada ${p.rodada} de ${V.RODADAS}. ${vence(p.disputa)}.`)),
            h("button", { type: "button", "aria-label": `Assistir ${quem}`, onclick: () => assistir(gid, p, voltar) }, "Assistir"));
        }))));
      });
    }

    // `gid`: o grupo por onde se assiste. `partida`: a linha da lista, com quem do grupo avisou que joga ali.
    function assistir(gid, partida, voltar) {
      const { sala } = partida, segue = (partida.de.find((d) => d.lado) || partida.de[0]).uid;
      const mala = L.daChave(sala), olhar = mala ? A.plateiaDeMaletas({ banco, rede }, mala) : A.plateia(cliente, sala);
      const area = h("div", { class: "pilha assistindo" }, h("p", { role: "status" }, "Abrindo a partida..."));
      let pintado = "", mudou = Date.now(), parou = false, rodadaFalada = 0, presente = null, marcado = 0;
      mostrar(pagina(cabeca("Assistindo", voltar, "Grupo"), area));

      // Conta na plateia só com a partida correndo; sem renovar (tela escondida, aparelho fechado), sai sozinha.
      const sairDaPlateia = () => { if (presente) presente.sair(); presente = null; };
      const estarNaPlateia = () => {
        if (!presente) { presente = lista.presenca(gid, sala, segue); marcado = 0; }
        if (Date.now() - marcado >= C.SINAL) { marcado = Date.now(); presente.marcar(); }
      };
      quandoSair(sairDaPlateia);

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

      const nomesDe = (jogadores) => ["a", "b"].map((q) => R.limparNome(jogadores[q] && jogadores[q].nome, 24) || "Jogador");
      function resultadoDeMaletas({ jogo, m }) {
        const [eu, rival] = nomesDe(jogo.jogadores).map((nome, k) => ({ nome, time: M.time(m, "ab"[k]), tempo: 0 }));
        telaDuelos({ modo: "assistindo", neutro: true, maletas: m, eu, rival, disputa: m.disputa, ids: [], acoes: () => [voltarAoGrupo()] }, false);
      }
      // As notas só aparecem no fim, como na tela de quem joga.
      function pintarMaletas({ jogo, m, feitas }) {
        const [a, b] = nomesDe(jogo.jogadores), quem = (n) => (L.quemJoga(jogo.primeiro, n) === "a" ? a : b);
        const r = m.rodadas.at(-1), acabou = feitas > 0 && feitas % 5 === 0, posicao = r.vaga === null ? "" : VAGA[R.FORMACAO[r.vaga]];
        const vez = `${quem(feitas)} ${acabou ? "escolhe a próxima posição" : { vaga: "escolhe a posição", abrir: "abre uma maleta", decidir: "decide se troca" }[L.ACOES[feitas % 5]]}`;
        const n = feitas - 1, v = n < 0 ? null : L.passosDe(jogo)[n].v, abriu = n % 5 > 0 && v >= 0 ? v : null;
        const foi = n < 0 ? "" : n % 5 === 0 ? `${quem(n)} escolheu ${posicao.toLowerCase()}.`
          : abriu !== null ? `${quem(n)} ${n % 5 > 2 ? "trocou e abriu" : "abriu"} a ${v + 1}: ${M.jogador(m, r.vaga, v).n}.`
            : `${quem(n)} ficou com ${M.jogador(m, r.vaga, r[L.quemJoga(jogo.primeiro, n)].at(-1)).n}.`;
        const times = { a: M.time(m, "a"), b: M.time(m, "b") };
        const antigas = m.rodadas.slice(0, -1).map((x, i) => [x, i]).reverse();
        area.replaceChildren(
          h("h2", { class: "assistindo-quem" }, `${a} x ${b}`),
          h("p", { class: "assistindo-rodada" }, `Rodada ${m.rodadas.length} de ${R.RODADAS}. ${vence(m.disputa)}. Tema: ${M.temas.get(m.tema).titulo}.`),
          h("div", { class: "assistindo-mesa" }, h("h3", null, vez), h("p", null, foi || "A partida vai começar."),
            r.vaga === null ? null : h("div", { class: `maletas${acabou ? " todas" : ""}` }, desenharMaletas(m, { a: [a, "Trocada"], b: [b, "Trocada"] }, { tudo: acabou, abriu }))),
          antigas.length ? h("section", { class: "assistindo-antes" }, h("h3", null, "Rodadas encerradas"), antigas.map(([x, i]) => h("div", null, h("p", null, `Rodada ${i + 1}: ${VAGA[R.FORMACAO[x.vaga]]}`),
            h("ul", { class: "assistindo-lados" }, [[a, times.a[i]], [b, times.b[i]]].map(([nome, j]) => h("li", null, h("span", { class: "dono" }, nome), botao(x.vaga, j.s), h("strong", null, j.n))))))) : null,
        );
        avisar(`${foi} ${vez}.`);
      }

      // Uma escolha revelada: o nome e a nota, ou por que a vaga ficou vazia.
      const escolha = (res, disputa) => (res.item
        ? [h("strong", null, res.item.n), h("b", null, R.ficha(res.item, disputa).texto)]
        : [h("strong", null, res.motivo === "passou" ? "Passou" : res.motivo === "invalido" ? "Vaga vazia" : "Tempo esgotado")]);

      function pintar(visto) {
        const { vivo, rodadas, ids, lances, trava } = visto, r = rodadas - 1;
        const nomes = nomesDe(vivo.jogadores);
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
          sairDaPlateia();
          return aviso("Não deu para abrir esta partida.", voltarAoGrupo());
        }
        const correndo = mala ? !visto.fim && Boolean(visto.jogo.jogadores.b) : visto.vivo.estado === "jogando";
        if (correndo) estarNaPlateia(); else sairDaPlateia();
        if (visto.fim) return resultadoDeMaletas(visto);
        if (!mala && visto.vivo.estado === "fim") return mostrarResultado(aqui);
        const chave = mala ? `${visto.feitas}` : JSON.stringify([visto.vivo.rodadas, visto.ids, Object.keys(visto.lances)]);
        if (chave !== pintado) { (mala ? pintarMaletas : pintar)(visto); pintado = chave; mudou = Date.now(); }
        // Os dois saíram e nada anda: para de pedir, para não gastar a internet de ninguém.
        else if (Date.now() - mudou > PARADA) {
          parou = true;
          sairDaPlateia();
          aviso("A partida parou. Os jogadores saíram.", btn("acao segunda", "Olhar de novo", () => { parou = false; mudou = Date.now(); }), voltarAoGrupo());
        }
      });
    }

    // Para as telas de quem joga: avisa os grupos de que esta partida está correndo e mostra o olho com quantos assistem.
    function sinal(sala, lado) {
      const numero = h("span", { "aria-hidden": "true" }), texto = h("span", { class: "so-leitor" });
      const olho = h("span", { class: "plateia-olho" }, raiz.Cena.icone("olho"), numero, texto);
      let havia = 0;
      olho.hidden = true;
      const aviso = A.transmitir({ banco, pessoa: conta.atual, sala, lado }), olhos = A.contar(lista, sala, aviso.grupos, (n) => {
        const frase = n === 1 ? "1 pessoa assistindo" : `${n} pessoas assistindo`;
        olho.hidden = !n;
        numero.textContent = n || "";
        texto.textContent = n ? frase : "";
        if (n && !havia) avisar(frase);
        havia = n;
      });
      return {
        olhar(vivo, visivel) {
          if (!vivo) return;
          aviso.olhar(vivo.estado, visivel, vivo.grupo);
          olhos.olhar(vivo.estado, visivel);
        },
        parar() { aviso.parar(); olhos.parar(); },
        // Cada fase da partida tem o seu cabeçalho: o olho vai para o que está à vista, antes do último botão.
        colar(caixa) { const topo = caixa.querySelector(".topo-jogo"); if (topo) topo.insertBefore(olho, topo.lastElementChild); },
      };
    }

    return { partidas, assistir, sinal, linhaDeAssistir };
  }

  raiz.AssistirTela = { criar };
})(window);
