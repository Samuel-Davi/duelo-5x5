// Telas do modo ao vivo (sala por link para 2 jogadores). Recebe de jogo.js as ferramentas de tela.
(function (raiz) {
  "use strict";
  const R = raiz.Regras, V = raiz.Vivo, T = raiz.Trofeus, Chamadas = raiz.Chamadas;

  function criar({ h, visitas, camisaDaCasa, vestir, botao, cabeca, pagina, entrada, Cena, icone, som, calmo, ICONES_DE, mostrar, avisar, quandoSair, depois, aCada, ler, guardar, escolha, telaInicio, telaDuelos, limparEndereco, compartilhar, linkDe, conta, banco, bancoUrl, botaoEntrar, aoTrocarConta, garantirTermos, TIPOS, PACOTES, DISPUTAS, EXPLICACAO, rotuloDe, deOnde, veste, semVelho, VAGA, CAMISA, mais, vence, vagasDe, anotar, trofeus, meusGrupos, telaTrofeus, abrirMaletas, maletas, sinalDaPartida, linhaDeAssistir, competitivo, compTela }) {
    const vivo = V.criar({ banco, pessoa: conta.atual, url: bancoUrl });
    const chamadas = Chamadas.criar({ banco, pessoa: conta.atual, agora: vivo.agoraServidor });
    const btn = (classe, texto, onclick) => h("button", { class: classe, type: "button", onclick }, texto);
    const irParaInicio = () => { limparEndereco(); telaInicio(); };
    const tela = (...partes) => h("div", { class: "tela sala" }, ...partes);

    const NO_CONVITE = { epoca: "Clube e época, 20 segundos por sorteio.", clube: "Só o clube, vale jogador de qualquer época.", letra: "Vem uma letra e uma posição, 20 segundos por sorteio." };
    // Duas linhas sobre a sala: o que cada sorteio traz e de onde vêm os jogadores.
    const TRAZ = { epoca: "Clube e época", clube: "Só o clube: vale jogador de qualquer época", letra: "Uma letra e uma posição por sorteio" };
    const deQuem = (sala) => (V.tipoDaSala(sala) === "letra" ? "Vale jogador de qualquer clube" : PACOTES[sala.pacote]);
    const textoConvite = (sala) =>
      `Duelo 5x5 ao vivo: vence o time ${mais(sala.disputa).toUpperCase()}. ${NO_CONVITE[V.tipoDaSala(sala)]} Entra na sala para jogar comigo:`;

    const quadroModo = (disputa) => h("div", { class: "quadro-modo compacto" },
      h("h2", null, vence(disputa)),
      h("p", null, EXPLICACAO[R.disputaDe(disputa)]));

    const linha = (i, texto) => h("li", null, icone(i), h("span", null, texto));
    const detalhes = (sala) => h("ul", { class: "modo-detalhes" },
      linha(V.tipoDaSala(sala) === "letra" ? "letra" : "camisa", TRAZ[V.tipoDaSala(sala)]),
      linha("bola", deQuem(sala)),
      linha("relogio", "20 segundos por sorteio"),
      sala.grupo ? linha("trofeu", "Vale troféus no grupo") : null,
      linhaDeAssistir((texto) => linha("grupo", texto), sala.grupo));
    const irParaSala = (sala, ...resto) => { history.replaceState(null, "", linkDe("v", sala)); entrarNaSala(sala, ...resto); };

    const lerPena = (sala, r) => {
      const g = ler("vivoPena", null);
      return g && g.sala === sala && g.r === r && Number.isFinite(g.pena) ? g.pena : 0;
    };
    const guardarPena = (sala, r, pena) => guardar("vivoPena", pena ? { sala, r, pena } : null);

    function telaErro(titulo, mensagem, repetir) {
      mostrar(tela(...entrada({ placa: "Ao vivo", titulo, voltar: irParaInicio, rotulo: "Início" }, [h("p", { role: "alert" }, mensagem)],
        [repetir ? btn("acao grande", "Tentar de novo", repetir) : null, btn(`acao ${repetir ? "escura" : "grande"}`, "Voltar ao início", irParaInicio)])));
    }

    // ---------- Competitivo ----------
    const irParaCompetir = () => { limparEndereco(); compTela().telaCompetir(); };
    // O que a busca de adversário pede à sala. O modo é sorteado, e a sala não vale troféus de grupo.
    const busca = {
      criarSala: () => {
        const m = raiz.Competitivo.modoDe(`sala:${Math.random()}`);
        return vivo.criarSala({ pacote: m.tipo === "letra" ? "TODOS" : m.pacote, disputa: m.disputa, clube: m.tipo === "clube", nome: conta.atual().nome, comp: true });
      },
      entrarSala: (sala) => vivo.entrarSala(sala, conta.atual().nome),
      temRival: async (sala) => { const v = await vivo.lerVivo(sala); return Boolean(v.ok && v.valor && v.valor.jogadores && v.valor.jogadores.b); },
    };

    // ---------- Criar sala ----------
    function telaCriar(inicial) {
      limparEndereco();
      const pref = { pacote: "BR", disputa: "forca", tipo: "epoca", ...ler("pref", {}), ...(inicial || {}) };
      if (!TIPOS[pref.tipo]) pref.tipo = "epoca";
      if (!PACOTES[pref.pacote]) pref.pacote = "BR";
      pref.disputa = R.disputaDe(pref.disputa);
      pref.fama = raiz.Maletas.famaDe(pref.fama);
      if (semVelho(pref.tipo) && pref.disputa === "velho") pref.disputa = "forca";

      if (!conta.atual()) {
        const retorno = h("p", { role: "status" });
        mostrar(tela(...entrada({ placa: "Ao vivo", titulo: "Jogar ao vivo", lados: ["Você", null], voltar: telaInicio, rotulo: "Início" },
          [h("p", null, pref.tipo === "maletas" ? "Cada um abre uma maleta por posição e fica com quem estiver dentro. Entre com o Google para criar uma sala."
            : "Os dois veem o mesmo sorteio ao mesmo tempo, disputam os nomes e têm 20 segundos por rodada. Entre com o Google para criar uma sala."),
            conta.ligada ? null : h("p", null, "Abra o jogo pelo site para jogar ao vivo."), retorno],
          conta.ligada ? [botaoEntrar("acao grande", "Entrar com o Google", retorno)] : [])));
        aoTrocarConta((eu) => { if (eu) telaCriar(pref); });
        return;
      }

      const retorno = h("p", { role: "status" });
      const disputas = h("div"), sorteiosDe = h("div"), comoE = h("p"), mala = maletas().formulario(pref);
      const pintarDisputas = () => {
        const { velho, ...semIdade } = DISPUTAS;
        if (semVelho(pref.tipo) && pref.disputa === "velho") pref.disputa = "forca";
        // A letra inicial usa a base inteira: não há pacote para escolher. As maletas têm tema e nível.
        const deMaletas = pref.tipo === "maletas";
        sorteiosDe.hidden = pref.tipo === "letra" || deMaletas;
        mala.no.hidden = !deMaletas;
        if (deMaletas) mala.mostrar();
        comoE.textContent = deMaletas ? "Cinco rodadas, uma posição por vez. Cada um abre uma maleta e fica com quem estiver dentro." : "Cinco rodadas simultâneas de 20 segundos. Quem confirma um jogador primeiro fica com ele.";
        disputas.replaceChildren(escolha("Vence o time mais", "vivo-disputa", semVelho(pref.tipo) ? semIdade : { ...semIdade, velho }, pref.disputa, (v) => { pref.disputa = v; }, ICONES_DE.disputa));
      };
      sorteiosDe.append(escolha("Sorteios", "vivo-pacote", PACOTES, pref.pacote, (v) => { pref.pacote = v; }));
      pintarDisputas();

      // Os grupos chegam depois da tela: até lá, e se a internet falhar, a sala é um amistoso.
      const vale = h("div", { class: "pilha" }), desejado = pref.grupo || null;
      let aberta = true;
      pref.grupo = null;
      const pintarVale = (lista) => {
        if (!lista.length) return vale.replaceChildren(h("p", { class: "nota-local" }, "Quer valer troféus? Crie um grupo com seus amigos em Grupos e rankings."));
        let gid = (lista.find((g) => g.gid === desejado) || lista[0]).gid;
        const qual = lista.length === 1 ? h("p", null, `No grupo ${lista[0].nome}.`)
          : h("label", { class: "rotulo" }, "Em qual grupo", h("select", { class: "campo-nome", onchange: (e) => { pref.grupo = gid = e.target.value; } }, lista.map((g) => h("option", { value: g.gid }, g.nome))));
        if (lista.length > 1) qual.querySelector("select").value = gid;
        const quem = h("div", { class: "pilha" }, escolha("Quem pode aceitar", "vivo-quem", { grupo: "Qualquer um do grupo", link: "Só com o link" }, aberta ? "grupo" : "link", (v) => { aberta = v === "grupo"; }, { grupo: "grupo", link: "link" }));
        const mudar = (v) => { pref.grupo = v === "sim" ? gid : null; qual.hidden = quem.hidden = v !== "sim"; };
        vale.replaceChildren(escolha("Esta partida", "vivo-vale", { nao: "Amistoso", sim: "Vale troféus" }, desejado ? "sim" : "nao", mudar, { nao: "bola", sim: "trofeu" }), qual, quem);
        mudar(desejado ? "sim" : "nao");
      };

      const criarBtn = btn("acao grande", "Criar sala", async () => {
        criarBtn.disabled = true;
        retorno.textContent = "Preparando a sala...";
        if (!(await garantirTermos())) {
          criarBtn.disabled = false;
          retorno.textContent = "Para jogar ao vivo é preciso aceitar os termos atuais.";
          return;
        }
        const deMaletas = pref.tipo === "maletas", grupo = pref.grupo;
        const r = deMaletas ? await mala.criar(grupo) : await vivo.criarSala({ pacote: pref.tipo === "letra" ? "TODOS" : pref.pacote, disputa: pref.disputa, clube: pref.tipo === "clube", nome: conta.atual().nome, grupo });
        if (!r.ok) {
          criarBtn.disabled = false;
          retorno.textContent = r.motivo === "rede" ? "Sem conexão agora. Confira a internet e tente de novo." : "Não deu para criar a sala agora. Tente de novo.";
          return;
        }
        guardar("vivoAberta", grupo && aberta ? r.sala : null);
        if (deMaletas) return maletas().irParaSala(r.sala, "a");
        irParaSala(r.sala, "a");
      });

      const folha = pagina(cabeca("Jogar ao vivo", telaInicio),
        comoE,
        escolha("Cada sorteio traz", "vivo-tipo", TIPOS, pref.tipo, (v) => { pref.tipo = v; pintarDisputas(); }, ICONES_DE.tipo),
        disputas,
        sorteiosDe,
        mala.no,
        vale);
      folha.append(h("div", { class: "pe preso" }, retorno, criarBtn));
      mostrar(folha);
      meusGrupos().then((m) => pintarVale(m.grupos), () => {});
      aoTrocarConta((eu) => { if (!eu) telaCriar(pref); });
    }

    // ---------- Abrir sala por link (#v=<sala>) ----------
    async function abrirSala(salaId) {
      if (!R.ID.test(salaId)) return telaErro("Este link veio incompleto", "Esta sala não existe ou o link veio incompleto.");
      mostrar(tela(...entrada({ placa: "Ao vivo", titulo: "Abrindo a sala", voltar: irParaInicio, rotulo: "Início" }, [h("p", { role: "status" }, "Carregando a sala...")])));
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
        if (await abrirMaletas(salaId) || !aqui) return;
        if ((ler("vivoSala", null) || {}).sala === salaId) guardar("vivoSala", null);
        return telaErro("Sala não encontrada", "Esta sala não existe ou o link veio incompleto.");
      }

      const eu = conta.atual();
      const donoNome = dados.jogadores.a.nome;
      const temB = Boolean(dados.jogadores.b);

      // Sala do competitivo: só os dois que a busca juntou.
      const soDosDois = () => telaErro("Partida do competitivo", "Só os dois jogadores entram nesta sala.");
      if (dados.comp && !eu) return soDosDois();

      // Antes do login: mostra quem convidou e o modo, e volta para a mesma sala após entrar.
      if (!eu) {
        const retorno = h("p", { role: "status" });
        mostrar(tela(...entrada({ placa: "Ao vivo", titulo: temB ? `${donoNome} x ${dados.jogadores.b.nome}` : `${donoNome} chamou você ao vivo`, lados: [donoNome, temB ? dados.jogadores.b.nome : "Você"], voltar: irParaInicio }, [
          quadroModo(dados.disputa),
          h("p", { class: "sub" }, `${TRAZ[V.tipoDaSala(dados)]}. ${deQuem(dados)}. 20 segundos por sorteio.`),
          h("p", null, temB ? "Esta sala já tem dois jogadores. Se um deles for você, entre com o Google para voltar à partida." : "Os dois jogam juntos ao mesmo tempo. Entre com o Google para entrar na sala."),
          conta.ligada ? null : h("p", null, "Abra o jogo pelo site para jogar ao vivo."), retorno],
          conta.ligada ? [botaoEntrar("acao grande", "Entrar com o Google", retorno)] : [])));
        aoTrocarConta((agora) => { if (agora) abrirSala(salaId); });
        return;
      }

      const idRes = await vivo.identificarLado(salaId);
      if (!aqui) return;
      if (!idRes.ok) return telaErro("Sem conexão", "Sem conexão agora. Confira a internet e tente de novo.", () => abrirSala(salaId));
      if (idRes.lado) return entrarNaSala(salaId, idRes.lado, dados);
      if (dados.comp) return soDosDois();

      // Usuário logado, mas não é jogador da sala.
      if (temB || dados.estado !== "esperando") {
        return telaErro(dados.estado === "fim" ? "Esta partida já terminou" : "Sala cheia",
          dados.estado === "fim" ? `A partida entre ${donoNome} e ${dados.jogadores.b ? dados.jogadores.b.nome : "seu adversário"} já acabou.` : "Esta sala já está cheia. Só cabem dois jogadores por enquanto.");
      }

      if (dados.grupo) {
        const g = await banco.ler(`grupos/${dados.grupo}/nome`);
        if (!aqui) return;
        if (!g.ok && g.tentarDepois) return telaErro("Sem conexão", "Sem conexão agora. Confira a internet e tente de novo.", () => abrirSala(salaId));
        if (!g.ok) return telaErro("Esta sala vale troféus de um grupo", `Só quem é do grupo pode entrar. Peça o convite do grupo a ${donoNome} e depois abra este link de novo.`);
      }

      // Convite pronto para o jogador B entrar.
      const retorno = h("p", { role: "status" });
      let aquiConvite = true;
      const entrarBtn = btn("acao grande", "Entrar na sala", async () => {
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

      mostrar(tela(...entrada({ placa: "Ao vivo", titulo: `${donoNome} chamou você ao vivo`, lados: [donoNome, "Você"], voltar: irParaInicio },
        [quadroModo(dados.disputa), detalhes(dados)], [retorno, entrarBtn])));
      quandoSair(() => { aquiConvite = false; });
      entrarBtn.focus({ preventScroll: true });
      aoTrocarConta((agora) => { if (!agora) abrirSala(salaId); });
    }

    // ---------- Sessão ativa da sala (espera -> modo -> rodadas -> resultado) ----------
    // `revancheDe`: nome de quem foi chamado para a revanche, se esta sala nasceu de um pedido.
    function entrarNaSala(salaId, lado, inicial = null, revancheDe = null) {
      const rival = V.outroLado(lado);
      let estado = inicial;
      const segredos = {}, sorteios = [], lances = {}, travas = {}, meuExtra = {}, meuLance = {}, contestados = [];
      let telaAtual = "", rodadaEmTela = -1, faseEmTela = "", naSala = true, desconectado = false;
      const conduzir = vivo.conduzir(salaId, lado);
      const apitou = new Set(), buscouSeg = new Set(), buscouRev = new Set(), buscouMeu = new Set();

      // Rever uma partida antiga não pode tomar o lugar da sala em andamento.
      const acabou = Boolean(inicial && inicial.estado === "fim"), revendo = acabou && ler("historico", []).some((e) => e.duelo === salaId);
      if (!acabou) guardar("vivoSala", { sala: salaId, uid: conta.atual().uid, em: Date.now() });

      const raizTela = h("div", { class: "tela sala" });
      // Cada fase da partida troca a tela inteira, sem fechar a conexão com a sala.
      const pintarTela = (classe, ...partes) => { raizTela.className = `tela ${classe}`; raizTela.replaceChildren(...partes); plateia.colar(raizTela); };
      const bannerRede = h("p", { class: "vivo-rede", role: "alert" });
      mostrar(bannerRede, raizTela);

      const avisoRede = (txt) => { bannerRede.textContent = txt || ""; };
      // Sala do competitivo: a partida é gravada com os dois dentro (a derrota já descontada) e começa sozinha.
      // Quem criou dá o apito; o outro espera um pouco mais, e apita no lugar dele se precisar.
      let registro = "", comecarEm = 0;
      async function registrar() {
        if (!estado || !estado.comp || registro || estado.estado === "fim" || !(estado.jogadores || {}).b) return;
        registro = "indo";
        const r = await competitivo.registrarSala(salaId, lado);
        // Sem internet tenta de novo; recusado, desiste.
        registro = r.ok ? "feito" : r.motivo === "rede" || r.motivo === "pendente" ? "" : "nao";
      }

      const sairDaSala = () => {
        const valendo = Boolean(estado && estado.comp && estado.estado !== "fim" && estado.jogadores.b);
        if (valendo && !confirm("Sair da partida? O relógio continua correndo, e sem você ela conta como derrota (−25).")) return;
        if (!valendo && estado && estado.estado === "jogando" && !confirm("Sair da sala ao vivo? O relógio continua correndo. Dá para voltar pela tela inicial.")) return;
        sub.fechar();
        limparEndereco();
        telaInicio();
      };

      const sub = vivo.acompanhar(salaId, (novo) => {
        desconectado = false;
        avisoRede("");
        estado = novo;
        avisarGrupo();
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
      // Desafio aberto no grupo: renova o sinal só com esta tela à vista e a sala ainda vazia. `chamado` avisa a tela de espera.
      let aberta = lado === "a" && !acabou && ler("vivoAberta", null) === salaId, chamado = null;
      const chamarGrupo = async () => {
        if (!aberta || document.hidden || !estado || !estado.grupo || estado.estado !== "esperando" || estado.jogadores.b) return;
        const r = await chamadas.publicar(estado.grupo, salaId);
        if (naSala && aberta && chamado) chamado(r);
      };
      const pararDeChamar = () => {
        if (!aberta) return;
        aberta = false;
        if (estado && estado.grupo) chamadas.retirar(estado.grupo);
      };
      // Enquanto a partida corre com a tela à vista, os grupos de quem joga sabem que dá para assistir.
      const plateia = sinalDaPartida(salaId, lado), avisarGrupo = () => plateia.olhar(estado, !document.hidden);
      // A tela não pode apagar enquanto a pessoa espera ou joga. Nem todo navegador deixa.
      let acesa = null;
      const manterAcesa = async () => {
        if (acabou || document.hidden || !navigator.wakeLock) return;
        try {
          const trava = await navigator.wakeLock.request("screen");
          if (naSala) acesa = trava; else trava.release();
        } catch { /* pouca bateria ou navegador que recusa: segue sem */ }
      };

      const aoVoltar = () => {
        if (document.hidden || (estado && estado.estado === "fim")) return;
        manterAcesa();
        chamarGrupo();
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
        pararDeChamar();
        plateia.parar();
        if (acesa) acesa.release().catch(() => {});
        document.removeEventListener("visibilitychange", aoVoltar);
        removeEventListener("online", aoVoltar);
        removeEventListener("offline", aoFicarOffline);
        removeEventListener("pagehide", aoFecharPagina);
        removeEventListener("pageshow", aoReabrirPagina);
      });
      resincronizar();
      manterAcesa();
      if (aberta) aCada(Chamadas.SINAL, chamarGrupo);
      aCada(1000, avisarGrupo);
      aCada(1000, () => {
        registrar();
        if (comecarEm && estado && estado.estado === "esperando" && Date.now() >= comecarEm) {
          comecarEm = Date.now() + 2000;
          vivo.iniciarRodada(salaId, 0);
        }
      });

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
          // Inicia a próxima rodada após o intervalo de 4 s, ou encerra a partida.
          conduzir(estado, r, agora);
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
        if (estado.comp) {
          return pintarTela("sala", ...entrada({ placa: "Competir", titulo: "Esperando o adversário", lados: [estado.jogadores.a.nome, null], voltar: irParaCompetir, rotulo: "Sair" },
            [h("p", { role: "status" }, "Se ele não entrar, volte e procure outro. Você ainda não perdeu nada.")], [btn("acao grande", "Voltar", irParaCompetir)]));
        }
        const link = () => linkDe("v", salaId);
        const situacao = h("p", { class: "vivo-status", role: "status" }, aberta ? "Chamando o grupo..." : revancheDe ? `Esperando ${revancheDe} aceitar...` : "Esperando seu adversário entrar pelo link...");
        const outros = h("div"), direto = Boolean(revancheDe) || aberta;
        chamado = !aberta ? null : (r) => {
          const texto = r.ok ? "Esperando alguém do grupo aceitar..." : r.tentarDepois ? "Sem conexão agora. Tentando chamar o grupo de novo..." : "Não deu para chamar o grupo. Mande o convite pelo link.";
          if (situacao.textContent !== texto) situacao.textContent = texto;
        };
        pintarTela("sala esperando", ...entrada({ placa: vence(estado.disputa), titulo: revancheDe ? "Revanche pedida" : aberta ? "Desafio aberto no grupo" : "Sala criada", lados: [estado.jogadores.a.nome, null], voltar: sairDaSala, rotulo: "Sair" }, [
          situacao, outros,
          aberta ? h("p", null, "Quem é do grupo vê seu desafio ao abrir o jogo, e o primeiro que aceitar joga. Deixe esta tela aberta: se você sair, o desafio some.") : null,
          revancheDe ? h("p", null, `O pedido já aparece para ${revancheDe} no jogo. Não precisa mandar link.`) : null,
          detalhes(estado)],
          compartilhar(direto ? "Avisar com o link" : "Mandar o convite", textoConvite(estado), link, direto ? "acao escura" : "acao grande")));
        // Se outra pessoa do grupo chamou antes, um dos dois precisa aceitar: só quem chamou depois vê o outro desafio.
        if (aberta) { avisarDesafios(outros, { grupos: [{ gid: estado.grupo, nome: "" }], antesDe: estado.criada, titulo: "Também esperando no grupo", ms: 5000 }); chamarGrupo(); }
        avisar(aberta ? "Desafio aberto no grupo. Esperando alguém aceitar." : revancheDe ? `Revanche pedida. Esperando ${revancheDe} aceitar.` : "Sala criada. Mande o convite para seu adversário entrar.");
      }

      function pintarModoAntes() {
        onTick = null;
        chamado = null;
        if (aberta && navigator.vibrate) navigator.vibrate(200);
        pararDeChamar();
        const d = R.disputaDe(estado.disputa);
        const retorno = h("p", { role: "status" });
        // Só quem criou a sala começa: ele pode estar fora da tela, mandando o convite.
        const dono = lado === "a", nomeA = estado.jogadores.a.nome, nomeB = estado.jogadores.b.nome;
        if (estado.comp) {
          comecarEm = Date.now() + (dono ? 3000 : 6000);
          registrar();
          pintarTela("sala", ...entrada({ placa: "Competir", titulo: vence(d), lados: [nomeA, nomeB], voltar: sairDaSala, rotulo: "Sair" },
            [h("p", { class: "so-leitor" }, `${nomeA} x ${nomeB}`), h("p", null, EXPLICACAO[d]), detalhes(estado), h("p", { class: "comp-regra" }, "Vale troféus: +30 se vencer, −25 se perder.")],
            [h("p", { class: "vivo-status", role: "status" }, "Começa em instantes.")]));
          return avisar(`${vence(d)}. ${EXPLICACAO[d]} ${nomeA} contra ${nomeB}. Começa em instantes.`);
        }
        const comecar = btn("acao grande", "Começar", async () => {
          som.apito();
          comecar.disabled = true;
          retorno.textContent = "Começando...";
          const res = await vivo.iniciarRodada(salaId, 0);
          if (!res.ok) {
            comecar.disabled = false;
            retorno.textContent = res.motivo === "rede" ? "Sem conexão agora. Tente de novo." : "Aguardando os dois ficarem prontos...";
          }
        });
        pintarTela("sala", ...entrada({ placa: "Ao vivo", titulo: vence(d), lados: [nomeA, nomeB], voltar: sairDaSala, rotulo: "Sair" },
          [h("p", { class: "so-leitor" }, `${nomeA} x ${nomeB}`), h("p", null, EXPLICACAO[d]), detalhes(estado)],
          [h("p", { class: "vivo-status", role: "status" }, dono ? `${nomeB} entrou na sala.` : `Esperando ${nomeA} começar...`), retorno, dono ? comecar : null]));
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
        const faltam = h("p", { class: "faltam so-leitor" }, `${livres.length > 1 ? "Faltam" : "Falta"} ${falta.length > 1 ? `${falta.slice(0, -1).join(", ")} e ${falta.at(-1)}` : falta[0]}`);
        const campo = h("input", { class: "campo-nome", type: "text", placeholder: s && s.letra ? `Qual ${VAGA[s.vaga].toLowerCase()} com ${s.letra}?` : "Quem jogou lá?", "aria-label": "Nome do jogador", role: "combobox", "aria-autocomplete": "list", "aria-expanded": "false", "aria-controls": "sugestoes", autocomplete: "off", autocorrect: "off", autocapitalize: "words", spellcheck: "false", enterkeyhint: "done", maxlength: 40 });
        const lista = h("div");
        const recado = h("div", { role: "alert" });

        const resetarPassar = () => {
          if (!passando) return;
          passando = false;
          textoPassar.textContent = "Não sei, passar";
          passarBtn.classList.remove("confirma");
        };
        const textoPassar = h("span", null, "Não sei, passar");
        const passarBtn = btn("poder", [icone("passar"), textoPassar], async () => {
          if (enviando || jaRespondi()) return;
          if (!passando) {
            passando = true;
            textoPassar.textContent = "Passar mesmo? A vaga fica vazia";
            passarBtn.classList.add("confirma");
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
        const camisa = s ? vestir(s, { girar: emGiro, emPe: true }) : { caixa: camisaDaCasa("Sorteando...", "Ao vivo", "?"), trocar() {} };
        const maquina = h("div", { class: "maquina" }, camisa.caixa, relogio);
        const areaInteracao = h("div");
        const areaEspera = h("div", { class: "vivo-aguarde" });
        const abandono = caixaAbandono();

        let aguardeTexto = "";
        const pintarAguarde = () => {
          const ml = meuLance[r];
          const meu = ml && ml.n && sId ? (R.avaliar([], sId, ml.n).jogador || {}).nome || ml.n : null;
          const txt = ml && ml.n ? `Você escolheu ${meu || ml.n}.` : ml && ml.passou ? "Você passou esta rodada." : ml && ml.tempo ? "Seu tempo acabou." : "Resposta enviada.";
          areaInteracao.hidden = true;
          areaEspera.hidden = false;
          if (txt !== aguardeTexto) {
            aguardeTexto = txt;
            areaEspera.replaceChildren(botao(ml && ml.n ? Math.max(0, R.FORMACAO.indexOf(ml.v)) : 0, meu ? veste({ s: sId, n: meu }) : null), h("p", { class: "vivo-confirmado" }, txt), h("p", null, `Esperando ${estado.jogadores[rival].nome}...`));
          }
        };

        areaInteracao.append(faltam, campo, lista, recado, h("div", { class: "poderes" }, passarBtn));
        painel.append(maquina, statusRival, areaInteracao, areaEspera, abandono.caixa);
        if (jaRespondi()) pintarAguarde();
        else areaEspera.hidden = true;

        const escalacao = h("ol", { class: "escalacao" }, vagasDe(timeAtual).map(({ i, v, j }) =>
          h("li", { class: j ? null : "vaga" }, h("span", { class: "assento" }, botao(i, veste(j))), h("span", null, j ? j.n : VAGA[v]))));

        pintarTela("jogada", Cena.ginasio(),
          cabeca(`Rodada ${r + 1} de ${V.RODADAS}: ${mais(estado.disputa)}`, sairDaSala, "Sair"),
          escalacao,
          painel);
        if (!jaRespondi()) campo.focus({ preventScroll: true });
        if (s) avisar(`Rodada ${r + 1}. ${rotuloDe(s)}.`);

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
          opcoesBusca = R.buscar(texto, 5, V.tipoDaSala(estado));
          pintarLista();
          const escritas = (texto.match(/\p{L}/gu) || []).length, curto = s && s.letra ? 4 : 3;
          if (curto === 4 && !opcoesBusca.length && escritas >= 2 && escritas < 4) lista.replaceChildren(h("p", { class: "recado" }, "Continue: os nomes aparecem com 4 letras."));
          if (!opcoesBusca.length && escritas >= curto) {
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
        const tremer = () => { if (!calmo.matches) maquina.animate([0, -7, 6, -4, 2, 0].map((x) => ({ transform: `translateX(${x}px)` })), 320); };
        const erro = (texto, extra) => { som.erro(); tremer(); limpar(); recado.replaceChildren(h("div", { class: "recado erro" }, texto, extra)); };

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
            som.acerto();
            pintarAguarde();
            avisar(`${nome} confirmado. Esperando ${estado.jogadores[rival].nome}.`);
            return;
          }
          passarBtn.disabled = false;
          if (res.motivo === "pegado") {
            som.perdeu();
            tremer();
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
            if (s.letra && R.normalizar(nome)[0].toUpperCase() !== s.letra) return erro(`${nome} não começa com ${s.letra}. Menos 5 segundos.`);
            const certo = btn("leve", s.letra ? "Ele joga, sim" : "Ele jogou lá, sim", () => {
              anotarContestado(nome);
              certo.replaceWith(h("span", { class: "leve" }, "Anotado para conferir no fim. Os 5 segundos não voltam."));
              campo.focus({ preventScroll: true });
            });
            erro(s.letra ? `Na nossa lista, ${nome} não joga de ${VAGA[s.vaga].toLowerCase()}. Menos 5 segundos.` : `${nome} não está na nossa lista desse sorteio. Menos 5 segundos.`, certo);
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
            // Nas letras a camisa mostra a letra: a contagem vai para a barra do relógio.
            relogio.dataset.unidade = `${s && s.letra ? `${seg} ` : ""}${seg === 1 ? "segundo" : "segundos"}`;
            if (!jaRespondi() && (seg === 10 || seg === 5)) avisar(`${seg} segundos.`);
            if (!jaRespondi() && seg > 0 && seg <= 5) som.relogio();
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
          corpo = h("p", { class: "vivo-status", role: "status" }, "Revelando as respostas...");
        } else {
          const antes = { a: V.montarTimes(estado, sorteios.slice(0, r), lances, travas).a.time, b: V.montarTimes(estado, sorteios.slice(0, r), lances, travas).b.time };
          const conf = V.conferirRodada(sId, rev, travas[r] || {}, antes);
          const d = R.disputaDe(estado.disputa);
          const cartao = (quem, res, canto) => {
            const ficha = res.item ? R.ficha(res.item, d) : null;
            const nomeJog = res.item ? res.item.n : res.motivo === "passou" ? "Passou" : res.motivo === "invalido" ? "Vaga vazia" : "Tempo esgotado";
            return h("li", { class: `canto aberto ${canto}` }, botao(ficha ? R.FORMACAO.indexOf(res.item.v) : 0, veste(res.item)), h("div", { class: "dados" },
              h("span", { class: "dono" }, quem === lado ? "Você" : estado.jogadores[quem].nome),
              h("strong", null, nomeJog),
              h("span", { class: "origem" }, !ficha ? "Vaga vazia" : s.letra ? deOnde(res.item) : VAGA[res.item.v]),
              ficha ? h("b", { class: "nota" }, ficha.texto) : null, ficha && ficha.extra ? h("span", { class: "extra" }, ficha.extra) : null));
          };
          corpo = h("ul", { class: "vivo-revelacao" }, cartao(lado, conf[lado], "a"), cartao(rival, conf[rival], "b"));
          if (!apitou.has(r)) { apitou.add(r); som.apito(); }
          const euTxt = conf[lado].item ? conf[lado].item.n : "vaga vazia";
          const eleTxt = conf[rival].item ? conf[rival].item.n : "vaga vazia";
          avisar(`Fim da rodada ${r + 1}. Você: ${euTxt}. ${estado.jogadores[rival].nome}: ${eleTxt}.`);
          plateia.fimDaRodada();
        }

        pintarTela("duelando revelando",
          cabeca(`Rodada ${r + 1} de ${V.RODADAS}: ${mais(estado.disputa)}`, sairDaSala, "Sair"),
          h("div", { class: "arena" }, corpo, s ? h("p", { class: "vaga-do-duelo" }, rotuloDe(s)) : null),
          h("div", { class: "pe" }, contagem, abandono.caixa));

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
        const casca = (titulo, corpo, pe) => pintarTela("sala", ...entrada({ placa: vence(estado.disputa), titulo, lados: [estado.jogadores.a.nome, estado.jogadores.b.nome], voltar: irParaInicio, rotulo: "Início" }, corpo, pe));
        casca("Fim de jogo", [h("p", { role: "status" }, "Montando o resultado...")]);
        const [res, par] = await Promise.all([vivo.lerResultado(salaId), vivo.lerPar(salaId)]);
        if (!naSala) return;
        // Sem o código do rival a partida não entraria no retrospecto: por isso ele também é esperado.
        if (!res.ok || (!par.ok && par.tentarDepois)) {
          const repetir = btn("acao grande", "Tentar de novo", mostrarResultadoFinal);
          casca("Não deu para montar o resultado", [h("p", { role: "alert" }, "A partida está salva. Confira a internet e tente de novo.")], [repetir]);
          repetir.focus({ preventScroll: true });
          return;
        }
        const { times, abandono } = res, eu = times[lado], ele = { ...times[rival], id: (par.ids || {})[rival] };
        const opcoes = { pacote: res.vivo.pacote, disputa: res.vivo.disputa, clube: Boolean(res.vivo.clube), grupo: res.vivo.grupo || null };
        const venceuSumico = abandono ? (abandono === lado ? "a" : "b") : null;
        guardarPena(salaId, -1, 0);
        if ((ler("vivoSala", null) || {}).sala === salaId) guardar("vivoSala", null);
        // Sala competitiva: o resultado vai para os troféus de arena, e não há revanche.
        const comp = Boolean(res.vivo.comp);
        const envio = comp ? compTela().enviarSala(salaId, res.vencedor === lado ? "v" : res.vencedor ? "d" : "e").then((x) => (x === "fora" && !revendo ? "naovale" : x)) : null;
        if (!revendo && !comp) {
          guardar("vivoFim", { sala: salaId, uid: conta.atual().uid, em: Date.now(), lado, nome: ele.nome });
        }
        anotar({ duelo: salaId, resposta: salaId, papel: lado, eu, rival: ele, disputa: opcoes.disputa, vencedor: venceuSumico });
        // Começa já: quem fechar a tela no meio da animação não perde os troféus.
        const contagem = opcoes.grupo && res.ids.length ? contarTrofeus(opcoes.grupo, salaId, lado, res.vivo.rodadas[0].inicio) : null;
        limparEndereco();
        if (!revendo) visitas.terminou(comp ? "pessoa" : "vivo");
        telaDuelos({
          modo: "vivo",
          eu,
          rival: ele,
          ...opcoes,
          ids: res.ids,
          contestados,
          abandono: venceuSumico,
          // Montadas só quando o placar aparece, para não estragar a surpresa.
          acoes: () => (comp ? compTela().acoesDaSala(envio) : [contagem && caixaTrofeus(opcoes.grupo, contagem), areaRevanche(salaId, lado, ele.nome, opcoes)]),
        }, !revendo);
      }

      function atualizar() {
        if (!estado) return;
        registrar();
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
          if (fase === "jogada") { visitas.comecou(); pintarJogada(r); }
          else pintarRevelacao(r);
        }
      }

      if (estado) atualizar();
    }

    // ---------- Revanche ----------
    function vigiarRevanche(sala, ms, aoMudar) {
      let aqui = true, ocupado = false;
      const olhar = async () => {
        if (!aqui || ocupado || document.hidden) return;
        ocupado = true;
        const r = await vivo.revancheAberta(sala);
        ocupado = false;
        if (aqui) aoMudar(r);
      };
      quandoSair(() => { aqui = false; });
      aCada(ms, olhar);
      olhar();
    }
    // Um botão só: pede a revanche, ou aceita a que o rival já pediu.
    function areaRevanche(sala, lado, nome, opcoes) {
      const retorno = h("p", { role: "status" }), nota = h("p", null, `Mesmas regras, sorteios novos. O pedido aparece para ${nome} no jogo, sem mandar link.`);
      let aqui = true;
      quandoSair(() => { aqui = false; });
      const outra = () => telaCriar({ ...opcoes, tipo: V.tipoDaSala(opcoes) });
      const pedir = btn("acao", "Pedir revanche", async () => {
        pedir.disabled = true;
        retorno.textContent = "Só um instante...";
        const r = (await garantirTermos()) ? await vivo.pedirRevanche(sala, lado, { ...opcoes, nome: conta.atual().nome }) : { ok: false, motivo: "termos" };
        if (!aqui) return;
        if (r.ok) { guardar("vivoFim", null); return irParaSala(r.sala, r.lado, null, nome); }
        // Já houve uma revanche desta partida, e ela terminou.
        if (r.motivo === "usada") return outra();
        pedir.disabled = false;
        retorno.textContent = r.motivo === "termos" ? "Para jogar ao vivo é preciso aceitar os termos atuais." : r.motivo === "rede" ? "Sem conexão agora. Tente de novo." : "Não deu para abrir a revanche. Crie outra sala.";
      });
      let quem = null;
      vigiarRevanche(sala, 3000, (r) => {
        const por = r ? r.por : null;
        if (por === quem) return;
        quem = por;
        pedir.textContent = !por ? "Pedir revanche" : por === lado ? "Voltar para a revanche" : `${nome} quer revanche. Jogar agora`;
        nota.hidden = Boolean(por);
        if (por && por !== lado) avisar(`${nome} quer revanche.`);
      });
      return h("div", { class: "pilha" }, pedir, nota, retorno, btn("acao segunda", "Criar outra sala", outra));
    }
    // Na tela inicial: o rival da última partida pode ter pedido revanche depois que a pessoa saiu do resultado.
    function avisarRevanche(caixa) {
      const g = ler("vivoFim", null), eu = conta.atual(), sala = V.salaLembrada(g, eu && eu.uid, Date.now());
      if (!sala) return;
      vigiarRevanche(sala, 10000, (r) => {
        const pediu = r && r.por !== g.lado;
        if (pediu === Boolean(caixa.firstChild)) return;
        if (pediu) avisar(`${g.nome} quer revanche.`);
        caixa.replaceChildren(...(pediu ? [btn("acao", `${g.nome} quer revanche. Jogar agora`, () => { guardar("vivoFim", null); history.replaceState(null, "", linkDe("v", r.sala)); abrirSala(r.sala); })] : []));
      });
    }

    // ---------- Desafios abertos nos grupos ----------
    // Mostra em `caixa` os desafios que dá para aceitar agora, e some quando não há nenhum. Chamar depois de mostrar a tela.
    function avisarDesafios(caixa, { grupos = null, antesDe, titulo = "Desafios valendo troféus", ms = 15000 } = {}) {
      if (!conta.atual()) return;
      let aqui = true, ocupado = false, entrando = false, ver = null, varios = false, pintado = "";
      const vivos = new Set();
      quandoSair(() => { aqui = false; });
      const olhar = async () => {
        // A caixa também pode sair sozinha, quando a sala muda de fase.
        if (!aqui || ocupado || entrando || document.hidden || !caixa.isConnected) return;
        ocupado = true;
        try {
          if (!ver) {
            const meus = grupos || (await meusGrupos()).grupos;
            varios = !grupos && meus.length > 1;
            ver = chamadas.leitor(meus, antesDe);
          }
          const lista = await ver();
          if (aqui && lista && !entrando) pintar(lista);
        } catch { /* sem internet: tenta de novo na próxima */ }
        ocupado = false;
      };
      function pintar(lista) {
        const chave = lista.map((d) => d.sala).join();
        if (chave === pintado) return;
        pintado = chave;
        for (const d of lista) if (!vivos.has(d.sala)) { vivos.add(d.sala); avisar(`${d.nome} está desafiando o grupo.`); }
        if (!lista.length) return caixa.replaceChildren();
        const retorno = h("p", { role: "alert" });
        caixa.replaceChildren(h("section", { class: "seus-duelos desafios" }, h("h2", null, titulo), h("ul", null, lista.map((d) => {
          const jogar = h("button", { type: "button", "aria-label": `Jogar contra ${d.nome}`, onclick: () => aceitar(d, retorno) }, "Jogar");
          const tema = d.maletas && raiz.Maletas.temas.get(d.tema);
          const deQue = d.maletas ? (tema ? `Maletas, ${tema.titulo}` : "Maletas") : { epoca: PACOTES[d.pacote], clube: `${PACOTES[d.pacote]}, só o clube`, letra: "Letra inicial" }[V.tipoDaSala(d)];
          return h("li", { class: "novo" }, h("span", null, d.nome, h("small", null, `${vence(d.disputa)}. ${deQue}.${varios ? ` Grupo ${d.grupo}.` : ""}`)), jogar);
        })), retorno));
      }
      async function aceitar(d, retorno) {
        entrando = true;
        const travar = (sim) => { for (const b of caixa.querySelectorAll("button")) b.disabled = sim; };
        travar(true);
        retorno.textContent = "Entrando na sala...";
        const r = !(await garantirTermos()) ? { ok: false, motivo: "termos" } : d.maletas ? await maletas().entrar(d.sala) : await vivo.entrarSala(d.sala, conta.atual().nome);
        if (r.ok) {
          // Trocou de tela enquanto entrava: a tela inicial oferece voltar para a sala.
          if (!aqui) return guardar(d.maletas ? "maletaSala" : "vivoSala", { sala: d.sala, uid: conta.atual().uid, em: Date.now() });
          return d.maletas ? maletas().irParaDesafio(d.sala) : irParaSala(d.sala, "b");
        }
        if (!aqui) return;
        travar(false);
        // Dá tempo de ler o recado antes de a lista mudar.
        depois(4000, () => { entrando = false; olhar(); });
        retorno.textContent = r.motivo === "termos" ? "Para jogar ao vivo é preciso aceitar os termos atuais." : r.motivo === "rede" ? "Sem conexão agora. Tente de novo." : r.motivo === "versao" ? "Os jogadores das maletas mudaram. Recarregue a página e tente de novo." : `Outra pessoa aceitou o desafio de ${d.nome} antes.`;
      }
      aCada(ms, olhar);
      olhar();
      // Quem volta para a aba não espera a próxima olhada.
      document.addEventListener("visibilitychange", olhar);
      quandoSair(() => document.removeEventListener("visibilitychange", olhar));
    }

    // ---------- Troféus ----------
    const semPendente = (sala) => guardar("trofeuPendente", (ler("trofeuPendente", null) || []).filter((p) => p.sala !== sala));
    async function registrarTrofeus(p) {
      try { await trofeus.registrar(p.gid, p.sala); } catch (e) { if (e.motivo !== "rede") semPendente(p.sala); throw e; }
      semPendente(p.sala);
    }
    // Registra a partida e devolve o que ela mudou para quem está neste aparelho.
    async function contarTrofeus(gid, sala, lado, em) {
      const { uid } = conta.atual(), p = { uid, gid, sala };
      semPendente(sala);
      guardar("trofeuPendente", [...ler("trofeuPendente", []), p].slice(-20));
      // Os dois registram a mesma partida: quem entrou depois dá tempo ao outro. Fechou a tela agora, fica pendente.
      if (lado === "b") await new Promise((pronto) => setTimeout(pronto, V.FOLGA));
      await registrarTrofeus(p);
      const { pessoas, mudou } = await trofeus.abrir(gid, T.temporada(em)), m = mudou.get(sala);
      return m && { vale: m.vale, mudou: m[lado], agora: m.vale ? m.depois[lado] : (pessoas.get(uid) || { trofeus: 0 }).trofeus };
    }
    // Barra até a próxima arena. Sai de onde a pessoa estava e enche (ou esvazia) até onde está.
    function barraDeTrofeus({ mudou, agora, arena }) {
      const i = T.ARENAS.findIndex((a) => a.nome === arena), prox = T.ARENAS[i + 1];
      if (!prox) return null;
      const parte = (n) => `scaleX(${Math.min(1, Math.max(0, (n - T.ARENAS[i].de) / (prox.de - T.ARENAS[i].de)))})`;
      const cheio = h("i");
      cheio.style.transform = parte(agora);
      if (!matchMedia("(prefers-reduced-motion: reduce)").matches) cheio.animate([{ transform: parte(agora - mudou) }, { transform: parte(agora) }], { duration: 900, delay: 300, fill: "backwards", easing: "cubic-bezier(.2,.7,.2,1)" });
      return h("div", { class: "barra-trofeus", "aria-hidden": "true" }, cheio);
    }
    function caixaTrofeus(gid, contagem) {
      const caixa = h("section", { class: "trofeus-fim", role: "status" }, h("p", null, "Contando os troféus..."));
      const ver = btn("leve", "Ver os troféus do grupo", () => telaTrofeus(gid));
      const total = (n) => `${n} ${n === 1 ? "troféu" : "troféus"}`;
      contagem.then((c) => {
        if (!c) return caixa.replaceChildren(h("p", null, "Esta partida não entrou na conta dos troféus."), ver);
        if (!c.vale) return caixa.replaceChildren(h("p", null, `Vocês já fizeram ${T.POR_DIA} partidas valendo hoje. Esta não contou. Você segue com ${total(c.agora)}.`), ver);
        caixa.replaceChildren(h("p", { class: "trofeus-mudou" }, `${c.mudou > 0 ? "+" : c.mudou < 0 ? "−" : ""}${total(Math.abs(c.mudou))}`),
          h("p", null, `Você tem ${total(c.agora)} no grupo.`), ver);
      }, (e) => caixa.replaceChildren(h("p", null, e.motivo === "fora" ? "Esta partida não entrou nos troféus, porque você não está mais no grupo." : "Sem conexão agora. Os troféus entram quando você abrir o jogo com internet.")));
      return caixa;
    }
    async function reenviar() {
      const eu = conta.atual();
      for (const p of ler("trofeuPendente", null) || []) if (eu && p.uid === eu.uid) await registrarTrofeus(p).catch(() => {});
    }

    // Atalho da tela inicial para a sala de onde a pessoa saiu antes de a partida acabar.
    function voltarParaSala() {
      const eu = conta.atual(), sala = V.salaLembrada(ler("vivoSala", null), eu && eu.uid, Date.now());
      return sala ? btn("acao", "Voltar para a sala ao vivo", () => { history.replaceState(null, "", linkDe("v", sala)); abrirSala(sala); }) : null;
    }

    return { busca, irParaSala, lerResultado: vivo.lerResultado, barraDeTrofeus, contarTrofeus, caixaTrofeus, telaCriar, abrirSala, voltarParaSala, avisarRevanche, avisarDesafios, reenviar };
  }

  raiz.VivoTela = { criar };
})(window);
