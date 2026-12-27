// Telas do modo ao vivo (sala por link para 2 jogadores). Recebe de jogo.js as ferramentas de tela.
(function (raiz) {
  "use strict";
  const R = raiz.Regras, V = raiz.Vivo;

  function criar({ h, marca, camisaDaCasa, vestir, botao, mostrar, avisar, quandoSair, depois, aCada, ler, guardar, escolha, telaInicio, telaDuelos, limparEndereco, compartilhar, linkDe, conta, banco, bancoUrl, botaoEntrar, aoTrocarConta, garantirTermos, TIPOS, PACOTES, DISPUTAS, EXPLICACAO, VAGA, CAMISA, epoca, mais, vence, vagasDe }) {
    const vivo = V.criar({ banco, pessoa: conta.atual, url: bancoUrl });
    const btn = (classe, texto, onclick) => h("button", { class: classe, type: "button", onclick }, texto);
    const topo = (titulo, voltar, rotulo = "Sair") => h("header", { class: "topo" }, typeof titulo === "string" ? h("h1", null, titulo) : titulo, btn("leve", rotulo, voltar));

    const textoConvite = ({ disputa, clube }) =>
      `Duelo 5x5 ao vivo: vence o time ${mais(disputa).toUpperCase()}. ${clube ? "Só o clube, vale jogador de qualquer época." : "Clube e época, 20 segundos por sorteio."} Entra na sala para jogar comigo:`;

    const quadroModo = (disputa, compacto) => h("div", { class: `quadro-modo${compacto ? " compacto" : ""}` },
      compacto ? h("h2", null, vence(disputa)) : h("h1", { id: "modo-titulo" }, vence(disputa)),
      h("p", null, EXPLICACAO[R.disputaDe(disputa)]));

    const lerPena = (sala, r) => {
      const g = ler("vivoPena", null);
      return g && g.sala === sala && g.r === r && Number.isFinite(g.pena) ? g.pena : 0;
    };
    const guardarPena = (sala, r, pena) => guardar("vivoPena", pena ? { sala, r, pena } : null);

    function telaErro(titulo, mensagem, repetir) {
      mostrar(h("div", { class: "pilha inicio" },
        topo(marca(), () => { limparEndereco(); telaInicio(); }, "Início"),
        h("h1", { class: "pergunta" }, titulo),
        h("p", { role: "alert" }, mensagem),
        repetir ? btn("acao", "Tentar de novo", repetir) : null,
        btn("leve", "Voltar ao início", () => { limparEndereco(); telaInicio(); })));
    }

    // ---------- Criar sala ----------
    function telaCriar(inicial) {
      limparEndereco();
      const pref = { pacote: "BR", disputa: "forca", tipo: "epoca", ...ler("pref", {}), ...(inicial || {}) };
      if (!TIPOS[pref.tipo]) pref.tipo = "epoca";
      if (!PACOTES[pref.pacote]) pref.pacote = "BR";
      pref.disputa = R.disputaDe(pref.disputa);
      if (pref.tipo === "clube" && pref.disputa === "velho") pref.disputa = "forca";

      if (!conta.atual()) {
        const retorno = h("p", { role: "status" });
        mostrar(h("div", { class: "pilha inicio" },
          topo("Jogar ao vivo", telaInicio, "Início"),
          camisaDaCasa("Ao vivo", "Duelo 5x5", 5),
          h("p", null, "Os dois veem o mesmo sorteio ao mesmo tempo, disputam os nomes e têm 20 segundos por rodada. Entre com o Google para criar uma sala."),
          conta.ligada ? botaoEntrar("acao", "Entrar com o Google", retorno) : h("p", null, "Abra o jogo pelo site para jogar ao vivo."),
          retorno));
        aoTrocarConta((eu) => { if (eu) telaCriar(pref); });
        return;
      }

      const retorno = h("p", { role: "status" });
      const disputas = h("div");
      const pintarDisputas = () => {
        const { velho, ...semIdade } = DISPUTAS;
        if (pref.tipo === "clube" && pref.disputa === "velho") pref.disputa = "forca";
        disputas.replaceChildren(escolha("Vence o time mais", "vivo-disputa", pref.tipo === "clube" ? semIdade : { ...semIdade, velho }, pref.disputa, (v) => { pref.disputa = v; }));
      };
      pintarDisputas();

      const criarBtn = btn("acao", "Criar sala", async () => {
        criarBtn.disabled = true;
        retorno.textContent = "Preparando a sala...";
        if (!(await garantirTermos())) {
          criarBtn.disabled = false;
          retorno.textContent = "Para jogar ao vivo é preciso aceitar os termos atuais.";
          return;
        }
        const r = await vivo.criarSala({ pacote: pref.pacote, disputa: pref.disputa, clube: pref.tipo === "clube", nome: conta.atual().nome });
        if (!r.ok) {
          criarBtn.disabled = false;
          retorno.textContent = r.motivo === "rede" ? "Sem conexão agora. Confira a internet e tente de novo." : "Não deu para criar a sala agora. Tente de novo.";
          return;
        }
        history.replaceState(null, "", linkDe("v", r.sala));
        entrarNaSala(r.sala, "a");
      });

      mostrar(h("div", { class: "pilha" },
        topo("Jogar ao vivo", telaInicio, "Início"),
        h("p", null, "Cinco rodadas simultâneas de 20 segundos. Quem confirma um jogador primeiro fica com ele."),
        escolha("Cada sorteio traz", "vivo-tipo", TIPOS, pref.tipo, (v) => { pref.tipo = v; pintarDisputas(); }),
        disputas,
        escolha("Sorteios", "vivo-pacote", PACOTES, pref.pacote, (v) => { pref.pacote = v; }),
        criarBtn, retorno));
      aoTrocarConta((eu) => { if (!eu) telaCriar(pref); });
    }

    // ---------- Abrir sala por link (#v=<sala>) ----------
    async function abrirSala(salaId) {
      if (!R.ID.test(salaId)) return telaErro("Este link veio incompleto", "Esta sala não existe ou o link veio incompleto.");
      mostrar(h("div", { class: "pilha" }, topo(marca(), () => { limparEndereco(); telaInicio(); }, "Início"), h("p", { role: "status" }, "Carregando a sala...")));
      let aqui = true;
      quandoSair(() => { aqui = false; });

      const rv = await vivo.lerVivo(salaId);
      if (!aqui) return;
      if (!rv.ok) {
        if (rv.tentarDepois) return telaErro("Sem conexão", "Sem conexão agora. Confira a internet e tente de novo.", () => abrirSala(salaId));
        return telaErro("Sala não encontrada", "Esta sala não existe ou o link veio incompleto.");
      }
      const dados = rv.valor;
      if (!dados || !dados.jogadores || !dados.jogadores.a) {
        if ((ler("vivoSala", null) || {}).sala === salaId) guardar("vivoSala", null);
        return telaErro("Sala não encontrada", "Esta sala não existe ou o link veio incompleto.");
      }

      const eu = conta.atual();
      const donoNome = dados.jogadores.a.nome;
      const temB = Boolean(dados.jogadores.b);
      const tipoTxt = dados.clube ? "Só o clube: vale jogador de qualquer época" : "Clube e época";

      // Antes do login: mostra quem convidou e o modo, e volta para a mesma sala após entrar.
      if (!eu) {
        const retorno = h("p", { role: "status" });
        mostrar(h("div", { class: "pilha inicio" },
          marca(),
          h("h1", { class: "pergunta" }, temB ? `${donoNome} x ${dados.jogadores.b.nome}` : `${donoNome} chamou você ao vivo`),
          quadroModo(dados.disputa, true),
          camisaDaCasa(donoNome, "Ao vivo", 10),
          h("p", { class: "sub" }, `${PACOTES[dados.pacote]} · ${tipoTxt} · 20 segundos por sorteio.`),
          h("p", null, temB ? "Esta sala já tem dois jogadores. Se um deles for você, entre com o Google para voltar à partida." : "Os dois jogam juntos ao mesmo tempo. Entre com o Google para entrar na sala."),
          conta.ligada ? botaoEntrar("acao", "Entrar com o Google", retorno) : h("p", null, "Abra o jogo pelo site para jogar ao vivo."),
          retorno,
          btn("leve", "Ir para o início", () => { limparEndereco(); telaInicio(); })));
        aoTrocarConta((agora) => { if (agora) abrirSala(salaId); });
        return;
      }

      const idRes = await vivo.identificarLado(salaId);
      if (!aqui) return;
      if (!idRes.ok) return telaErro("Sem conexão", "Sem conexão agora. Confira a internet e tente de novo.", () => abrirSala(salaId));
      if (idRes.lado) return entrarNaSala(salaId, idRes.lado, dados);

      // Usuário logado, mas não é jogador da sala.
      if (temB || dados.estado !== "esperando") {
        return telaErro(dados.estado === "fim" ? "Esta partida já terminou" : "Sala cheia",
          dados.estado === "fim" ? `A partida entre ${donoNome} e ${dados.jogadores.b ? dados.jogadores.b.nome : "seu adversário"} já acabou.` : "Esta sala já está cheia. Só cabem dois jogadores por enquanto.");
      }

      // Convite pronto para o jogador B entrar.
      const retorno = h("p", { role: "status" });
      let aquiConvite = true;
      const entrarBtn = btn("acao", "Entrar na sala", async () => {
        entrarBtn.disabled = true;
        retorno.textContent = "Entrando na sala...";
        if (!(await garantirTermos())) {
          entrarBtn.disabled = false;
          retorno.textContent = "Para jogar ao vivo é preciso aceitar os termos atuais.";
          return;
        }
        const r = await vivo.entrarSala(salaId, conta.atual().nome);
        if (!aquiConvite) return;
        if (!r.ok) {
          entrarBtn.disabled = false;
          retorno.textContent = r.motivo === "rede" ? "Sem conexão agora. Confira a internet e tente de novo." : "Esta sala já ficou cheia.";
          return;
        }
        entrarNaSala(salaId, "b");
      });

      mostrar(h("div", { class: "pilha inicio" },
        marca(),
        h("h1", { class: "pergunta" }, `${donoNome} chamou você ao vivo`),
        quadroModo(dados.disputa, true),
        camisaDaCasa(donoNome, "Ao vivo", 10),
        h("p", { class: "sub" }, `${PACOTES[dados.pacote]} · ${tipoTxt} · 20 segundos por sorteio.`),
        entrarBtn, retorno,
        btn("leve", "Ir para o início", () => { limparEndereco(); telaInicio(); })));
      quandoSair(() => { aquiConvite = false; });
      entrarBtn.focus({ preventScroll: true });
      aoTrocarConta((agora) => { if (!agora) abrirSala(salaId); });
    }

    // ---------- Sessão ativa da sala (espera -> modo -> rodadas -> resultado) ----------
    function entrarNaSala(salaId, lado, inicial = null) {
      const rival = V.outroLado(lado);
      let estado = inicial;
      const segredos = {}, sorteios = [], lances = {}, travas = {}, meuExtra = {}, meuLance = {}, contestados = [];
      let telaAtual = "", rodadaEmTela = -1, faseEmTela = "", encerrando = false, iniciandoRodada = -1, naSala = true, desconectado = false;
      const buscouSeg = new Set(), buscouRev = new Set(), buscouMeu = new Set();

      guardar("vivoSala", { sala: salaId, uid: conta.atual().uid, em: Date.now() });

      const raizTela = h("div", { class: "vivo-raiz" });
      const bannerRede = h("p", { class: "vivo-rede", role: "alert" });
      mostrar(bannerRede, raizTela);

      const avisoRede = (txt) => { bannerRede.textContent = txt || ""; };
      const sairDaSala = () => {
        if (estado && estado.estado === "jogando" && !confirm("Sair da sala ao vivo? O relógio continua correndo. Dá para voltar pela tela inicial.")) return;
        sub.fechar();
        limparEndereco();
        telaInicio();
      };

      const sub = vivo.acompanhar(salaId, (novo) => {
        desconectado = false;
        avisoRede("");
        estado = novo;
        atualizar();
      }, (motivo) => {
        desconectado = true;
        avisoRede(motivo === "cancel" ? "Conexão com a sala encerrada. Recarregue ou volte ao início." : "Sem conexão com a sala. Tentando voltar...");
      });

      // Sincroniza relógio ao entrar/recarregar e ao voltar de aba oculta ou queda de rede.
      const resincronizar = async () => {
        if (estado && estado.estado === "fim") return;
        await vivo.sincronizarRelogio(salaId, lado);
        const rv = await vivo.lerVivo(salaId);
        if (!naSala || (estado && estado.estado === "fim")) return;
        if (rv.ok && rv.valor) {
          desconectado = false;
          avisoRede("");
          estado = rv.valor;
          atualizar();
        }
      };
      const aoVoltar = () => {
        if (document.hidden || (estado && estado.estado === "fim")) return;
        sub.reconectar();
        resincronizar();
      };
      const aoFicarOffline = () => { desconectado = true; avisoRede("Sem internet. Tentando voltar..."); };
      // O navegador pode guardar a página ao sair e trazê-la de volta como estava: solta a conexão e reabre na volta.
      const aoFecharPagina = () => sub.pausar();
      const aoReabrirPagina = (ev) => { if (ev.persisted) aoVoltar(); };
      document.addEventListener("visibilitychange", aoVoltar);
      addEventListener("online", aoVoltar);
      addEventListener("offline", aoFicarOffline);
      addEventListener("pagehide", aoFecharPagina);
      addEventListener("pageshow", aoReabrirPagina);
      quandoSair(() => {
        naSala = false;
        sub.fechar();
        document.removeEventListener("visibilitychange", aoVoltar);
        removeEventListener("online", aoVoltar);
        removeEventListener("offline", aoFicarOffline);
        removeEventListener("pagehide", aoFecharPagina);
        removeEventListener("pageshow", aoReabrirPagina);
      });
      resincronizar();

      const opcoes = () => ({ pacote: estado.pacote, clube: Boolean(estado.clube) });
      const rodadaAtualIndice = () => {
        if (!estado || !estado.rodadas) return -1;
        let ult = -1;
        for (let i = 0; i < V.RODADAS; i++) if (estado.rodadas[i] && Number.isFinite(estado.rodadas[i].inicio)) ult = i;
        return ult;
      };

      async function garantirSegredosAte(r) {
        let mudou = false;
        for (let i = 0; i <= r; i++) {
          if (i < r) garantirRevelacao(i);
          if (segredos[i] || buscouSeg.has(i)) continue;
          buscouSeg.add(i);
          const rs = await vivo.lerSegredos(salaId, i);
          buscouSeg.delete(i);
          if (rs.ok && rs.valor && rs.valor.a && rs.valor.b) { segredos[i] = rs.valor; mudou = true; }
        }
        if (mudou) {
          const ids = V.sorteiosAte(segredos, r, opcoes());
          if (ids) for (let i = 0; i < ids.length; i++) sorteios[i] = ids[i];
          atualizar();
        }
      }

      async function garantirRevelacao(r) {
        if (lances[r] || buscouRev.has(r)) return;
        buscouRev.add(r);
        const rev = await vivo.lerRevelacao(salaId, r);
        buscouRev.delete(r);
        if (rev.ok) { lances[r] = rev.lances; travas[r] = rev.trava; atualizar(); }
      }

      async function garantirMeusDados(r) {
        if (buscouMeu.has(r)) return;
        buscouMeu.add(r);
        const info = estado && estado.rodadas && estado.rodadas[r];
        const tarefas = [];
        if (info && info.extra && info.extra[lado] && !meuExtra[r]) {
          tarefas.push(vivo.lerMeuExtra(salaId, r, lado).then((x) => { if (x.ok && x.valor) meuExtra[r] = x.valor; }));
        }
        if (info && info.pronto && info.pronto[lado] && !meuLance[r]) {
          tarefas.push(vivo.lerMeuLance(salaId, r, lado).then((x) => { if (x.ok && x.valor) meuLance[r] = x.valor; }));
        }
        if (tarefas.length) { await Promise.all(tarefas); atualizar(); }
        buscouMeu.delete(r);
      }

      // Tick único de 100ms gerenciando relógio, fim automático da rodada e início automático da próxima.
      let onTick = null;
      aCada(100, () => {
        if (!estado || estado.estado !== "jogando") return;
        const r = rodadaAtualIndice();
        if (r < 0) return;
        const info = estado.rodadas[r];
        const agora = vivo.agoraServidor();
        if (onTick) onTick(agora);

        if (V.rodadaEncerrada(info, agora)) {
          if (faseEmTela !== "revelacao" || rodadaEmTela !== r) atualizar();
          garantirRevelacao(r);
          // Inicia próxima rodada automaticamente após o intervalo de 4 s.
          if (r + 1 < V.RODADAS && V.podeIniciarRodada(estado, r + 1, agora) && iniciandoRodada !== r + 1) {
            iniciandoRodada = r + 1;
            vivo.iniciarRodada(salaId, r + 1).finally(() => { if (iniciandoRodada === r + 1) iniciandoRodada = -1; });
          } else if (r === V.RODADAS - 1 && !encerrando && agora >= V.fimDaRodada(info) + V.INTERVALO) {
            encerrando = true;
            vivo.encerrar(salaId).finally(() => { encerrando = false; });
          }
        }
      });

      function meuTimeAte(limiteR) {
        const tm = V.montarTimes(estado, sorteios.slice(0, limiteR), lances, travas);
        return tm[lado].time;
      }

      // Aviso de rival ausente. Some sozinho se ele voltar a responder.
      function caixaAbandono() {
        const caixa = h("div", { class: "pilha" });
        let mostrada = null;
        const pintar = () => {
          const rodada = V.rivalSumiu(estado, lado, vivo.agoraServidor());
          if (rodada === mostrada) return;
          mostrada = rodada;
          if (rodada === null) return caixa.replaceChildren();
          const encBtn = btn("acao segunda perigo", "Encerrar a partida", async () => {
            encBtn.disabled = true;
            const res = await vivo.encerrar(salaId, { lado, r: rodada });
            if (!res.ok) encBtn.disabled = false;
          });
          caixa.replaceChildren(h("p", { class: "nota-local" }, `${estado.jogadores[rival].nome} não respondeu nas últimas duas rodadas.`), encBtn);
        };
        pintar();
        return { caixa, pintar };
      }

      function pintarEspera() {
        onTick = null;
        const link = () => linkDe("v", salaId);
        const tipoTxt = estado.clube ? "Só o clube: vale jogador de qualquer época" : "Clube e época";
        raizTela.replaceChildren(h("div", { class: "pilha inicio" },
          topo(marca(), sairDaSala),
          h("h1", { class: "pergunta" }, "Sala criada"),
          quadroModo(estado.disputa, true),
          h("ul", { class: "modo-detalhes" },
            h("li", null, tipoTxt),
            h("li", null, PACOTES[estado.pacote]),
            h("li", null, "20 segundos por sorteio")),
          h("p", { class: "vivo-status", role: "status" }, "Esperando seu adversário entrar pelo link..."),
          ...compartilhar("Mandar o convite", textoConvite(estado), link)));
        avisar("Sala criada. Mande o convite para seu adversário entrar.");
      }

      function pintarModoAntes() {
        onTick = null;
        const d = R.disputaDe(estado.disputa);
        const tipoTxt = estado.clube ? "Só o clube: vale jogador de qualquer época" : "Clube e época";
        const retorno = h("p", { role: "status" });
        // Só quem criou a sala começa: ele pode estar fora da tela, mandando o convite.
        const dono = lado === "a", nomeA = estado.jogadores.a.nome, nomeB = estado.jogadores.b.nome;
        const comecar = btn("acao", "Começar", async () => {
          comecar.disabled = true;
          retorno.textContent = "Começando...";
          const res = await vivo.iniciarRodada(salaId, 0);
          if (!res.ok) {
            comecar.disabled = false;
            retorno.textContent = res.motivo === "rede" ? "Sem conexão agora. Tente de novo." : "Aguardando os dois ficarem prontos...";
          }
        });
        raizTela.replaceChildren(h("section", { class: "tela-modo", "aria-labelledby": "modo-titulo" },
          topo(marca(), sairDaSala),
          h("div", { class: "modo-corpo" },
            h("p", { class: "vivo-dupla" }, `${nomeA} x ${nomeB}`),
            quadroModo(d, false),
            h("ul", { class: "modo-detalhes" },
              h("li", null, tipoTxt),
              h("li", null, PACOTES[estado.pacote]),
              h("li", null, "20 segundos por sorteio")),
            h("p", { class: "vivo-status", role: "status" }, dono ? `${nomeB} entrou na sala.` : `Esperando ${nomeA} começar...`),
            dono ? comecar : null, retorno)));
        avisar(`${vence(d)}. ${EXPLICACAO[d]} ${nomeA} contra ${nomeB}. ${dono ? "Toque em Começar." : `Esperando ${nomeA} começar.`}`);
        if (dono) comecar.focus({ preventScroll: true });
      }

      function pintarJogada(r) {
        const info = estado.rodadas[r];
        const sId = sorteios[r];
        const s = sId && R.sorteioDe(sId);
        const timeAtual = meuTimeAte(r);
        let pena = lerPena(salaId, r);
        let opcoesBusca = [], marcada = 0, enviando = false, passando = false, mostrouTempo = null, jaAcabouPessoal = false;
        const jaRespondi = () => Boolean((estado.rodadas[r] && estado.rodadas[r].pronto && estado.rodadas[r].pronto[lado]) || meuLance[r]);

        const relogio = h("div", { class: "relogio", "aria-hidden": "true" });
        const statusRival = h("p", { class: "vivo-status", role: "status" });
        const livres = R.vagasLivres(timeAtual);
        const falta = [...new Set(livres)].map((v) => { const n = livres.filter((x) => x === v).length; return n > 1 ? `${n} ${VAGA[v].toLowerCase()}s` : VAGA[v].toLowerCase(); });
        const faltam = h("p", { class: "faltam" }, `${livres.length > 1 ? "Faltam" : "Falta"} ${falta.length > 1 ? `${falta.slice(0, -1).join(", ")} e ${falta.at(-1)}` : falta[0]}`);
        const campo = h("input", { class: "campo-nome", type: "text", placeholder: "Quem jogou lá?", "aria-label": "Nome do jogador", role: "combobox", "aria-autocomplete": "list", "aria-expanded": "false", "aria-controls": "sugestoes", autocomplete: "off", autocorrect: "off", autocapitalize: "words", spellcheck: "false", enterkeyhint: "done", maxlength: 40 });
        const lista = h("div");
        const recado = h("div", { role: "alert" });

        const resetarPassar = () => {
          if (!passando) return;
          passando = false;
          passarBtn.textContent = "Não sei, passar";
          passarBtn.classList.remove("perigo");
        };
        const passarBtn = btn("leve", "Não sei, passar", async () => {
          if (enviando || jaRespondi()) return;
          if (!passando) {
            passando = true;
            passarBtn.textContent = "Passar mesmo? A vaga fica vazia";
            passarBtn.classList.add("perigo");
            return;
          }
          enviando = true;
          passarBtn.disabled = true;
          const res = await vivo.passar({ salaId, r, lado, pena, motivo: "passou" });
          enviando = false;
          if (res.ok) { meuLance[r] = res.lance || { passou: true, pena }; atualizar(); return; }
          passarBtn.disabled = false;
          resetarPassar();
          recado.replaceChildren(h("div", { class: "recado erro" }, res.motivo === "rede" ? "Sem conexão agora. Tente de novo." : "O tempo acabou."));
        });
        passarBtn.disabled = true;

        const painel = h("section", { class: "painel" });
        const agoraIni = vivo.agoraServidor();
        const emGiro = agoraIni < info.inicio + V.GIRO;
        const camisa = s ? vestir(s, { girar: emGiro }) : { caixa: h("div", { class: "cabide" }, camisaDaCasa("Sorteando...", "Ao vivo", "?")), trocar() {} };
        const areaInteracao = h("div");
        const areaEspera = h("div", { class: "vivo-aguarde" });
        const abandono = caixaAbandono();

        let aguardeTexto = "";
        const pintarAguarde = () => {
          const ml = meuLance[r];
          const txt = ml && ml.n ? `Você escolheu ${ml.n}.` : ml && ml.passou ? "Você passou esta rodada." : ml && ml.tempo ? "Seu tempo acabou." : "Resposta enviada.";
          areaInteracao.hidden = true;
          areaEspera.hidden = false;
          if (txt !== aguardeTexto) {
            aguardeTexto = txt;
            areaEspera.replaceChildren(h("p", { class: "vivo-confirmado" }, txt), h("p", null, `Esperando ${estado.jogadores[rival].nome}...`));
          }
        };

        areaInteracao.append(faltam, campo, lista, recado, h("div", { class: "atalhos" }, passarBtn));
        painel.append(camisa.caixa, relogio, statusRival, areaInteracao, areaEspera, abandono.caixa);
        if (jaRespondi()) pintarAguarde();
        else areaEspera.hidden = true;

        const escalacao = h("ol", { class: "escalacao", style: { "--t": "50px" } }, vagasDe(timeAtual).map(({ i, v, j }) =>
          h("li", null, h("span", { class: "assento" }, botao(i, j && j.s)), h("span", { style: { "--n": Math.max(...(j ? j.n : VAGA[v]).split(/[ -]/).map((x) => x.length)) } }, j ? j.n : VAGA[v]))));

        raizTela.replaceChildren(
          topo(`Rodada ${r + 1} de ${V.RODADAS}: ${mais(estado.disputa)}`, sairDaSala),
          escalacao,
          painel);
        if (!jaRespondi()) campo.focus({ preventScroll: true });
        if (s) avisar(`Rodada ${r + 1}. ${s.clube}, ${epoca(s)}.`);

        const jaAnotado = (n) => contestados.some((c) => c.s === sId && R.normalizar(c.n) === R.normalizar(n));
        const anotarContestado = (n) => { if (sId && n && !jaAnotado(n)) contestados.push({ n, s: sId }); };

        function pintarLista() {
          const itens = opcoesBusca.map((nome, i) => h("li", { role: "presentation" },
            h("button", { type: "button", role: "option", id: `sugestao-${i}`, tabindex: "-1", "aria-selected": String(i === marcada), class: i === marcada ? "marcada" : null, onclick: () => responder(nome) }, nome)));
          lista.replaceChildren(...(itens.length ? [h("ul", { class: "sugestoes", id: "sugestoes", role: "listbox", "aria-label": "Jogadores" }, itens)] : []));
          campo.setAttribute("aria-expanded", String(itens.length > 0));
          if (itens.length) campo.setAttribute("aria-activedescendant", `sugestao-${marcada}`); else campo.removeAttribute("aria-activedescendant");
        }
        function sugerir() {
          const bruto = campo.value, texto = R.limparNome(bruto, 40);
          marcada = 0;
          opcoesBusca = R.buscar(texto, 5, Boolean(estado.clube));
          pintarLista();
          if (!opcoesBusca.length && (texto.match(/\p{L}/gu) || []).length >= 3) {
            let extra = null;
            if (texto && R.nomeValido(bruto)) {
              if (jaAnotado(texto)) extra = h("span", { class: "leve" }, "Anotado para conferir no fim.");
              else {
                const anotar = btn("leve", "Ele existe, anotar", () => {
                  anotarContestado(texto);
                  anotar.replaceWith(h("span", { class: "leve" }, "Anotado para conferir no fim."));
                  campo.focus({ preventScroll: true });
                });
                extra = anotar;
              }
            }
            lista.replaceChildren(h("div", { class: "recado", role: "status" }, "Não achamos esse jogador. Confira o nome ou tente outro.", extra));
          }
        }
        campo.addEventListener("input", () => { resetarPassar(); recado.replaceChildren(); sugerir(); });
        campo.addEventListener("keydown", (e) => {
          if ((e.key === "ArrowDown" || e.key === "ArrowUp") && opcoesBusca.length) {
            e.preventDefault();
            marcada = (marcada + (e.key === "ArrowDown" ? 1 : opcoesBusca.length - 1)) % opcoesBusca.length;
            pintarLista();
          } else if (e.key === "Enter" && !e.isComposing) {
            e.preventDefault();
            if (opcoesBusca[marcada]) responder(opcoesBusca[marcada]);
            else if (!lista.firstChild) sugerir();
          }
        });

        function limpar() { campo.value = ""; opcoesBusca = []; pintarLista(); campo.focus({ preventScroll: true }); }
        const erro = (texto, extra) => { limpar(); recado.replaceChildren(h("div", { class: "recado erro" }, texto, extra)); };

        async function enviarEscolha(nome, vaga) {
          if (enviando || jaRespondi()) return;
          enviando = true;
          campo.disabled = true;
          passarBtn.disabled = true;
          const res = await vivo.responder({ salaId, r, lado, sorteioId: sId, nome, vaga, pena, meuExtra: meuExtra[r] || null, limite: V.limiteDe(estado.rodadas[r]) });
          enviando = false;
          campo.disabled = false;
          if (res.ok) {
            meuLance[r] = res.lance;
            pintarAguarde();
            avisar(`${nome} confirmado. Esperando ${estado.jogadores[rival].nome}.`);
            return;
          }
          passarBtn.disabled = false;
          if (res.motivo === "pegado") {
            if (res.extra) {
              meuExtra[r] = res.extraRegistro;
              limpar();
              recado.replaceChildren(h("div", { class: "recado vivo-extra" }, "Já pegaram! +5 segundos para pensar em outro."));
              avisar("Já pegaram! Mais 5 segundos para pensar em outro.");
            } else {
              limpar();
              recado.replaceChildren(h("div", { class: "recado vivo-extra" }, "Já pegaram. Tente outro jogador."));
              avisar("Já pegaram. Tente outro jogador.");
            }
            return;
          }
          if (res.motivo === "rede") {
            recado.replaceChildren(h("div", { class: "recado erro" }, "Sem conexão agora. Tente enviar de novo."));
            campo.focus({ preventScroll: true });
            return;
          }
          recado.replaceChildren(h("div", { class: "recado erro" }, "O tempo acabou."));
        }

        function responder(nome) {
          if (!sId || enviando || jaRespondi()) return;
          const tp = V.tempoPessoal(estado.rodadas[r], lado, pena, vivo.agoraServidor());
          if (tp.fase !== "jogando") return;
          const av = R.avaliar(timeAtual, sId, nome);
          if (av.erro === "clube") {
            pena += R.PENA;
            guardarPena(salaId, r, pena);
            const certo = btn("leve", "Ele jogou lá, sim", () => {
              anotarContestado(nome);
              certo.replaceWith(h("span", { class: "leve" }, "Anotado para conferir no fim. Os 5 segundos não voltam."));
              campo.focus({ preventScroll: true });
            });
            erro(`${nome} não está na nossa lista desse sorteio. Menos 5 segundos.`, certo);
            return;
          }
          if (av.erro === "vaga") return erro(`${nome} joga de ${av.vagas.map((v) => VAGA[v].toLowerCase()).join(" ou ")}, e essa vaga já está ocupada. Tente outro.`);
          if (av.erro === "repetido") return erro(`${nome} já está no seu time. Tente outro.`);
          if (av.vagas.length === 1) return enviarEscolha(av.jogador.nome, av.vagas[0]);
          opcoesBusca = [];
          recado.replaceChildren();
          lista.replaceChildren(h("p", { class: "recado" }, `${av.jogador.nome} entra em qual vaga?`),
            h("div", { class: "vagas" }, av.vagas.map((v) => btn("acao", VAGA[v], () => enviarEscolha(av.jogador.nome, v)))));
          lista.querySelector("button").focus({ preventScroll: true });
        }

        const atualizarAvisosRival = () => {
          const cur = estado && estado.rodadas && estado.rodadas[r];
          if (!cur) return;
          if (jaRespondi()) pintarAguarde();
          const rivalPronto = Boolean(cur.pronto && cur.pronto[rival]);
          const rivalExtra = Boolean(cur.extra && cur.extra[rival]);
          const txt = rivalPronto && !jaRespondi() ? "Seu adversário já respondeu."
            : rivalExtra ? "Seu adversário tentou o mesmo nome e ganhou 5 segundos."
            : "";
          if (statusRival.textContent !== txt) statusRival.textContent = txt;
        };

        onTick = (agora) => {
          const cur = estado && estado.rodadas && estado.rodadas[r];
          if (!cur) return;
          atualizarAvisosRival();
          abandono.pintar();
          const tp = V.tempoPessoal(cur, lado, pena, agora);
          const total = V.TEMPO + (cur.extra && cur.extra[lado] ? V.EXTRA : 0);
          if (tp.fase === "giro") {
            passarBtn.disabled = true;
            relogio.dataset.unidade = "prepare-se";
            relogio.style.setProperty("--resta", 1);
            return;
          }
          if (!jaRespondi() && !enviando) passarBtn.disabled = false;
          const seg = Math.ceil(tp.resta / 1000);
          if (seg !== mostrouTempo) {
            mostrouTempo = seg;
            camisa.trocar(seg);
            relogio.dataset.unidade = seg === 1 ? "segundo" : "segundos";
            if (!jaRespondi() && (seg === 10 || seg === 5)) avisar(`${seg} segundos.`);
          }
          relogio.style.setProperty("--resta", Math.min(1, tp.resta / total));
          painel.classList.toggle("acabando", tp.resta <= 5000);
          // Se o tempo pessoal acabou por punição de 5s antes do LIMITE, registra timeout para destravar a rodada.
          if (tp.fase === "esgotado" && !jaRespondi() && !jaAcabouPessoal && !enviando && agora < V.limiteDe(cur)) {
            jaAcabouPessoal = true;
            vivo.passar({ salaId, r, lado, pena, motivo: "tempo" }).then((res) => {
              if (res.ok) { meuLance[r] = res.lance || { tempo: true, pena }; pintarAguarde(); }
              else jaAcabouPessoal = false;
            });
          }
        };
        onTick(vivo.agoraServidor());
      }

      function pintarRevelacao(r) {
        const info = estado.rodadas[r];
        const sId = sorteios[r], s = sId && R.sorteioDe(sId);
        const rev = lances[r];
        const contagem = h("p", { class: "vivo-proxima", role: "status" });
        const abandono = caixaAbandono();
        let corpo;

        if (!rev || !sId) {
          corpo = h("p", { role: "status" }, "Revelando as respostas...");
        } else {
          const antes = { a: V.montarTimes(estado, sorteios.slice(0, r), lances, travas).a.time, b: V.montarTimes(estado, sorteios.slice(0, r), lances, travas).b.time };
          const conf = V.conferirRodada(sId, rev, travas[r] || {}, antes);
          const d = R.disputaDe(estado.disputa);
          const cartao = (quem, res) => {
            const ficha = res.item ? R.ficha(res.item, d) : null;
            const nomeJog = res.item ? res.item.n : res.motivo === "passou" ? "Passou" : res.motivo === "invalido" ? "Vaga vazia" : "Tempo esgotado";
            const detalhe = ficha ? `${VAGA[res.item.v]} · ${ficha.texto}${ficha.extra ? ` (${ficha.extra})` : ""}` : "Vaga vazia";
            return h("li", { class: `vivo-carta${quem === lado ? " minha" : ""}` },
              h("span", { class: "vivo-dono" }, quem === lado ? "Você" : estado.jogadores[quem].nome),
              h("strong", null, nomeJog),
              h("span", { class: "vivo-detalhe" }, detalhe));
          };
          corpo = h("ul", { class: "vivo-revelacao" }, cartao(lado, conf[lado]), cartao(rival, conf[rival]));
          const euTxt = conf[lado].item ? conf[lado].item.n : "vaga vazia";
          const eleTxt = conf[rival].item ? conf[rival].item.n : "vaga vazia";
          avisar(`Fim da rodada ${r + 1}. Você: ${euTxt}. ${estado.jogadores[rival].nome}: ${eleTxt}.`);
        }

        raizTela.replaceChildren(h("div", { class: "pilha" },
          topo(`Rodada ${r + 1} de ${V.RODADAS}: ${mais(estado.disputa)}`, sairDaSala),
          s ? vestir(s, { n: r + 1 }).caixa : null,
          corpo,
          contagem,
          abandono.caixa));

        onTick = (agora) => {
          if (r < V.RODADAS - 1) abandono.pintar();
          const fim = V.fimDaRodada(info);
          const falta = Math.max(0, Math.ceil((fim + V.INTERVALO - agora) / 1000));
          contagem.textContent = r + 1 < V.RODADAS ? (falta > 0 ? `Próximo sorteio em ${falta} s...` : "Abrindo próximo sorteio...")
            : (falta > 0 ? `Mostrando o resultado em ${falta} s...` : "Abrindo o resultado...");
        };
        onTick(vivo.agoraServidor());
      }

      async function mostrarResultadoFinal() {
        sub.fechar();
        onTick = null;
        const casca = (...partes) => raizTela.replaceChildren(h("div", { class: "pilha inicio" }, topo(marca(), () => { limparEndereco(); telaInicio(); }, "Início"), ...partes));
        const ultima = (estado.rodadas || [])[rodadaAtualIndice()], fechando = ultima && ultima.pronto && !V.rodadaEncerrada(ultima, vivo.agoraServidor());
        casca(h("p", { role: "status" }, fechando ? "Montando o resultado. Pode levar até 30 segundos, enquanto a última rodada fecha." : "Montando o resultado..."));
        const res = await vivo.lerResultado(salaId);
        if (!naSala) return;
        if (!res.ok) {
          const repetir = btn("acao", "Tentar de novo", mostrarResultadoFinal);
          casca(h("h1", { class: "pergunta" }, "Não deu para montar o resultado"),
            h("p", { role: "alert" }, "A partida está salva. Confira a internet e tente de novo."), repetir);
          repetir.focus({ preventScroll: true });
          return;
        }
        const times = V.montarTimes(res.vivo, res.ids, res.lances, res.travas);
        guardarPena(salaId, -1, 0);
        guardar("vivoSala", null);
        limparEndereco();
        telaDuelos({
          modo: "vivo",
          eu: times[lado],
          rival: times[rival],
          disputa: res.vivo.disputa,
          pacote: res.vivo.pacote,
          clube: Boolean(res.vivo.clube),
          ids: res.ids,
          contestados,
          jogarDeNovo: () => telaCriar({ pacote: res.vivo.pacote, disputa: res.vivo.disputa, tipo: res.vivo.clube ? "clube" : "epoca" }),
        }, true);
      }

      function atualizar() {
        if (!estado) return;
        if (estado.estado === "fim") {
          if (telaAtual !== "fim") { telaAtual = "fim"; mostrarResultadoFinal(); }
          return;
        }
        if (estado.estado === "esperando") {
          const modoTela = estado.jogadores && estado.jogadores.b ? "modo" : "espera";
          if (telaAtual !== modoTela) {
            telaAtual = modoTela;
            if (modoTela === "espera") pintarEspera();
            else pintarModoAntes();
          }
          return;
        }
        const r = rodadaAtualIndice();
        if (r < 0) return;
        garantirSegredosAte(r);
        garantirMeusDados(r);
        const info = estado.rodadas[r];
        const encerrada = V.rodadaEncerrada(info, vivo.agoraServidor());
        const fase = encerrada ? "revelacao" : "jogada";
        const temSorteio = Boolean(sorteios[r]);
        const temRev = Boolean(lances[r]);
        const prevRev = Array.from({ length: r }, (_, i) => (lances[i] ? 1 : 0)).join("");
        const chave = `${r}:${fase}:${temSorteio ? 1 : 0}:${temRev ? 1 : 0}:${prevRev}`;
        if (encerrada) garantirRevelacao(r);
        if (telaAtual !== chave) {
          telaAtual = chave;
          rodadaEmTela = r;
          faseEmTela = fase;
          if (fase === "jogada") pintarJogada(r);
          else pintarRevelacao(r);
        }
      }

      if (estado) atualizar();
    }

    // Atalho da tela inicial para a sala de onde a pessoa saiu antes de a partida acabar.
    function voltarParaSala() {
      const eu = conta.atual(), sala = V.salaLembrada(ler("vivoSala", null), eu && eu.uid, Date.now());
      return sala ? btn("acao", "Voltar para a sala ao vivo", () => { history.replaceState(null, "", linkDe("v", sala)); abrirSala(sala); }) : null;
    }

    return { telaCriar, abrirSala, voltarParaSala };
  }

  raiz.VivoTela = { criar };
})(window);
