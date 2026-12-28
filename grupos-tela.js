// Telas do desafio do dia, dos grupos e do ranking geral. Recebe de jogo.js as ferramentas de tela.
// Guardado no aparelho: dia = { n, uid, codigo, f, t, grupos } do último desafio; diaPendente = envios que faltam.
(function (raiz) {
  "use strict";
  const R = raiz.Regras, Dia = raiz.Dia, T = raiz.Trofeus, Grupos = raiz.Grupos, GERAL = Grupos.GERAL;
  const segundos = (ms) => `${Math.round(ms / 1000)} s`;
  const plural = (n, um, muitos) => `${n} ${n === 1 ? um : muitos}`;

  function criar({ h, numero, cabeca, pagina, vazio, telaDeEntrada, Cena, medalha, barraDeTrofeus, mostrar, avisar, quandoSair, ler, guardar, escolha, iniciar, retomar, telaInicio, limparEndereco, compartilhar, linkDe, quadraDe, quemDava, contestados, conta, banco, botaoEntrar, aoTrocarConta, garantirTermos, menu, icone, trofeus, jogarAoVivo, avisarDesafios, avisarPartidas, telaArenas }) {
    const grupos = Grupos.criar(banco, conta.atual);
    const hoje = () => Dia.numero(Date.now());
    const uid = () => (conta.atual() || {}).uid || null;
    const botao = (classe, texto, onclick) => h("button", { class: classe, type: "button", onclick }, texto);

    // Tela que depende do banco: mostra "Carregando", e não desenha nada se a pessoa já saiu dela.
    async function carregar(titulo, buscar, desenhar, voltar, rotulo) {
      mostrar(pagina(cabeca(titulo, voltar, rotulo), h("p", { class: "carregando", role: "status" }, "Carregando...")));
      // Sem `voltar`, é a tela que a barra de baixo abre.
      if (!voltar) menu("grupos");
      let aqui = true;
      quandoSair(() => { aqui = false; });
      try {
        const dados = await buscar();
        if (aqui) desenhar(dados);
      } catch (e) {
        if (!aqui) return;
        mostrar(pagina(cabeca(titulo, voltar, rotulo), h("p", { class: "recado erro", role: "alert" }, e.motivo ? e.message : Grupos.TEXTOS.rede),
          e.motivo === "rede" || !e.motivo ? botao("acao", "Tentar de novo", () => carregar(titulo, buscar, desenhar, voltar, rotulo)) : null));
        if (!voltar) menu("grupos");
      }
    }
    // Botão que fala com o banco: trava enquanto espera e mostra o erro no recado ao lado.
    function acaoNoBanco(classe, texto, retorno, fazer) {
      const b = botao(classe, texto, async () => {
        b.disabled = true;
        retorno.textContent = "Só um instante...";
        try { retorno.textContent = (await fazer()) || ""; }
        catch (e) { retorno.textContent = e.motivo ? e.message : Grupos.TEXTOS.rede; }
        b.disabled = false;
      });
      return b;
    }

    // ---------- Desafio do dia ----------
    // Quem jogou como visitante já viu os sorteios: entrar na conta depois não dá outra chance neste aparelho.
    function feitoHoje() {
      const d = ler("dia", null);
      return d && !d.tentando && d.n === hoje() && (!d.uid || !uid() || d.uid === uid()) ? d : null;
    }
    async function comecar() {
      const emCurso = ler("partida", null);
      if (emCurso && emCurso.modo === "dia" && emCurso.dia && emCurso.dia.n === hoje() && (!emCurso.dia.uid || emCurso.dia.uid === uid()) && retomar()) return "";
      const feito = feitoHoje();
      if (feito) { if (feito.codigo) { telaDia(feito); return ""; } return "Você já começou o desafio de hoje. Ele vale uma vez por dia."; }
      const n = hoje(), s = Dia.sorteio(n);
      let para = [], quem = null;
      if (conta.atual()) {
        let aqui = true;
        quandoSair(() => { aqui = false; });
        if (await garantirTermos()) {
          quem = uid();
          // A marca fica se a resposta do banco se perder: sem ela, a próxima tentativa pareceria de outro aparelho.
          const antes = ler("dia", null), jaTentei = Boolean(antes && antes.tentando && antes.n === n && antes.uid === quem);
          guardar("dia", { n, uid: quem, tentando: true });
          try { para = await grupos.comecarDia(n, jaTentei); } catch (e) { if (e.motivo !== "rede") guardar("dia", antes); throw e; }
        } else if (!aqui || !confirm("Sem aceitar os termos novos, o desafio de hoje não vale para o ranking, nem se você aceitar depois. Jogar mesmo assim?")) return "";
        // Foi para outra tela enquanto o banco respondia: não interrompe. A marca deixa começar depois.
        if (!aqui) return "";
      }
      guardar("dia", { n, uid: quem });
      iniciar({ modo: "dia", ...s, dia: { n, uid: quem, grupos: para } });
      return "";
    }
    // Botão da tela inicial. `retorno` mostra o que deu errado ao começar.
    function atalhoDoDia(retorno) {
      const feito = feitoHoje(), pronto = feito && feito.codigo;
      const dentro = [icone("dia"), h("span", null, "Desafio do dia"), pronto ? h("small", null, `${feito.f} pontos`) : null];
      return pronto ? botao("atalho feito", dentro, () => telaDia(feito)) : acaoNoBanco("atalho", dentro, retorno, comecar);
    }

    // Guarda o resultado e põe na fila de envio. O desafio de ontem, terminado hoje, não toma o lugar do de hoje.
    function fechar(fim, eu) {
      const d = { n: fim.dia.n, uid: fim.dia.uid, codigo: R.codificar({ ids: fim.ids, reserva: fim.reserva, a: eu }), f: Dia.pontos(eu.time), t: Math.min(1e6, eu.tempo), grupos: fim.dia.grupos };
      if (!((ler("dia", null) || {}).n > d.n)) guardar("dia", d);
      if (d.uid && d.grupos.length) guardar("diaPendente", [...ler("diaPendente", []), d].slice(-10));
      return d;
    }
    const fimDoDia = (fim, eu) => telaDia(fechar(fim, eu), fim.contestados);
    // Envia o que ficou guardado, só da conta que está aberta agora. Devolve em quantos grupos entrou, ou null se faltou internet.
    // Um envio de cada vez: quem chega depois espera e pega o que entrou na fila nesse meio-tempo.
    let fila = Promise.resolve();
    const reenviar = () => (fila = fila.then(enviarJa, enviarJa));
    async function enviarJa() {
      let entrou = 0;
      for (const d of ler("diaPendente", [])) {
        if (!d || !d.uid || d.uid !== uid()) continue;
        try { entrou = await grupos.enviarDia({ dia: d.n, codigo: d.codigo, f: d.f, t: d.t, grupos: d.grupos }); } catch { return null; }
        guardar("diaPendente", ler("diaPendente", []).filter((x) => !(x.uid === d.uid && x.n === d.n)));
        const ultimo = ler("dia", null);
        if (ultimo && ultimo.uid === d.uid && ultimo.n === d.n) guardar("dia", { ...ultimo, entrou });
      }
      return entrou;
    }

    function telaDia(d, duvidas) {
      const lido = R.decodificar(d.codigo);
      if (!lido) return telaInicio();
      const pendente = () => ler("diaPendente", []).some((x) => x.n === d.n && x.uid === d.uid);
      const situacao = h("div", { class: "pilha" });
      const pintar = () => {
        const { entrou } = ler("dia", null) || {};
        const retorno = h("p", { role: "status" });
        if (!d.uid) {
          if (!conta.ligada) return situacao.replaceChildren();
          return situacao.replaceChildren(...(conta.atual() ? [h("p", null, "Este time não entrou em nenhum ranking. O de amanhã já pode valer."), botao("acao", "Ver grupos e rankings", telaGrupos)]
            : [h("p", null, "Quer disputar o ranking com amigos? Entre com o Google e o desafio de amanhã já vale."), botaoEntrar("acao", "Entrar com o Google", retorno), retorno]));
        }
        if (pendente()) return situacao.replaceChildren(h("p", { role: "status" }, d.uid === uid() ? "Sem conexão agora. Seu time vai para o ranking quando você abrir o jogo com internet." : "Entre de novo na sua conta para mandar este time ao ranking."));
        const texto = !d.grupos.length ? "Você ainda não estava em nenhum grupo hoje. Crie um, e o desafio de amanhã já vale."
          : entrou === 0 ? "Este time não entrou no ranking, porque você não está mais no grupo." : "Seu time está no ranking.";
        situacao.replaceChildren(h("p", { role: "status" }, texto), botao("acao", "Ver grupos e rankings", telaGrupos));
      };
      mostrar(h("div", { class: "tela resultado festa" }, h("div", { class: "heroi" }, Cena.ginasio(h("span", null, `Tempo: ${segundos(d.t)}`)), cabeca("Desafio do dia", telaInicio),
          h("div", { class: "veredito" }, h("p", { class: "pontos-do-dia" }, h("b", null, numero(d.f)), " pontos"))),
        h("div", { class: "fim pilha" }, quadraDe(lido.a.time), situacao, h("p", { class: "nota-local" }, "Não conte os sorteios de hoje para quem ainda vai jogar."), quemDava(lido), contestados({ contestados: duvidas }))));
      menu();
      aoTrocarConta(() => telaDia(d, duvidas));
      if (d.uid && pendente() && d.uid === uid()) {
        situacao.replaceChildren(h("p", { role: "status" }, "Enviando para o ranking..."));
        let aqui = true;
        quandoSair(() => { aqui = false; });
        reenviar().then(() => { if (aqui) pintar(); });
      } else pintar();
      avisar(`Você fez ${d.f} pontos.`);
    }

    // ---------- Lista de grupos ----------
    function pedirConta(titulo, texto, depoisDeEntrar, voltar) {
      const retorno = h("p", { role: "status" });
      const corpo = [voltar ? h("p", null, texto) : vazio(texto, "Grupos"), conta.ligada ? null : h("p", null, "Abra o jogo pelo site para entrar."), retorno], entrar = conta.ligada ? [botaoEntrar("acao grande", "Entrar com o Google", retorno)] : [];
      mostrar(voltar ? telaDeEntrada({ placa: "Grupos", titulo, camisa: 10, voltar, rotulo: "Início" }, corpo, entrar) : pagina(cabeca(titulo), ...corpo, ...entrar));
      if (!voltar) menu("grupos");
      aoTrocarConta((eu) => { if (eu) depoisDeEntrar(); });
    }
    // Só segue com conta e com os termos atuais aceitos.
    async function comTermos(seguir) {
      if (await garantirTermos()) return seguir();
      mostrar(pagina(cabeca("Grupos e rankings"), h("p", null, "Para usar grupos e rankings é preciso aceitar os termos novos. O resto do jogo continua igual."), botao("acao", "Ver os termos e decidir", () => comTermos(seguir))));
      menu("grupos");
    }

    function telaGrupos() {
      if (!conta.atual()) return pedirConta("Grupos e rankings", "Entre para criar um grupo, convidar amigos e disputar o ranking da semana.", telaGrupos);
      return comTermos(() => carregar("Grupos e rankings", grupos.meus, ({ geral, grupos: lista }) => {
        const retorno = h("p", { role: "status" }), retornoGeral = h("p", { role: "status" });
        const nome = h("input", { class: "campo-nome", type: "text", maxlength: 30, autocomplete: "off", placeholder: "Ex.: Turma do trabalho" });
        const participar = h("input", { type: "checkbox" });
        mostrar(pagina(cabeca("Grupos e rankings"),
          lista.length ? h("section", null, h("h2", { class: "so-leitor" }, "Meus grupos"), h("ul", { class: "portas" }, lista.map((g) => h("li", null, h("button", { type: "button", "aria-label": `Abrir ${g.nome}`, onclick: () => telaGrupo(g.gid) }, icone("grupo"), h("span", null, g.nome), icone("passar"))))))
            : vazio("Você ainda não está em nenhum grupo. Crie um e mande o convite, ou abra o convite de um amigo.", "Grupos"),
          h("section", { class: "bloco pilha" }, h("label", { class: "rotulo" }, "Criar um grupo", nome),
            acaoNoBanco(`acao${lista.length ? " segunda" : ""}`, "Criar grupo", retorno, async () => { telaGrupo(await grupos.criarGrupo(nome.value)); }), retorno),
          h("section", { class: "bloco geral" }, h("h2", null, "Ranking geral"), h("p", null, "Aberto a quem quiser. Não dá para impedir trapaça, então leve na esportiva."),
            geral ? botao("acao segunda", "Ver o ranking geral", () => telaGrupo(GERAL))
              : [h("label", { class: "caixa-aceite" }, participar, h("span", null, "Quero participar. Seu nome no jogo, seus pontos e, depois de cada dia, seu time ficam visíveis para quem participa do ranking geral.")),
                acaoNoBanco("acao segunda", "Entrar no ranking geral", retornoGeral, async () => { if (!participar.checked) return "Marque a caixa para participar."; await grupos.entrarNoGeral(); telaGrupo(GERAL); }), retornoGeral])));
        menu("grupos");
        aoTrocarConta(telaGrupos);
      }));
    }

    function telaConviteDeGrupo(codigo) {
      // Quem abriu o convite no meio de uma partida volta para ela.
      const voltar = () => { limparEndereco(); if (!retomar()) telaInicio(); };
      if (!conta.atual()) return pedirConta("Convite para um grupo", "Um amigo chamou você para um grupo do Duelo 5x5. Todo dia vocês jogam os mesmos sorteios e disputam o ranking da semana.", () => telaConviteDeGrupo(codigo), voltar);
      const retorno = h("p", { role: "status" });
      mostrar(telaDeEntrada({ placa: "Grupos", titulo: "Convite para um grupo", camisa: 10, voltar, rotulo: "Início" }, [
        h("p", null, "Todo dia vocês jogam os mesmos sorteios e disputam o ranking da semana."),
        h("p", null, "Quem está no grupo vê seu nome no jogo, seus pontos, seu tempo e, depois de jogar, seu time do dia."), retorno],
        [acaoNoBanco("acao grande", "Entrar no grupo", retorno, async () => { if (!(await garantirTermos())) return "Para entrar é preciso aceitar os termos novos."; telaGrupo(await grupos.entrar(codigo)); })]));
      aoTrocarConta(() => telaConviteDeGrupo(codigo));
    }

    // ---------- Um grupo ----------
    const abas = (gid, atual) => escolha("Ranking", "aba", { dia: "Desafio do dia", trofeus: "Troféus" }, atual, (v) => (v === "dia" ? telaGrupo(gid, false, "aba") : telaTrofeus(gid, false, "aba")), { dia: "dia", trofeus: "trofeu" });
    const focarEm = (nome) => { if (nome) document.querySelector(`input[name=${nome}]:checked`).focus(); };

    // Classificação: os três primeiros sobem no pódio, dentro do ginásio, e o resto vem em lista. `linha(x)` devolve [detalhe, valor, unidade].
    function classificacao(lista, linha, placa) {
      const eu = uid(), item = (x, noPodio) => {
        const [detalhe, valor, unidade] = linha(x);
        return h("li", { class: [noPodio ? `d${x.lugar} p${x.posicao}` : null, x.uid === eu ? "eu" : null].filter(Boolean).join(" ") || null }, noPodio ? medalha(x.posicao) : null, h("b", { class: noPodio ? "so-leitor" : "lugar" }, `${x.posicao}º`),
          h("span", null, x.nome, h("small", null, detalhe)), h("b", { class: "total" }, String(valor), h("span", { class: "so-leitor" }, ` ${unidade}`)));
      };
      const todos = lista.map((x, i) => ({ ...x, lugar: i + 1 }));
      return [h("div", { class: "heroi podio" }, Cena.ginasio(h("span", null, placa)), h("ol", { class: "ranking degraus" }, todos.slice(0, 3).map((x) => item(x, true)))),
        todos.length > 3 ? h("ol", { class: "ranking", start: 4 }, todos.slice(3).map((x) => item(x))) : null];
    }

    function telaTrofeus(gid, passado = false, focar = "") {
      limparEndereco();
      const agora = Date.now(), mes = T.temporada(agora, passado ? 1 : 0), anterior = T.temporada(agora, passado ? 2 : 1);
      return carregar("Grupo", async () => {
        const g = await grupos.abrir(gid, Dia.semana(hoje()));
        return { g, atual: await trofeus.abrir(gid, mes), antes: await trofeus.abrir(gid, anterior) };
      }, ({ g, atual, antes }) => {
        const lista = T.classificar(atual.pessoas, g.membros), [campeao] = T.classificar(antes.pessoas, g.membros);
        const desafios = h("div"), partidas = h("div");
        const dias = Math.ceil((mes.fim - agora) / 86400000), nomeDe = (m) => m.nome[0].toUpperCase() + m.nome.slice(1);
        const placa = passado ? `${nomeDe(mes)} já terminou` : `Troféus de ${mes.nome}. ${dias === 1 ? "Termina hoje" : `Faltam ${dias} dias`}`;
        const eu = lista.find((x) => x.uid === uid()), i = eu ? T.ARENAS.findIndex((a) => a.nome === eu.arena) : -1, prox = i >= 0 && T.ARENAS[i + 1];
        mostrar(pagina(cabeca(g.nome, telaGrupos, "Grupos"), abas(gid, "trofeus"),
          lista.length ? classificacao(lista, (x) => [`${x.arena}. ${plural(x.v, "vitória", "vitórias")} e ${plural(x.d, "derrota", "derrotas")}`, x.trofeus, "troféus"], placa)
            : vazio(passado ? "Ninguém jogou valendo troféus nesse mês." : "Ninguém jogou valendo troféus este mês. Comece você.", placa),
          eu && !passado ? h("section", { class: "bloco minha-arena" }, icone("trofeu"), h("div", null, h("b", null, `Arena ${eu.arena}`), barraDeTrofeus({ mudou: 0, agora: eu.trofeus, arena: eu.arena }),
            h("p", null, prox ? `Com ${prox.de} troféus você chega à arena ${prox.nome}.` : "Você está na arena mais alta."), botao("leve", "Ver todas as arenas", () => telaArenas(gid)))) : null,
          eu || passado ? null : botao("acao segunda", "Ver as arenas", () => telaArenas(gid)),
          desafios, partidas,
          passado ? null : botao("acao grande", "Desafiar o grupo", () => jogarAoVivo(gid)),
          escolha("Temporada", "temporada", { atual: "Este mês", passada: "Mês passado" }, passado ? "passada" : "atual", (v) => telaTrofeus(gid, v === "passada", "temporada")),
          campeao && campeao.trofeus ? h("p", { class: "nota-local" }, `${nomeDe(anterior)} ficou com ${campeao.nome}: ${plural(campeao.trofeus, "troféu", "troféus")}.`) : null,
          h("details", { class: "lembrar" }, h("summary", null, "Como funcionam os troféus"), h("ul", null,
            h("li", null, "Valem as partidas ao vivo criadas para este grupo. Seu desafio aparece para todos, e o primeiro que aceitar joga. Também dá para mandar só o link."),
            h("li", null, `Vitória dá ${T.VITORIA} e derrota tira ${-T.DERROTA}. Vencer quem tem mais troféus rende até ${T.AJUSTE} a mais; vencer quem tem menos, até ${T.AJUSTE} a menos. Na derrota vale o mesmo ajuste.`),
            h("li", null, "Ninguém fica abaixo de zero. Quem some por duas rodadas perde, se o adversário encerrar a partida."),
            h("li", null, `Contam as ${T.POR_DIA} primeiras partidas do dia entre as mesmas duas pessoas.`),
            h("li", null, "Todo mês recomeça do zero. A arena não cai até o mês acabar."),
            h("li", null, `Arenas: ${T.ARENAS.map((a) => `${a.nome} (${a.de})`).join(", ")}.`)))));
        focarEm(focar);
        avisarDesafios(desafios, { grupos: [g], titulo: "Esperando adversário", ms: 5000 });
        avisarPartidas(partidas, gid, () => telaTrofeus(gid));
        aoTrocarConta(telaGrupos);
      }, telaGrupos, "Grupos");
    }

    function telaGrupo(gid, passada = false, focar = "") {
      // Sem isto, recarregar a página voltaria ao convite em vez da partida.
      limparEndereco();
      const semana = Dia.semana(hoje()) - (passada ? 1 : 0), geral = gid === GERAL;
      const atualizar = () => telaGrupo(gid, passada);
      return carregar(geral ? "Ranking geral" : "Grupo", async () => { await reenviar(); return grupos.abrir(gid, semana); }, (g) => {
        const eu = uid(), nomes = Dia.nomes(g.membros), lista = Dia.classificar(g.placar, g.membros), dono = g.dono === eu, feito = feitoHoje();
        const retorno = h("p", { role: "status" }), retornoDia = h("p", { role: "status" }), desafios = h("div"), partidas = h("div"), retornoTimes = h("p", { role: "status" }), times = h("div", { class: "pilha" });
        const verTimes = acaoNoBanco("acao segunda", "Ver times de hoje", retornoTimes, async () => { 
          // O placar é lido de novo, e depois dos times: quem jogou com esta tela aberta não pode aparecer como "não confere".
          const enviados = await grupos.times(gid, hoje()), agora = await grupos.abrir(gid, semana);
          times.replaceChildren(...timesDoDia(enviados, agora, Dia.nomes(agora.membros)));
        });
        const confirmar = (texto, classe, rotulo, fazer) => acaoNoBanco(classe, rotulo, retorno, async () => { if (!confirm(texto)) return ""; return fazer(); });
        const pessoa = (quem) => h("li", null, h("span", null, nomes.get(quem), quem === g.dono ? " (dono)" : "", quem === eu ? " (você)" : ""),
          dono && quem !== eu ? h("div", { class: "botoes", role: "group", "aria-label": nomes.get(quem) },
            confirmar(`Passar o grupo para ${nomes.get(quem)}? Você deixa de ser dono.`, null, "Passar o grupo", async () => { await grupos.passar(gid, quem); atualizar(); }),
            confirmar(`Remover ${nomes.get(quem)}? O convite atual deixa de valer.`, null, "Remover", async () => { await grupos.remover(gid, quem); atualizar(); })) : null);
        const placa = passada ? "Semana passada" : "Ranking da semana";
        mostrar(pagina(cabeca(g.nome, telaGrupos, "Grupos"), geral ? null : abas(gid, "dia"),
          lista.length ? classificacao(lista, (x) => [`${plural(x.dias, "dia", "dias")}, ${segundos(x.tempo)}`, x.pontos, "pontos"], placa)
            : vazio(passada ? "Ninguém jogou na semana passada." : feito ? "Ninguém jogou esta semana. Seu próximo desafio já entra aqui." : "Ninguém jogou esta semana. Comece você.", placa),
          geral ? h("p", null, `Não dá para impedir trapaça, então leve na esportiva. Mostra até ${Grupos.NO_GERAL} pessoas.`) : [desafios, partidas],
          passada || feito ? null : [acaoNoBanco("acao grande", "Jogar o desafio de hoje", retornoDia, comecar), retornoDia],
          escolha("Semana", "semana", { atual: "Esta semana", passada: "Semana passada" }, passada ? "passada" : "atual", (v) => telaGrupo(gid, v === "passada", "semana")),
          h("p", null, `Contam os ${Dia.MELHORES} melhores dias da semana. No empate, vence o menor tempo.`),
          passada ? null : [verTimes, retornoTimes, times],
          geral ? null : compartilhar("Convidar para o grupo", `Entre no grupo ${g.nome} do Duelo 5x5. Todo dia, os mesmos sorteios para todo mundo:`, () => linkDe("g", g.convite), feito || passada ? "acao" : "acao segunda"),
          h("details", { class: "lembrar pessoas" }, h("summary", null, plural(nomes.size, "pessoa", "pessoas")), h("ul", null, [...nomes.keys()].map(pessoa))),
          dono ? [confirmar("Trocar o convite? O link antigo deixa de valer.", "leve", "Trocar o convite", async () => { await grupos.trocarConvite(gid); atualizar(); }),
            confirmar(`Apagar o grupo ${g.nome} para todo mundo? O ranking e os troféus dele somem e não dá para desfazer.`, "leve perigo", "Apagar o grupo", async () => { await grupos.apagar(gid); telaGrupos(); })]
            : confirmar(geral ? "Sair do ranking geral?" : `Sair do grupo ${g.nome}?`, "leve", geral ? "Sair do ranking geral" : "Sair do grupo", async () => { await grupos.sair(gid); telaGrupos(); }),
          retorno));
        focarEm(focar);
        if (!geral) avisarDesafios(desafios, { grupos: [g], ms: 5000 });
        if (!geral) avisarPartidas(partidas, gid, () => telaGrupo(gid));
        aoTrocarConta(telaGrupos);
      }, telaGrupos, "Grupos");
    }

    // O código do time vem de outra pessoa: a força é recalculada e comparada com o que foi para o placar.
    function timesDoDia(times, g, nomes) {
      const dia = hoje(), certo = Dia.sorteio(dia);
      const linhas = Object.entries(times).filter(([u]) => nomes.has(u)).map(([u, codigo]) => {
        const d = typeof codigo === "string" ? R.decodificar(codigo) : null, p = ((g.placar[u] || {})[dia]) || {};
        const f = d ? Dia.pontos(d.a.time) : 0;
        const confere = Boolean(d) && !d.b && f === p.f && Math.min(1e6, d.a.tempo) === p.t && d.ids.join() === certo.ids.join() && d.reserva === certo.reserva;
        return { u, d, f, confere };
      }).sort((a, b) => b.f - a.f);
      if (!linhas.length) return [h("p", null, "Ninguém enviou o time de hoje ainda.")];
      return linhas.map(({ u, d, f, confere }) => {
        const dentro = h("div", null);
        const caixa = h("details", { class: "lembrar", ontoggle: () => { if (caixa.open && !dentro.firstChild && d) dentro.append(quadraDe(d.a.time)); } },
          h("summary", null, `${nomes.get(u)}: ${f} pontos${confere ? "" : " (não confere)"}`), dentro);
        return caixa;
      });
    }

    return { atalhoDoDia, fimDoDia, fechar, telaGrupos, telaTrofeus, meus: grupos.meus, telaConviteDeGrupo, reenviar, renomear: grupos.renomear };
  }

  raiz.GruposTela = { criar };
})(window);
