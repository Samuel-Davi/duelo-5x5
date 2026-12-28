// Modo competitivo: as regras, o robô e o sorteio da partida. Sem tela aqui: tudo pode ser testado com `node --test`.
// Tudo sai da semente da partida, e o robô usa só + − × ÷ e floor: assim outro aparelho refaz a mesma partida para conferir.
(function (raiz) {
  "use strict";
  const no = typeof require === "function";
  const R = raiz.Regras || (no ? require("./regras.js") : null);
  const Dia = raiz.Dia || (no ? require("./dia.js") : null);
  const V = raiz.Vivo || (no ? require("./vivo.js") : null);

  // Gravada em cada partida. Aumente ao mudar qualquer número daqui: partidas antigas deixam de ser conferidas.
  const VERSAO = 1;
  const VITORIA = 30, DERROTA = 25, POR_DIA = 10, PRAZO = 600000;

  // Nomes inventados. Nenhum é de uma pessoa de verdade.
  const ROBOS = ["Zé Prancheta", "Dona Tática", "Pipoca", "Professor Retranca", "Tia do Apito", "Seu Escanteio", "Marreta", "Caneleira",
    "Bola Murcha", "Vovó Zagueira", "Chute Torto", "Mestre Gandula", "Trivela", "Catimba", "Chuteira Furada", "Prorrogação"];

  const sorte = (semente) => Dia.gerador(V.sementeDe(semente));
  const um = (lista, rng) => lista[Math.floor(rng() * lista.length)];

  const semente = (uid, n, em) => `${uid}:${n}:${em}`;
  const aplicar = (total, r) => (r === "v" ? total + VITORIA : r === "d" ? Math.max(0, total - DERROTA) : total);

  // ---------- Sorteio ----------
  const teto = (trofeus) => Math.min(100, 10 + Math.floor(trofeus / 10));
  const nivelDaPartida = (rng, trofeus) => teto(trofeus) - 10 + Math.floor(rng() * 11);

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
  function partidaDe(s, trofeus) {
    const modo = modoDe(s), rng = sorte(`${s}:sorteio`);
    const { ids, reserva } = modo.tipo === "letra" ? R.sortearLetras(rng, []) : R.sortear(modo.pacote, rng, [], [], modo.tipo === "clube");
    const nivel = nivelDaPartida(sorte(`${s}:nivel`), trofeus);
    const rival = { nome: um(ROBOS, sorte(`${s}:nome`)), ...robo(ids, nivel, sorte(`${s}:time`), modo.disputa) };
    return { ...modo, ids, reserva, nivel, rival };
  }


  // ---------- A partida no banco ----------
  // O que a partida de um número tem: jogar e conferir refazem a mesma.
  const montar = (uid, n, em, antes) => ({ ...partidaDe(semente(uid, n, em), antes), uid, n, em, antes });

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
    return { n: partida.n, r: julgarCodigo(c), nivel: partida.nivel, c };
  }

  // Guardado no aparelho: "comp" é a partida em andamento; "compPendente", o fim que ainda não chegou ao banco;
  // "compRelogio", quanto o relógio daqui está atrás do relógio do banco.
  function criar({ banco, pessoa, ler, guardar, marca, agora = Date.now }) {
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
      const s = await estado();
      if (!s.ok) return s;
      const { uid, eu } = s, n = (eu ? eu.n : 0) + 1, hojeAqui = Dia.numero(servidor());
      const jogo = { n, antes: s.t, adv, ...(adv === "pessoa" ? { sala, lado } : {}) };
      const feito = (em) => {
        lembrar(uid, aplicar(s.t, "d"));
        const partida = adv === "robo" ? montar(uid, n, em, s.t) : { uid, n, em, antes: s.t, sala, lado };
        return { ok: true, partida };
      };
      guardar("comp", { uid, n, fase: "comecando" });
      let cheio = false;
      // O dia é o do servidor. Se o relógio daqui estiver errado, a gravação é recusada e tentamos o dia vizinho.
      for (const dia of [hojeAqui, hojeAqui - 1, hojeAqui + 1]) {
        const hoje = eu && eu.dia === dia ? eu.hoje + 1 : 1;
        if (hoje > POR_DIA) {
          cheio = true;
          if (dia === hojeAqui) break;
          continue;
        }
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
      return { ok: false, motivo: cheio ? "limite" : "recusado" };
    }

    // `registro`: o que registroDe devolveu. Contra pessoa: { n, r, sala, lado }.
    async function terminar(registro) {
      const u = pessoa();
      if (!u) return { ok: false, motivo: "conta" };
      // Guardado antes de tentar: fechar a página aqui não perde o resultado.
      guardar("compPendente", { uid: u.uid, ...registro });
      guardar("comp", null);
      return reenviar();
    }

    async function reenviar() {
      const u = pessoa(), p = ler("compPendente", null);
      if (!u || !p || p.uid !== u.uid) return null;
      const fim = (resposta) => { guardar("compPendente", null); return resposta; };
      const s = await estado();
      if (!s.ok) return s;
      const { uid, eu, jogo } = s;
      if (!eu || !jogo || jogo.n !== p.n) return fim({ ok: false, motivo: "outra" });
      const feito = (total, r = jogo.r) => { lembrar(uid, total); return fim({ ok: true, r, antes: jogo.antes, total }); };
      if (jogo.r) return feito(s.t);
      const r = p.r, total = r === "v" ? jogo.antes + VITORIA : r === "e" ? jogo.antes : eu.t;
      const registro = { n: jogo.n, em: jogo.em, antes: jogo.antes, r, versao: VERSAO, marca: marca(),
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
      if (ja.valor && ja.valor.n === p.n && ja.valor.r) return feito(ja.valor.r === "v" ? jogo.antes + VITORIA : ja.valor.r === "e" ? jogo.antes : eu.t, ja.valor.r);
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

    return { estado, comecar, terminar, reenviar, retomar, servidor };
  }

  const api = { VERSAO, VITORIA, DERROTA, POR_DIA, PRAZO, ROBOS, semente, aplicar, teto, nivelDaPartida, modoDe, robo, partidaDe, montar, julgarCodigo, registroDe, criar };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else raiz.Competitivo = api;
})(typeof window !== "undefined" ? window : globalThis);
