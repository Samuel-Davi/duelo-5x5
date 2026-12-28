// Modo competitivo: as regras, o robô e o sorteio da partida. Sem tela aqui: tudo pode ser testado com `node --test`.
// Tudo sai da semente da partida, e o robô usa só + − × ÷ e floor: assim outro aparelho refaz a mesma partida para conferir.
(function (raiz) {
  "use strict";
  const no = typeof require === "function";
  const R = raiz.Regras || (no ? require("./regras.js") : null);
  const Dia = raiz.Dia || (no ? require("./dia.js") : null);
  const V = raiz.Vivo || (no ? require("./vivo.js") : null);

  // Gravada em cada partida. Aumente ao mudar qualquer número daqui: partidas antigas deixam de ser conferidas.
  // Da 1 para a 2 só mudou o teto do robô, então as da 1 ainda são refeitas (`teto`).
  const VERSAO = 2;
  const VITORIA = 30, DERROTA = 25, PRAZO = 600000, NO_RANKING = 50;
  // A busca de adversário: quanto se espera, até quando uma entrada vale e quanto quem criou a sala aguarda o outro
  // entrar. As regras do banco fecham a sala aos 8 segundos.
  const ESPERA = 10000, FRESCO = 12000, ENTRAR = 10000;

  // Nomes inventados. Nenhum é de uma pessoa de verdade.
  const ROBOS = ["Zé Prancheta", "Dona Tática", "Pipoca", "Professor Retranca", "Tia do Apito", "Seu Escanteio", "Marreta", "Caneleira",
    "Bola Murcha", "Vovó Zagueira", "Chute Torto", "Mestre Gandula", "Trivela", "Catimba", "Chuteira Furada", "Prorrogação"];

  const sorte = (semente) => Dia.gerador(V.sementeDe(semente));
  const um = (lista, rng) => lista[Math.floor(rng() * lista.length)];

  const semente = (uid, n, em) => `${uid}:${n}:${em}`;
  const aplicar = (total, r) => (r === "v" ? total + VITORIA : r === "d" ? Math.max(0, total - DERROTA) : total);

  // ---------- Sorteio ----------
  // Acompanha as faixas das arenas: 80 na entrada da Lenda. As regras do banco repetem esta conta.
  const teto = (trofeus, versao = VERSAO) => Math.min(100, 10 + Math.floor(versao === 1 ? trofeus / 10 : (trofeus * 7) / 200));
  const nivelDaPartida = (rng, trofeus, versao) => teto(trofeus, versao) - 10 + Math.floor(rng() * 11);

  // O tipo de partida. Sem Maletas; idade só existe no sorteio de clube e época.
  function modoDe(s) {
    const rng = sorte(`${s}:modo`);
    const tipo = um(["epoca", "clube", "letra"], rng);
    const disputa = um(tipo === "epoca" ? ["forca", "alto", "baixo", "velho"] : ["forca", "alto", "baixo"], rng);
    return { tipo, disputa, ...(tipo === "letra" ? {} : { pacote: um(["BR", "EU"], rng) }) };
  }

  // ---------- Robô ----------
  // `nivel` de 0 a 100. Os números são os da tabela do plano.
  function robo(ids, nivel, rng, disputa) {
    const t = nivel / 100, d = R.DISPUTAS[R.disputaDe(disputa)];
    const branco = 0.5 * (1 - t) * (1 - t), conhece = 0.25 + 0.75 * t, foco = 0.04 + 0.56 * t * t, compara = 1 + Math.floor(5 * t + 0.5);
    const time = [];
    let tempo = 0;
    for (const id of ids) {
      const s = R.sorteioDe(id);
      const livres = R.vagasLivres(time).filter((v) => !s.vaga || v === s.vaga);
      if (rng() < branco || !livres.length) { tempo += R.TEMPO; continue; }
      // Dos famosos (bônus 0) para os raros.
      const fama = R.embaralhar([...s.jogadores.values()], rng).sort((a, b) => a.bonus - b.bonus);
      const podem = (lista, vaga) => lista.filter((j) => j.vagas.includes(vaga) && !time.some((x) => R.mesmaPessoa(x.n, x.s, j.nome, id)));
      let conhecidos = fama.slice(0, Math.max(6, Math.floor(conhece * fama.length)));
      // Se ninguém que ele conhece cabe no time, vale o mais famoso que cabe: o esquecimento é só o sorteado acima.
      if (!livres.some((v) => podem(conhecidos, v).length)) conhecidos = fama.filter((j) => livres.some((v) => podem([j], v).length)).slice(0, 1);
      const vagas = livres.filter((v) => podem(conhecidos, v).length);
      if (!vagas.length) { tempo += R.TEMPO; continue; }
      const valor = (vaga, j) => R.ficha({ v: vaga, s: id, n: j.nome }, disputa).valor * d.melhor;
      const teto = (vaga) => Math.max(...podem(conhecidos, vaga).map((j) => valor(vaga, j)));
      const vaga = rng() < t ? vagas.reduce((a, b) => (teto(b) > teto(a) ? b : a)) : um(vagas, rng);
      const opcoes = podem(conhecidos, vaga);
      let escolhido;
      if (d.campo) {
        escolhido = R.embaralhar(opcoes, rng).slice(0, compara).reduce((a, b) => (valor(vaga, b) > valor(vaga, a) ? b : a));
      } else {
        opcoes.sort((a, b) => b.forca - a.forca);
        let k = 0;
        while (k < opcoes.length - 1 && rng() > foco) k++;
        // Sem isto, a cauda acumularia sempre no pior jogador.
        escolhido = opcoes[k === opcoes.length - 1 ? Math.floor(rng() * opcoes.length) : k];
      }
      time.push({ v: vaga, s: id, n: escolhido.nome });
      tempo += Math.floor((12 - 8 * t + rng() * 7) * 1000);
    }
    return { time, tempo };
  }

  // Tudo o que a partida tem, a partir da semente e dos troféus de antes: jogar e conferir usam a mesma conta.
  function partidaDe(s, trofeus, versao = VERSAO) {
    const modo = modoDe(s), rng = sorte(`${s}:sorteio`);
    const { ids, reserva } = modo.tipo === "letra" ? R.sortearLetras(rng, []) : R.sortear(modo.pacote, rng, [], [], modo.tipo === "clube");
    const nivel = nivelDaPartida(sorte(`${s}:nivel`), trofeus, versao);
    const rival = { nome: um(ROBOS, sorte(`${s}:nome`)), ...robo(ids, nivel, sorte(`${s}:time`), modo.disputa) };
    return { ...modo, ids, reserva, nivel, rival, versao };
  }


  // ---------- A partida no banco ----------
  // O que a partida de um número tem: jogar e conferir refazem a mesma.
  const montar = (uid, n, em, antes, versao) => ({ ...partidaDe(semente(uid, n, em), antes, versao), uid, n, em, antes });

  // O resultado sai do código da partida, com a mesma conta da tela de duelos: "v", "d" ou "e".
  function julgarCodigo(c) {
    const d = R.decodificar(c);
    if (!d || !d.b) return null;
    const { vencedor } = R.comparar(d.a, d.b, d.disputa);
    return vencedor === "a" ? "v" : vencedor === "b" ? "d" : "e";
  }
  // `eu`: { nome, time, tempo } de quem jogou.
  function registroDe(partida, eu) {
    const c = R.codificar({ ids: partida.ids, reserva: partida.reserva, disputa: partida.disputa, a: { nome: eu.nome || "Jogador", time: eu.time, tempo: eu.tempo }, b: partida.rival });
    return { n: partida.n, r: julgarCodigo(c), nivel: partida.nivel, versao: partida.versao, c };
  }

  // ---------- Conferência e ranking ----------
  // Outro aparelho refaz a partida: "confere", "nao" (não confere), "sem" (a base ou as regras mudaram desde então)
  // ou "sala" (contra pessoa: falta ler a sala).
  function conferirRegistro(uid, p, marca) {
    if (!p) return "sem";
    // Ninguém ganha nada registrando a própria derrota.
    if (p.r === "d") return "confere";
    if (![1, VERSAO].includes(p.versao) || p.marca !== marca) return "sem";
    if (p.sala) return "sala";
    const d = R.decodificar(p.c);
    if (!d || !d.b) return "nao";
    const q = montar(uid, p.n, p.em, p.antes, p.versao);
    const igual = (a, b) => JSON.stringify(a) === JSON.stringify(b);
    const lado = (j) => [j.nome, Math.round(j.tempo), j.time.map((x) => [x.v, x.s, x.n, Boolean(x.x)])];
    // Os times só com quem está na base, e no máximo um jogador do sorteio de troca.
    const troca = d.a.time.filter((x) => !q.ids.includes(x.s)).length;
    const certo = igual([d.ids, d.reserva, R.disputaDe(d.disputa)], [q.ids, q.reserva, q.disputa]) && p.nivel === q.nivel &&
      igual(lado(d.b), lado(q.rival)) && troca <= 1 && !d.a.time.some((x) => x.x) && julgarCodigo(p.c) === p.r;
    return certo ? "confere" : "nao";
  }
  // Uma partida que não confere pesa mais que todas as outras.
  const resumirConferencia = (lista) => (lista.includes("nao") ? "nao" : lista.includes("sem") ? "sem" : "confere");

  // O que vem de compRanking: do maior para o menor, empate na mesma posição, nomes iguais numerados.
  function classificar(ranking, euUid) {
    const quem = Dia.nomes(ranking);
    const lista = [...quem].map(([uid, nome]) => ({ uid, nome, t: Number(ranking[uid].t) || 0, eu: uid === euUid }))
      .sort((a, b) => b.t - a.t || a.nome.localeCompare(b.nome, "pt-BR"));
    lista.forEach((x, i) => (x.posicao = i && lista[i - 1].t === x.t ? lista[i - 1].posicao : i + 1));
    return lista;
  }

  // Guardado no aparelho: "comp" é a partida em andamento; "compPendente", o fim que ainda não chegou ao banco;
  // "compRelogio", quanto o relógio daqui está atrás do relógio do banco.
  // `julgarSala(sala)`: o resultado de uma sala terminada, { ok, vencedor } — vivo.lerResultado.
  function criar({ banco, pessoa, ler, guardar, marca, agora = Date.now, julgarSala = async () => ({ ok: false }) }) {
    const servidor = () => agora() + (Number(ler("compRelogio", 0)) || 0);
    const falha = (r) => ({ ok: false, motivo: r.tentarDepois ? "rede" : "recusado" });
    // O último total visto: o início e as Arenas abrem com ele, sem esperar o banco.
    const lembrar = (uid, t) => guardar("compEu", { uid, t });

    async function estado() {
      const u = pessoa();
      if (!u) return { ok: false, motivo: "conta" };
      const lido = await Promise.all([`comp/${u.uid}/eu`, `comp/${u.uid}/jogo`, `compRanking/${u.uid}`].map((c) => banco.ler(c)));
      const ruim = lido.find((r) => !r.ok);
      if (ruim) return falha(ruim);
      const [eu, jogo, ranking] = lido.map((r) => r.valor || null);
      lembrar(u.uid, eu ? eu.t : 0);
      return { ok: true, uid: u.uid, eu, jogo, ranking, t: eu ? eu.t : 0, hoje: eu && eu.dia === Dia.numero(servidor()) ? eu.hoje : 0, aberta: Boolean(jogo && !jogo.r && servidor() < jogo.em + PRAZO) };
    }

    // Grava a partida e desconta a derrota antes de qualquer sorteio aparecer.
    // Contra uma pessoa: { adv: "pessoa", sala, lado }.
    async function comecar({ adv = "robo", sala, lado } = {}) {
      if (await pendente()) return { ok: false, motivo: "pendente" };
      const s = await estado();
      if (!s.ok) return s;
      const { uid, eu } = s, n = (eu ? eu.n : 0) + 1, hojeAqui = Dia.numero(servidor());
      const jogo = { n, antes: s.t, adv, ...(adv === "pessoa" ? { sala, lado } : {}) };
      const feito = (em) => {
        lembrar(uid, aplicar(s.t, "d"));
        // Contra pessoa não há rodada a guardar: fica a sala, para voltar a ela.
        if (adv === "pessoa") guardar("comp", { uid, n, fase: "comecando", sala, em });
        const partida = adv === "robo" ? montar(uid, n, em, s.t) : { uid, n, em, antes: s.t, sala, lado };
        return { ok: true, partida };
      };
      guardar("comp", { uid, n, fase: "comecando" });
      // O dia é o do servidor. Se o relógio daqui estiver errado, a gravação é recusada e tentamos o dia vizinho.
      for (const dia of [hojeAqui, hojeAqui - 1, hojeAqui + 1]) {
        const hoje = eu && eu.dia === dia ? eu.hoje + 1 : 1;
        const t0 = agora();
        const mapa = {
          [`comp/${uid}/eu`]: { t: aplicar(s.t, "d"), n, v: eu ? eu.v : 0, d: (eu ? eu.d : 0) + 1, e: eu ? eu.e : 0, dia, hoje },
          [`comp/${uid}/jogo`]: { ...jogo, em: { ".sv": "timestamp" } },
          ...(s.ranking ? { [`compRanking/${uid}/t`]: aplicar(s.t, "d") } : {}),
        };
        const r = await banco.gravarValor(mapa);
        if (r.ok) {
          // O banco devolve o que gravou, com os caminhos como foram pedidos ou aninhados.
          const gravado = r.valor[`comp/${uid}/jogo`] || r.valor.comp[uid].jogo, em = gravado.em;
          guardar("compRelogio", em - Math.round((t0 + agora()) / 2));
          return feito(em);
        }
        if (r.tentarDepois) {
          // A resposta pode ter se perdido depois de gravar: conferimos antes de desistir.
          const ja = await banco.ler(`comp/${uid}/jogo`), j = ja.ok && ja.valor;
          if (j && j.n === n && !j.r && j.adv === adv && j.antes === s.t) return feito(j.em);
          if (ja.ok) guardar("comp", null);
          return { ok: false, motivo: "rede" };
        }
      }
      guardar("comp", null);
      return { ok: false, motivo: "recusado" };
    }

    // `registro`: o que registroDe devolveu. Contra pessoa: { sala, r }.
    // Um envio de cada vez: quem chega depois espera o anterior e vê como as coisas ficaram.
    let fila = Promise.resolve();
    const emFila = (f) => (fila = fila.then(f, f));
    const reenviar = () => emFila(enviarPendente);
    // Guardado antes de tentar: fechar a página aqui não perde o resultado.
    const guardarFim = (uid, registro) => { guardar("compPendente", { uid, ...registro }); guardar("comp", null); };

    async function terminar(registro) {
      const u = pessoa();
      if (!u) return { ok: false, motivo: "conta" };
      guardarFim(u.uid, registro);
      return reenviar();
    }
    // O fim de uma partida contra pessoa. Se a partida do banco é de outra sala, não há o que mandar: "fora".
    const terminarSala = (sala, r) => emFila(async () => {
      const u = pessoa();
      if (!u) return { ok: false, motivo: "conta" };
      const s = await estado();
      if (s.ok && (!s.jogo || s.jogo.sala !== sala)) return "fora";
      guardarFim(u.uid, { sala, r });
      return enviarPendente();
    });
    // Começar outra partida por cima de um fim que não chegou faria ele se perder. Tenta mandar e diz se ainda sobrou.
    async function pendente() {
      await reenviar();
      const u = pessoa(), p = ler("compPendente", null);
      return Boolean(u && p && p.uid === u.uid);
    }

    async function enviarPendente() {
      const u = pessoa(), p = ler("compPendente", null);
      if (!u || !p || p.uid !== u.uid) return null;
      const fim = (resposta) => { guardar("compPendente", null); return resposta; };
      const s = await estado();
      if (!s.ok) return s;
      const { uid, eu, jogo } = s;
      if (!eu || !jogo || (p.sala ? jogo.sala !== p.sala : jogo.n !== p.n)) return fim({ ok: false, motivo: "outra" });
      const feito = (total, r = jogo.r) => { lembrar(uid, total); return fim({ ok: true, r, antes: jogo.antes, total }); };
      if (jogo.r) return feito(s.t);
      const r = p.r, total = r === "v" ? jogo.antes + VITORIA : r === "e" ? jogo.antes : eu.t;
      // Uma partida contra o robô começada antes da versão 2 não diz a versão.
      const registro = { n: jogo.n, em: jogo.em, antes: jogo.antes, r, versao: jogo.adv === "robo" ? p.versao || 1 : VERSAO, marca: marca(),
        ...(jogo.adv === "robo" ? { nivel: p.nivel, c: p.c } : { sala: jogo.sala, lado: jogo.lado }) };
      const gravado = await banco.gravar({
        [`comp/${uid}/eu`]: { ...eu, t: total, v: eu.v + (r === "v" ? 1 : 0), e: eu.e + (r === "e" ? 1 : 0), d: eu.d - (r === "d" ? 0 : 1) },
        [`comp/${uid}/jogo`]: { ...jogo, r },
        [`comp/${uid}/p/${jogo.n % 20}`]: registro,
        ...(s.ranking ? { [`compRanking/${uid}/t`]: total } : {}),
      });
      if (gravado.ok) return feito(total, r);
      if (gravado.tentarDepois) return { ok: false, motivo: "rede" };
      // Recusado: ou outro aparelho terminou antes, ou o prazo passou.
      const ja = await banco.ler(`comp/${uid}/jogo`);
      if (!ja.ok) return falha(ja);
      if (ja.valor && ja.valor.n === jogo.n && ja.valor.r) return feito(ja.valor.r === "v" ? jogo.antes + VITORIA : ja.valor.r === "e" ? jogo.antes : eu.t, ja.valor.r);
      return fim({ ok: false, motivo: "prazo" });
    }

    // Ao abrir o jogo. { tipo: "nada" }, { tipo: "perdida" } ou { tipo: "continuar", salvo, partida? }.
    async function retomar() {
      const u = pessoa(), salvo = ler("comp", null);
      if (!u || !salvo || salvo.uid !== u.uid) return { tipo: "nada" };
      const largar = (tipo) => { guardar("comp", null); return { tipo }; };
      const lido = await banco.ler(`comp/${u.uid}/jogo`);
      if (!lido.ok) return salvo.fase !== "comecando" && servidor() < salvo.em + PRAZO ? { tipo: "continuar", salvo } : { tipo: "nada" };
      const jogo = lido.valor;
      if (!jogo || jogo.n < salvo.n) return largar("nada");
      if (jogo.n > salvo.n) return largar("perdida");
      if (jogo.r) return largar("nada");
      if (servidor() >= jogo.em + PRAZO) return largar("perdida");
      // "comecando": a partida foi gravada, mas nenhum sorteio chegou a aparecer. Dá para montar de novo.
      if (salvo.fase !== "comecando") return { tipo: "continuar", salvo };
      return { tipo: "continuar", salvo, partida: jogo.adv === "robo" ? montar(u.uid, jogo.n, jogo.em, jogo.antes) : { uid: u.uid, n: jogo.n, em: jogo.em, antes: jogo.antes, sala: jogo.sala, lado: jogo.lado } };
    }

    async function entrarNoRanking() {
      const s = await estado();
      if (!s.ok) return s;
      if (!s.eu) return { ok: false, motivo: "semjogo" };
      const r = await banco.gravar({ [`compRanking/${s.uid}`]: { nome: pessoa().nome, t: s.t } });
      return r.ok ? { ok: true } : falha(r);
    }
    async function sairDoRanking() {
      const u = pessoa();
      if (!u) return { ok: false, motivo: "conta" };
      const r = await banco.gravar({ [`compRanking/${u.uid}`]: null });
      return r.ok ? { ok: true } : falha(r);
    }
    async function ranking() {
      const u = pessoa();
      if (!u) return { ok: false, motivo: "conta" };
      const r = await banco.ler("compRanking", { orderBy: "t", limitToLast: NO_RANKING });
      return r.ok ? { ok: true, lista: classificar(r.valor || {}, u.uid) } : falha(r);
    }

    // Confere as partidas guardadas de alguém. Fica no aparelho até a pessoa jogar de novo ou a base mudar.
    async function conferirPessoa(uid) {
      const lido = await banco.ler(`comp/${uid}/eu`);
      if (!lido.ok) return falha(lido);
      const eu = lido.valor;
      if (!eu) return { ok: true, status: "confere", partidas: [] };
      const chave = [eu.n, eu.v, eu.d, eu.e, VERSAO, marca()].join(":"), feitas = ler("compConf", {});
      if (feitas[uid] && feitas[uid].chave === chave) return { ok: true, ...feitas[uid] };
      const p = await banco.ler(`comp/${uid}/p`);
      if (!p.ok) return falha(p);
      // Vagas numeradas: o banco pode devolver uma lista com buracos.
      const partidas = [];
      for (const x of Object.values(p.valor || {}).filter(Boolean).sort((a, b) => b.n - a.n)) {
        let status = conferirRegistro(uid, x, marca());
        // Contra pessoa o resultado está na sala, e não no registro.
        if (x.sala && status === "sala") {
          const sala = await julgarSala(x.sala);
          if (!sala.ok && sala.motivo === "rede") return { ok: false, motivo: "rede" };
          status = !sala.ok ? "sem" : (sala.vencedor === x.lado ? "v" : sala.vencedor ? "d" : "e") === x.r ? "confere" : "nao";
        }
        partidas.push({ n: x.n, r: x.r, status });
      }
      const feito = { chave, status: resumirConferencia(partidas.map((x) => x.status)), partidas };
      // Cabem as pessoas de um ranking: quem não foi visto há mais tempo sai.
      guardar("compConf", Object.fromEntries([...Object.entries(ler("compConf", {})).filter(([k]) => k !== uid), [uid, feito]].slice(-NO_RANKING)));
      return { ok: true, ...feito };
    }

    // Para a tela "Minhas partidas". As que ficaram pela metade não têm registro.
    async function minhasPartidas() {
      const u = pessoa();
      if (!u) return { ok: false, motivo: "conta" };
      const lido = await banco.ler(`comp/${u.uid}/p`);
      if (!lido.ok) return falha(lido);
      const partidas = Object.values(lido.valor || {}).filter(Boolean).sort((a, b) => b.n - a.n).map((p) => {
        const d = p.c ? R.decodificar(p.c) : null;
        return { n: p.n, em: p.em, r: p.r, mudou: aplicar(p.antes, p.r) - p.antes, ...(d && d.b ? { nivel: p.nivel, rival: d.b.nome, ...(julgarCodigo(p.c) === p.r ? { placar: R.comparar(d.a, d.b, d.disputa).placar } : {}) } : {}) };
      });
      return { ok: true, partidas };
    }

    // ---------- Contra pessoa ----------
    // Procura alguém na fila. `criarSala` e `entrarSala` devolvem { ok, sala }; `temRival(sala)` diz se o outro entrou.
    // { tipo: "pessoa", sala, lado } | { tipo: "robo" } | { tipo: "cancelado" } | { tipo: "erro", motivo }
    // Cancelar não custa nada, nem no último instante: só vale seguir se já há uma pessoa na sala.
    async function procurar(opcoes) {
      const r = await buscar(opcoes);
      return r.tipo !== "pessoa" && opcoes.cancelado && opcoes.cancelado() ? { tipo: "cancelado" } : r;
    }
    async function buscar({ criarSala, entrarSala, temRival, cancelado = () => false, achou = () => {}, dormir = (ms) => new Promise((pronto) => setTimeout(pronto, ms)) }) {
      const s = await estado();
      if (!s.ok) return { tipo: "erro", motivo: s.motivo };
      const { uid } = s, minha = `fila/${uid}`;
      const sair = () => banco.gravar({ [minha]: null });
      const t0 = agora();
      const gravado = await banco.gravarValor({ [minha]: { em: { ".sv": "timestamp" }, t: s.t } });
      // Recusado (bloqueado, ou regras ainda sem a fila): joga contra o robô.
      if (!gravado.ok) return gravado.tentarDepois ? { tipo: "erro", motivo: "rede" } : { tipo: "robo" };
      const em = (gravado.valor[minha] || gravado.valor.fila[uid]).em;
      guardar("compRelogio", em - Math.round((t0 + agora()) / 2));

      const entrar = async (sala) => {
        achou();
        const e = await entrarSala(sala);
        await sair();
        return e.ok ? { tipo: "pessoa", sala, lado: "b" } : { tipo: "robo" };
      };
      const minhaSala = async () => { const r = await banco.ler(minha); return r.ok && r.valor ? r.valor.sala : null; };
      const tentados = new Set(), fim = agora() + ESPERA;
      while (agora() < fim) {
        if (cancelado()) { await sair(); return { tipo: "cancelado" }; }
        const sala = await minhaSala();
        // Quem cancelou enquanto era chamado não entra: a próxima volta, ou o fim do tempo, encerra a busca.
        if (sala) {
          if (cancelado()) continue;
          return entrar(sala);
        }
        const fila = await banco.ler("fila", { orderBy: "em", limitToLast: 20 });
        // Quem chegou depois é que cria a sala: assim os dois nunca criam uma para o outro.
        const outro = fila.ok && Object.entries(fila.valor || {})
          .filter(([k, x]) => k !== uid && x && !x.sala && !tentados.has(k) && servidor() - x.em < FRESCO && (x.em < em || (x.em === em && k < uid)))
          .sort(([a, x], [b, y]) => x.em - y.em || (a < b ? -1 : 1))[0];
        if (outro) {
          tentados.add(outro[0]);
          const nova = await criarSala();
          if (cancelado()) continue;
          if (nova.ok && (await banco.gravar({ [`fila/${outro[0]}/sala`]: nova.sala })).ok) {
            if (cancelado()) continue;
            achou();
            await sair();
            for (const ate = agora() + ENTRAR; agora() < ate; await dormir(1000)) {
              if (await temRival(nova.sala)) return { tipo: "pessoa", sala: nova.sala, lado: "a" };
            }
            return { tipo: "robo" };
          }
        }
        await dormir(1000);
      }
      // Alguém pode ter chamado no último instante.
      const sala = await minhaSala();
      if (sala && !cancelado()) return entrar(sala);
      await sair();
      return { tipo: "robo" };
    }

    // Com os dois na sala: grava a partida e desconta a derrota. Chamar de novo na mesma sala não desconta outra vez.
    async function registrarSala(sala, lado) {
      const s = await estado();
      if (!s.ok) return s;
      if (s.jogo && s.jogo.sala === sala) return { ok: true, jaExistia: true };
      return comecar({ adv: "pessoa", sala, lado });
    }

    return { estado, comecar, terminar, terminarSala, pendente, reenviar, retomar, servidor, procurar, registrarSala, minhasPartidas, entrarNoRanking, sairDoRanking, ranking, conferirPessoa };
  }

  const api = { VERSAO, VITORIA, DERROTA, PRAZO, NO_RANKING, ESPERA, ENTRAR, ROBOS, semente, aplicar, teto, nivelDaPartida, modoDe, robo, partidaDe, montar, julgarCodigo, registroDe, conferirRegistro, resumirConferencia, classificar, criar };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else raiz.Competitivo = api;
})(typeof window !== "undefined" ? window : globalThis);
