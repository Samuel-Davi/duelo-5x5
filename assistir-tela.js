// Telas de assistir: "Jogando agora" no grupo e a partida de quem assiste. Recebe de jogo.js as ferramentas de tela.
// Nada aqui grava na partida. Só se gravam dois sinais: o de quem joga (`sinal`, usado por vivo-tela.js e maletas-vivo-tela.js)
// e o código, sem nome, de quem assiste, que os jogadores veem como um olho com a quantidade.
(function (raiz) {
  "use strict";
  const R = raiz.Regras, V = raiz.Vivo, A = raiz.Assistir, M = raiz.Maletas, L = raiz.MaletasVivo, C = raiz.Chamadas, Vit = raiz.Vitrine;
  const OLHAR = 2000, LISTA = 5000, PARADA = 90000, DESCANSO = 5000, TORCIDA_NA_TELA = 3000;

  function criar({ h, cabeca, pagina, botao, vestir, veste, mostrar, avisar, quandoSair, aCada, ler, telaDuelos, conta, banco, bancoUrl, rotuloDe, vence, VAGA, desenharMaletas, garantirTermos }) {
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
          const quem = p.nomes.join(" x "), tipo = `${p.comp ? "Competir. " : ""}${p.treino ? "Treino. " : ""}${p.maletas ? "Maletas. " : ""}`;
          // Robô do competitivo (e do treino), para ninguém pensar que é uma pessoa.
          const robo = Vit.daChave(p.sala) && (p.comp || p.treino) ? [" ", h("span", { class: "selo-robo" }, "Robô")] : null;
          return h("li", { class: "novo" }, h("span", null, quem, robo, h("small", null, `${tipo}Rodada ${p.rodada} de ${V.RODADAS}. ${vence(p.disputa)}.`)),
            h("button", { type: "button", "aria-label": `Assistir ${quem}`, onclick: () => assistir(gid, p, voltar) }, "Assistir"));
        }))));
      });
    }

    // Os botões de quem assiste. `amigos`: por quem dá para torcer neste grupo, com o nome que está na tela.
    function caixaDeTorcida(amigos, mandar) {
      let alvo = amigos.length === 1 ? amigos[0].uid : null, descansando = false;
      const recado = h("p", { role: "status" });
      const botoes = Object.entries(A.TORCIDAS).map(([cod, frase]) => h("button", { type: "button", onclick: () => torcer(cod) }, frase));
      // `aria-disabled` e não `disabled`: o foco de quem usa o teclado fica no botão enquanto ele descansa.
      const travar = () => { for (const b of botoes) b.setAttribute("aria-disabled", String(descansando || !alvo)); };
      async function torcer(cod) {
        if (descansando || !alvo) return;
        if (!(await garantirTermos())) return;
        descansando = true;
        travar();
        recado.textContent = "";
        const { ok } = await mandar(alvo, cod);
        recado.textContent = ok ? "Enviado" : "Não foi agora. Tente de novo.";
        const soltar = () => { descansando = false; travar(); };
        if (!ok) return soltar();
        setTimeout(() => { soltar(); recado.textContent = ""; }, DESCANSO);
      }
      const quem = amigos.length === 1 ? h("p", { class: "torcer-quem" }, `Torcendo por ${amigos[0].nome}`)
        : h("fieldset", { class: "escolha" }, h("legend", null, "Por quem você torce?"), h("div", null, amigos.map((a) =>
          h("label", null, h("input", { type: "radio", name: "torcer", value: a.uid, onchange: () => { alvo = a.uid; travar(); } }), h("span", null, a.nome)))));
      travar();
      const caixa = h("section", { class: "bloco torcer", "aria-label": "Torcer" }, quem, h("div", { class: "torcidas" }, botoes), recado);
      caixa.hidden = true;
      return caixa;
    }

    // `gid`: o grupo por onde se assiste. `partida`: a linha da lista, com quem do grupo avisou que joga ali.
    function assistir(gid, partida, voltar) {
      const { sala } = partida, segue = (partida.de.find((d) => d.lado) || partida.de[0]).uid;
      const mala = L.daChave(sala), vit = Vit.daChave(sala);
      const olhar = vit ? A.plateiaDeVitrine(banco, segue, vit) : mala ? A.plateiaDeMaletas({ banco, rede }, mala) : A.plateia(cliente, sala);
      const area = h("div", { class: "pilha assistindo" }, h("p", { role: "status" }, "Abrindo a partida..."));
      let pintado = "", mudou = Date.now(), parou = false, rodadaFalada = 0, presente = null, marcado = 0, seguindo = segue;
      // Só dá para torcer por quem avisou o lado (quem já aceitou os termos novos); contra robô ou computador, por quem joga.
      const amigos = partida.de.filter((d) => vit || d.lado).map((d) => ({ uid: d.uid, nome: partida.nomes[d.lado === "b" ? 1 : 0] }));
      const torcida = amigos.length ? caixaDeTorcida(amigos, async (alvo, cod) => {
        seguindo = alvo;
        estarNaPlateia();
        presente.seguir(alvo);
        return presente.mandar(cod);
      }) : null;
      const haTorcida = (sim) => { if (torcida) torcida.hidden = !sim; };
      mostrar(pagina(cabeca("Assistindo", voltar, "Grupo"), area, torcida));

      // Conta na plateia só com a partida correndo; sem renovar (tela escondida, aparelho fechado), sai sozinha.
      const sairDaPlateia = () => { if (presente) presente.sair(); presente = null; };
      const estarNaPlateia = () => {
        if (!presente) { presente = lista.presenca(gid, sala, seguindo); marcado = 0; }
        if (Date.now() - marcado >= C.SINAL) { marcado = Date.now(); presente.marcar(); }
      };
      quandoSair(sairDaPlateia);

      const aviso = (texto, ...resto) => { pintado = ""; haTorcida(false); area.replaceChildren(h("p", { role: "status" }, texto), ...resto); };
      // `replaceChildren` escreveria "null" no lugar do que não há para mostrar.
      const encher = (...partes) => area.replaceChildren(...partes.filter(Boolean));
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
      // A mesa das maletas como quem assiste vê, venha a partida da sala ou da vitrine.
      function desenharMesa([a, b], m, { vez, foi, abriu, acabou }) {
        const r = m.rodadas.at(-1), times = { a: M.time(m, "a"), b: M.time(m, "b") };
        const antigas = m.rodadas.slice(0, -1).map((x, i) => [x, i]).reverse();
        encher(
          h("h2", { class: "assistindo-quem" }, `${a} x ${b}`),
          h("p", { class: "assistindo-rodada" }, `Rodada ${m.rodadas.length} de ${R.RODADAS}. ${vence(m.disputa)}. Tema: ${M.temas.get(m.tema).titulo}.`),
          h("div", { class: "assistindo-mesa" }, h("h3", null, vez), h("p", null, foi || "A partida vai começar."),
            r.vaga === null ? null : h("div", { class: `maletas${acabou ? " todas" : ""}` }, desenharMaletas(m, { a: [a, "Trocada"], b: [b, "Trocada"] }, { tudo: acabou, abriu }))),
          antigas.length ? h("section", { class: "assistindo-antes" }, h("h3", null, "Rodadas encerradas"), antigas.map(([x, i]) => h("div", null, h("p", null, `Rodada ${i + 1}: ${VAGA[R.FORMACAO[x.vaga]]}`),
            h("ul", { class: "assistindo-lados" }, [[a, times.a[i]], [b, times.b[i]]].map(([nome, j]) => h("li", null, h("span", { class: "dono" }, nome), botao(x.vaga, j.s), h("strong", null, j.n))))))) : null,
        );
        avisar(`${foi} ${vez}.`);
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
        desenharMesa([a, b], m, { vez, foi, abriu, acabou });
      }

      // ---------- Maletas contra o computador ----------
      // A vitrine só traz o que já apareceu. Devolve a partida no formato de maletas.js, ou null se veio torta.
      function mesaDaVitrine(e) {
        if (!M.temas.has(e.tema) || !e.rodadas.length) return null;
        const vale = (x) => Boolean(x && R.clubes.get(x[0]) && R.clubes.get(x[0]).jogadores.has(x[1]));
        const inteiras = e.maletas.every((l) => l.every((x) => !x || vale(x)))
          && e.rodadas.every((r) => r.vaga === null ? !r.a.length && !r.b.length : [...r.a, ...r.b].every((k) => e.maletas[r.vaga] && e.maletas[r.vaga][k]));
        return inteiras ? { tema: e.tema, disputa: R.disputaDe(e.disputa), nivel: null, primeiro: e.primeiro === "b" ? "b" : "a", maletas: e.maletas, rodadas: e.rodadas } : null;
      }
      const reveladas = (m, r) => r.vaga !== null && m.maletas[r.vaga].every(Boolean);
      // O que aconteceu desde a última vez que se olhou.
      function novidade([a, b], antes, m) {
        const r = m.rodadas.at(-1), velha = antes && antes.rodadas.length === m.rodadas.length ? antes.rodadas.at(-1) : null;
        if (!antes || r.vaga === null) return { foi: "", abriu: null };
        if (!velha || velha.vaga === null) {
          if (!r.a.length && !r.b.length) return { foi: `${M.comeca(m) === "a" ? a : b} escolheu ${VAGA[R.FORMACAO[r.vaga]].toLowerCase()}.`, abriu: null };
        }
        for (const [q, quem] of [["a", a], ["b", b]]) {
          const n = r[q].length;
          if (n > (velha ? velha[q].length : 0)) return { foi: `${quem} ${n > 1 ? "trocou e abriu" : "abriu"} a ${r[q].at(-1) + 1}: ${M.jogador(m, r.vaga, r[q].at(-1)).n}.`, abriu: r[q].at(-1) };
          if (r.ok[q] && velha && !velha.ok[q]) return { foi: `${quem} ficou com ${M.jogador(m, r.vaga, r[q].at(-1)).n}.`, abriu: null };
        }
        return { foi: reveladas(m, r) ? "Apareceu o que tinha em cada uma." : "", abriu: null };
      }
      let antes = null;
      function pintarMaletasDaVitrine(e) {
        const m = mesaDaVitrine(e), nomes = nomesDaVitrine(e);
        if (!m) return area.replaceChildren(h("p", { role: "status" }, "A partida vai começar."));
        const { quem, acao } = M.vez(m), r = m.rodadas.at(-1);
        const vez = quem ? `${nomes[quem === "a" ? 0 : 1]} ${{ vaga: "escolhe a posição", abrir: "abre uma maleta", decidir: "decide se troca" }[acao]}` : `Fim da rodada ${m.rodadas.length}`;
        const { foi, abriu } = novidade(nomes, antes, m);
        antes = JSON.parse(JSON.stringify(m));
        desenharMesa(nomes, m, { vez, foi: foi || (r.vaga === null && m.rodadas.length === 1 ? "" : `Posição: ${r.vaga === null ? "a escolher" : VAGA[R.FORMACAO[r.vaga]].toLowerCase()}.`), abriu, acabou: reveladas(m, r) });
      }
      function resultadoDeMaletasDaVitrine(e) {
        const m = mesaDaVitrine(e);
        // Só há resultado com as cinco rodadas e todas as maletas reveladas.
        if (!m || m.rodadas.length !== R.RODADAS || !m.rodadas.every((r) => reveladas(m, r) && r.a.length && r.b.length)) return false;
        const [eu, rival] = nomesDaVitrine(e).map((nome, k) => ({ nome, time: M.time(m, "ab"[k]), tempo: 0 }));
        telaDuelos({ modo: "assistindo", neutro: true, maletas: m, eu, rival, disputa: m.disputa, ids: [], acoes: () => [voltarAoGrupo()] }, false);
        return true;
      }

      // ---------- Contra robô ou computador ----------
      const nomesDaVitrine = (e) => [R.limparNome(e.nome, 24) || "Jogador", R.limparNome(e.rival.nome, 24) || "Computador"];
      // Um item que não está na nossa lista entra como "a conferir", para a ficha não quebrar.
      const itemDaVitrine = ({ v, s, n, x }) => ({ v, s, n: String(n), ...(x || !(R.sorteioDe(s) && R.sorteioDe(s).jogadores.has(n)) ? { x: 1 } : {}) });
      function pintarNomesDaVitrine(e) {
        const [nome, rival] = nomesDaVitrine(e), disputa = R.disputaDe(e.disputa);
        const r = Math.max(0, e.rodadas.length - 1), rotulo = (x) => (x && R.sorteioDe(x.s) ? rotuloDe(R.sorteioDe(x.s)) : "");
        const resposta = (i) => {
          const x = e.rodadas[i], a = x && x.a;
          const item = a && a.v ? itemDaVitrine({ ...a, s: x.s }) : null;
          return h("ul", { class: "assistindo-lados um" }, h("li", null, h("span", { class: "dono" }, nome), item ? botao(R.FORMACAO.indexOf(item.v), veste(item)) : null,
            ...(a ? escolha(item ? { item } : { motivo: a.m }, disputa) : [h("em", null, "Pensando...")])));
        };
        const atual = e.rodadas[r], s = atual && R.sorteioDe(atual.s);
        const antigas = Array.from({ length: r }, (_, i) => r - 1 - i).filter((i) => e.rodadas[i]);
        encher(
          h("h2", { class: "assistindo-quem" }, `${nome} x ${rival}`),
          h("p", { class: "assistindo-rodada" }, `Rodada ${r + 1} de ${V.RODADAS}. ${vence(disputa)}.`),
          s ? h("div", { class: "maquina" }, vestir(s, { emPe: true, n: r + 1 }).caixa, h("p", null, rotuloDe(s))) : h("p", null, "A partida vai começar."),
          s ? resposta(r) : null,
          h("p", { class: "assistindo-rodada" }, `O time de ${rival} só aparece no fim.`),
          antigas.length ? h("section", { class: "assistindo-antes" }, h("h3", null, "Rodadas encerradas"), antigas.map((i) => h("div", null, h("p", null, `Rodada ${i + 1}: ${rotulo(e.rodadas[i])}`), resposta(i)))) : null,
        );
        if (s && rodadaFalada !== r + 1) { rodadaFalada = r + 1; avisar(`Rodada ${r + 1}. ${rotuloDe(s)}`); }
      }
      function resultadoDaVitrine(e) {
        const [nome, rival] = nomesDaVitrine(e), lado = (q, quem) => ({ nome: quem, time: e.times[q].j.map(itemDaVitrine), tempo: e.times[q].t });
        telaDuelos({ modo: "assistindo", neutro: true, eu: lado("a", nome), rival: lado("b", rival), disputa: e.disputa, pacote: e.pacote,
          clube: Boolean(e.clube), ids: e.rodadas.filter(Boolean).map((x) => x.s), acoes: () => [voltarAoGrupo()] }, false);
      }
      // Quem jogava ainda renova o aviso? Então só está pensando.
      const vigia = C.criarVigia();
      async function aindaAvisa() {
        const r = await banco.ler(`assistir/${gid}/${segue}`);
        if (!r.ok) return r.tentarDepois;
        return Boolean(r.valor && r.valor.sala === sala && vigia(segue, r.valor.em, cliente.agoraServidor()));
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

        encher(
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
        const acabar = (texto) => { parou = true; sairDaPlateia(); aviso(texto, voltarAoGrupo()); };
        if (!visto.ok) {
          if (visto.rede) return aviso("Sem conexão agora. Tentando de novo...", voltarAoGrupo());
          return acabar(visto.sumiu ? "A partida acabou." : "Não deu para abrir esta partida.");
        }
        if (vit) {
          const e = visto.estado;
          if (e.fim) {
            sairDaPlateia();
            if (e.fim === "saiu") return acabar(`${nomesDaVitrine(e)[0]} saiu da partida.`);
            if (e.tipo === "maletas") return resultadoDeMaletasDaVitrine(e) || acabar("A partida acabou.");
            if (!e.times) return acabar("A partida acabou.");
            return resultadoDaVitrine(e);
          }
          estarNaPlateia();
          haTorcida(true);
          const chave = JSON.stringify([e.rodadas, e.maletas]);
          if (chave !== pintado) { (e.tipo === "maletas" ? pintarMaletasDaVitrine : pintarNomesDaVitrine)(e); pintado = chave; mudou = Date.now(); }
          else if (Date.now() - mudou > PARADA && !(await aindaAvisa()) && aqui()) acabar("A partida parou. Quem jogava saiu.");
          return;
        }
        const correndo = mala ? !visto.fim && Boolean(visto.jogo.jogadores.b) : visto.vivo.estado === "jogando";
        if (correndo) estarNaPlateia(); else sairDaPlateia();
        haTorcida(correndo);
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

    // O que fica no topo de quem joga: o olho com quantas pessoas assistem e, ao lado, a torcida que chega.
    function olho() {
      const numero = h("span", { "aria-hidden": "true" }), texto = h("span", { class: "so-leitor" });
      const marca = h("span", { class: "plateia-olho" }, raiz.Cena.icone("olho"), numero, texto);
      // Só para os olhos: o leitor de tela não interrompe a resposta, e ouve o resumo no fim da rodada.
      const quemTorce = h("span", { class: "torcida-nome" }), grito = h("b", { class: "torcida-grito" });
      const balao = h("span", { class: "torcida-balao", "aria-hidden": "true" }, quemTorce, grito);
      const caixa = h("span", { class: "plateia" }, balao, marca);
      let havia = 0, mostrando = false;
      const ajustar = () => { caixa.hidden = marca.hidden && balao.hidden; };
      marca.hidden = balao.hidden = true;
      ajustar();
      // Uma de cada vez, por 3 segundos.
      function reagir(proxima) {
        const r = !mostrando && proxima();
        if (!r) return;
        mostrando = true;
        quemTorce.textContent = r.nome;
        grito.textContent = `: ${r.frase}`;
        balao.hidden = false;
        ajustar();
        setTimeout(() => { mostrando = false; balao.hidden = true; ajustar(); reagir(proxima); }, TORCIDA_NA_TELA);
      }
      return {
        reagir,
        mostrar(n) {
          const frase = n === 1 ? "1 pessoa assistindo" : `${n} pessoas assistindo`;
          marca.hidden = !n;
          ajustar();
          numero.textContent = n || "";
          texto.textContent = n ? frase : "";
          if (n && !havia) avisar(frase);
          havia = n;
        },
        // Cada fase da partida tem o seu cabeçalho: o olho vai para o que está à vista, antes do último botão.
        colar(onde) { const topo = onde && onde.querySelector(".topo-jogo"); if (topo) topo.insertBefore(caixa, topo.lastElementChild); },
      };
    }

    // Para as telas de quem joga: avisa os grupos de que esta partida está correndo e mostra o olho com quantos assistem.
    function sinal(sala, lado) {
      const marca = olho(), aviso = A.transmitir({ banco, pessoa: conta.atual, sala, lado }), olhos = A.contar(lista, sala, aviso.grupos, marca.mostrar);
      const torcida = ouvirTorcida(sala, aviso, marca);
      return {
        olhar(vivo, visivel) {
          if (!vivo) return;
          aviso.olhar(vivo.estado, visivel, vivo.grupo);
          olhos.olhar(vivo.estado, visivel);
          if (vivo.estado === "jogando" && visivel) torcida.olhar();
        },
        parar() { aviso.parar(); olhos.parar(); },
        colar: marca.colar,
        fimDaRodada: torcida.fimDaRodada,
      };
    }

    // A torcida que chega para quem joga. Só se pergunta por ela quando há algum grupo para assistir.
    function ouvirTorcida(sala, aviso, marca) {
      const recebe = A.receber({ banco, uid: () => (conta.atual() || {}).uid, sala });
      return {
        olhar() { if (aviso.grupos().length) recebe.olhar().then(() => marca.reagir(recebe.proxima)).catch(() => {}); },
        // Chamar depois do recado do fim da rodada: o resumo entra junto dele, para o leitor de tela.
        fimDaRodada() {
          const quem = recebe.resumo();
          if (quem) avisar(`${document.getElementById("aviso").textContent} ${quem}.`.trim());
        },
      };
    }

    // O mesmo para as partidas contra robô ou computador, que vão para a vitrine. `aindaJoga()`: se ela continua aberta neste aparelho.
    function sinalDeVitrine(cod, aindaJoga) {
      const sala = Vit.chave(cod), marca = olho();
      const aviso = A.transmitir({ banco, pessoa: conta.atual, sala }), olhos = A.contar(lista, sala, aviso.grupos, marca.mostrar);
      const gravador = Vit.criar({ banco, pessoa: conta.atual, pode: aviso.comGrupos }), torcida = ouvirTorcida(sala, aviso, marca);
      let terminando = false, aberto = true, insistiu = Date.now();
      const desligar = () => { aberto = false; clearInterval(relogio); };
      const parar = () => { if (!aberto) return; desligar(); aviso.parar(); olhos.parar(); };
      // Um relógio só, que não morre quando a tela da partida troca.
      const relogio = setInterval(() => {
        if (!terminando && !aindaJoga()) return parar();
        if (document.hidden) return;
        if (Date.now() - insistiu >= C.SINAL) { insistiu = Date.now(); gravador.insistir(); }
        // O grupo só fica sabendo depois que a partida está no banco.
        if (!gravador.confirmado(cod)) return;
        aviso.olhar("jogando", true);
        olhos.olhar("jogando", true);
        torcida.olhar();
      }, 1000);
      return {
        aberto: () => aberto,
        mudou(estado) { if (aberto && estado) gravador.publicar(cod, estado); },
        // A partida acabou, mas o resultado ainda está sendo mostrado.
        terminar() { terminando = true; },
        acabar(estado) {
          if (!aberto) return;
          if (estado) gravador.publicar(cod, estado);
          desligar();
          aviso.olhar("fim");
          olhos.olhar("fim");
        },
        parar,
        colar: marca.colar,
        fimDaRodada: torcida.fimDaRodada,
      };
    }

    return { partidas, assistir, sinal, sinalDeVitrine, linhaDeAssistir };
  }

  raiz.AssistirTela = { criar };
})(window);
