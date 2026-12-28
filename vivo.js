// Lógica e rede do modo ao vivo (sala por link para 2 jogadores). Sem tela aqui: testável com `node --test`.
// Constantes de tempo precisam bater exatamente com banco.regras.json.
(function (raiz) {
  "use strict";
  const no = typeof require === "function" && typeof module !== "undefined";
  const R = raiz.Regras || (no ? require("./regras.js") : null);
  const { novoId } = raiz.Rede || (no ? require("./rede.js") : {});
  const { AGORA } = raiz.Banco || (no ? require("./banco.js") : {});

  const GIRO = 2000;
  const TEMPO = 20000;
  const EXTRA = 5000;
  const MARGEM = 1500;
  const INTERVALO = 4000;
  // O que o relógio grava sozinho (rodada seguinte e fim) os dois aparelhos podem gravar, e só o primeiro entra.
  const FOLGA = 1500;    // quem entrou depois espera isso pelo aviso antes de gravar no lugar do outro
  const INSISTIR = 1000; // espera depois de uma gravação que falhou
  const RODADAS = R.RODADAS;
  const LIMITE_BASE = GIRO + TEMPO + MARGEM;
  const LIMITE_EXTRA = GIRO + TEMPO + EXTRA + MARGEM;

  const outroLado = (lado) => (lado === "a" ? "b" : "a");
  const nomeSeguro = (s) => R.limparNome(s, 24) || "Jogador";

  // ---------- Sorteio determinístico por rodada a partir dos dois segredos ----------
  // O que cada sorteio da sala traz. Pacote "TODOS" é a letra inicial, que usa a base inteira.
  const tipoDaSala = ({ pacote, clube }) => (pacote === "TODOS" ? "letra" : clube ? "clube" : "epoca");
  // FNV-1a 32 bits + mulberry32: gera o mesmo clube nos dois clientes sem revelar rodadas futuras.
  function sementeDe(texto) {
    let h = 0x811c9dc5;
    for (let i = 0; i < texto.length; i++) {
      h ^= texto.charCodeAt(i);
      h = Math.imul(h, 0x01000193) >>> 0;
    }
    return h >>> 0;
  }
  function proximoNumero(semente) {
    let a = (semente + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t = (t + Math.imul(t ^ (t >>> 7), t | 61)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  function candidatosDe({ pacote, clube }) {
    const mapa = clube ? R.clubes : R.sorteios;
    return [...mapa.values()].filter((s) => s.pacote === pacote).sort((x, y) => (x.id < y.id ? -1 : x.id > y.id ? 1 : 0));
  }
  // Calcula os sorteios das rodadas 0..ate usando apenas os segredos revelados até `ate`.
  function sorteiosAte(segredos, ate, opcoes) {
    const letra = tipoDaSala(opcoes) === "letra", todos = letra ? [] : candidatosDe(opcoes);
    const usados = new Set(), ids = [];
    for (let i = 0; i <= ate; i++) {
      const par = segredos && segredos[i];
      if (!par || typeof par.a !== "string" || typeof par.b !== "string") return null;
      // Nas letras: uma letra que ainda não saiu, em uma vaga do time que ainda não foi sorteada.
      const livres = letra ? R.vagasLivres(ids.map((id) => ({ v: R.sorteioDe(id).vaga }))).flatMap((v) => R.letras().lista.filter((l) => !usados.has(l)).map((l) => R.sorteioDe(`${l}-${v}`)))
        : todos.filter((s) => !usados.has(s.clube));
      if (!livres.length) return null;
      const k = Math.floor(proximoNumero(sementeDe(`${par.a}:${par.b}:${i}`)) * livres.length);
      const escolhido = livres[k];
      usados.add(escolhido.letra || escolhido.clube);
      ids.push(escolhido.id);
    }
    return ids;
  }
  function sorteioDaRodada(segredos, r, opcoes) {
    const ids = sorteiosAte(segredos, r, opcoes);
    return ids ? ids[r] : null;
  }

  // ---------- Relógio, limites, intervalo e rival ausente ----------
  const temExtra = (rodada) => Boolean(rodada && rodada.extra && (rodada.extra.a || rodada.extra.b));
  const limiteDe = (rodada) => (rodada && Number.isFinite(rodada.inicio) ? rodada.inicio + (temExtra(rodada) ? LIMITE_EXTRA : LIMITE_BASE) : null);
  const ambosProntos = (rodada) => Boolean(rodada && rodada.pronto && Number.isFinite(rodada.pronto.a) && Number.isFinite(rodada.pronto.b));
  const rodadaEncerrada = (rodada, agora) => Boolean(rodada && Number.isFinite(rodada.inicio) && (ambosProntos(rodada) || agora >= limiteDe(rodada)));
  function fimDaRodada(rodada) {
    if (!rodada || !Number.isFinite(rodada.inicio)) return null;
    return ambosProntos(rodada) ? Math.max(rodada.pronto.a, rodada.pronto.b) : limiteDe(rodada);
  }
  function podeIniciarRodada(vivo, r, agora) {
    if (!vivo || r < 0 || r >= RODADAS) return false;
    const rodadas = vivo.rodadas || {};
    if (rodadas[r] && Number.isFinite(rodadas[r].inicio)) return false;
    if (r === 0) return vivo.estado === "esperando" && Boolean(vivo.jogadores && vivo.jogadores.a && vivo.jogadores.b);
    if (vivo.estado !== "jogando") return false;
    const prev = rodadas[r - 1];
    return rodadaEncerrada(prev, agora) && agora >= fimDaRodada(prev) + INTERVALO;
  }
  // Relógio pessoal de um jogador na rodada: soma +5s se ganhou extra e desconta penalidades de clube errado.
  function tempoPessoal(rodada, lado, pena, agora) {
    if (!rodada || !Number.isFinite(rodada.inicio)) return { fase: "esperando", resta: TEMPO, giro: GIRO };
    const extraLado = Boolean(rodada.extra && rodada.extra[lado]);
    const inicioJogo = rodada.inicio + GIRO;
    const total = TEMPO + (extraLado ? EXTRA : 0);
    const fimNominal = Math.min(limiteDe(rodada), inicioJogo + total - Math.max(0, pena || 0));
    if (agora < inicioJogo) return { fase: "giro", giro: inicioJogo - agora, resta: Math.max(0, total - Math.max(0, pena || 0)), fim: fimNominal };
    return { fase: agora < fimNominal ? "jogando" : "esgotado", giro: 0, resta: Math.max(0, fimNominal - agora), fim: fimNominal };
  }
  // Devolve o índice da rodada (1..4) se o rival ficou 2 rodadas seguidas encerradas sem responder e não voltou depois, ou null.
  function rivalSumiu(vivo, meuLado, agora) {
    if (!vivo || vivo.estado !== "jogando" || !vivo.rodadas) return null;
    const rival = outroLado(meuLado);
    for (let r = RODADAS - 1; r >= 1; r--) {
      const cur = vivo.rodadas[r], prev = vivo.rodadas[r - 1];
      if (cur && cur.pronto && cur.pronto[rival]) return null;
      if (!cur || !prev || !rodadaEncerrada(cur, agora)) continue;
      const semCur = !(cur.pronto && cur.pronto[rival]);
      const semPrev = !(prev.pronto && prev.pronto[rival]);
      if (semCur && semPrev) return r;
    }
    return null;
  }

  // ---------- Sala lembrada no aparelho, para voltar depois de sair ----------
  const LEMBRAR_SALA = 3 * 60 * 60 * 1000;
  const salaLembrada = (g, uid, agora) => (g && uid && g.uid === uid && R.ID.test(g.sala) && agora >= g.em && agora - g.em < LEMBRAR_SALA ? g.sala : null);

  // ---------- Conferência de lances revelados (chavePessoa + trava) ----------
  function conferirLance(lado, sorteioId, lance, trava, timeAnterior) {
    if (!lance || typeof lance !== "object") return { item: null, motivo: "tempo", pena: 0, em: null };
    const pena = Number.isFinite(lance.pena) ? Math.max(0, lance.pena) : 0;
    const em = Number.isFinite(lance.em) ? lance.em : null;
    if (lance.passou) return { item: null, motivo: "passou", pena, em };
    if (lance.tempo || !lance.n || !lance.v || !lance.p) return { item: null, motivo: "tempo", pena, em };
    const aval = R.avaliar(timeAnterior, sorteioId, lance.n);
    if (aval.erro || !aval.vagas.includes(lance.v)) return { item: null, motivo: "invalido", pena, em };
    const nome = aval.jogador.nome;
    const chave = R.chavePessoa(nome, sorteioId);
    if (chave !== lance.p) return { item: null, motivo: "invalido", pena, em };
    if (!trava || !trava[chave] || trava[chave].lado !== lado) return { item: null, motivo: "invalido", pena, em };
    return { item: { v: lance.v, s: sorteioId, n: nome }, motivo: "ok", chave, pena, em };
  }
  function conferirRodada(sorteioId, lances, trava, timesAnteriores = { a: [], b: [] }) {
    const a = conferirLance("a", sorteioId, lances && lances.a, trava, timesAnteriores.a || []);
    const b = conferirLance("b", sorteioId, lances && lances.b, trava, timesAnteriores.b || []);
    // Se por algum defeito os dois lances forem da mesma pessoa, fica só o que tiver a trava correta.
    if (a.item && b.item && R.mesmaPessoa(a.item.n, sorteioId, b.item.n, sorteioId)) {
      const dono = trava && trava[a.chave] && trava[a.chave].lado;
      if (dono === "a") { b.item = null; b.motivo = "invalido"; }
      else if (dono === "b") { a.item = null; a.motivo = "invalido"; }
      else { a.item = null; a.motivo = "invalido"; b.item = null; b.motivo = "invalido"; }
    }
    return { a, b };
  }
  function montarTimes(vivo, sorteios, lancesPorRodada, travasPorRodada) {
    const a = { nome: (vivo.jogadores && vivo.jogadores.a && vivo.jogadores.a.nome) || "Jogador A", time: [], tempo: 0 };
    const b = { nome: (vivo.jogadores && vivo.jogadores.b && vivo.jogadores.b.nome) || "Jogador B", time: [], tempo: 0 };
    const rodadas = [];
    for (let r = 0; r < sorteios.length; r++) {
      const s = sorteios[r];
      if (!s) break;
      const conf = conferirRodada(s, lancesPorRodada && lancesPorRodada[r], travasPorRodada && travasPorRodada[r], { a: a.time, b: b.time });
      const info = vivo.rodadas && vivo.rodadas[r];
      const inicioJogo = info && Number.isFinite(info.inicio) ? info.inicio + GIRO : 0;
      for (const [lado, dest] of [["a", a], ["b", b]]) {
        const res = conf[lado];
        if (res.item) dest.time.push(res.item);
        const gasto = res.em && inicioJogo ? Math.max(0, Math.min(TEMPO + EXTRA, res.em - inicioJogo + res.pena)) : TEMPO;
        dest.tempo += gasto;
      }
      rodadas.push(conf);
    }
    return { a, b, rodadas };
  }

  // Refaz o resultado de uma sala terminada só com o que está gravado nela. Devolve null se faltar alguma parte.
  // Quem sumiu por duas rodadas perde, qualquer que seja o placar.
  function julgar(sala) {
    const { vivo, segredos, lances, trava } = sala || {};
    if (!vivo || vivo.estado !== "fim") return null;
    const rodadas = vivo.rodadas || [];
    let n = 0;
    while (n < RODADAS && rodadas[n] && Number.isFinite(rodadas[n].inicio)) n++;
    const ids = n ? sorteiosAte(segredos, n - 1, { pacote: vivo.pacote, clube: Boolean(vivo.clube) }) : [];
    if (!ids) return null;
    const times = montarTimes(vivo, ids, lances, trava);
    const abandono = vivo.encerrada ? vivo.encerrada.por : null;
    return { ids, times, abandono, vencedor: abandono || R.comparar(times.a, times.b, vivo.disputa).vencedor };
  }

  // ---------- Aplicação de eventos SSE do RTDB (put / patch) ----------
  const inteiro = (s) => /^(0|[1-9]\d*)$/.test(s);
  function aplicarEvento(atual, tipo, caminho, dado) {
    const clonar = (v) => (v && typeof v === "object" ? JSON.parse(JSON.stringify(v)) : v);
    if (tipo === "patch") {
      if (!dado || typeof dado !== "object") return atual;
      const prefixo = String(caminho || "/").replace(/\/+$/, "");
      let res = atual;
      for (const [k, v] of Object.entries(dado)) res = aplicarEvento(res, "put", `${prefixo}/${k}`, v);
      return res;
    }
    const partes = String(caminho || "/").split("/").filter(Boolean);
    if (!partes.length) return clonar(dado);
    const raizObj = atual && typeof atual === "object" ? clonar(atual) : (inteiro(partes[0]) ? [] : {});
    let cur = raizObj;
    for (let i = 0; i < partes.length - 1; i++) {
      const k = partes[i], prox = partes[i + 1];
      if (!cur[k] || typeof cur[k] !== "object") cur[k] = inteiro(prox) ? [] : {};
      cur = cur[k];
    }
    const ult = partes[partes.length - 1];
    if (dado === null) {
      if (Array.isArray(cur) && inteiro(ult)) {
        cur[Number(ult)] = null;
        while (cur.length && cur[cur.length - 1] === null) cur.pop();
      } else delete cur[ult];
    } else cur[ult] = clonar(dado);
    return raizObj;
  }

  // ---------- Cliente da sala (REST + EventSource) ----------
  function criar({ banco, pessoa, url = "", consulta = "", EventSourceImpl = raiz.EventSource, agoraLocal = () => Date.now(), gerarId = novoId }) {
    const base = String(url || "").replace(/\/+$/, "");
    const sufixo = consulta ? `?${String(consulta).replace(/^\?/, "")}` : "";
    let desvio = 0, sincronizado = false;
    const agoraServidor = () => agoraLocal() + desvio;
    const eu = () => { const p = pessoa && pessoa(); if (!p || !p.uid) return null; return p; };

    function registrarDesvio(t0, t1, servidorMs) {
      if (!Number.isFinite(servidorMs)) return;
      desvio = Math.round(servidorMs - (t0 + t1) / 2);
      sincronizado = true;
    }
    async function gravarComRelogio(mapa, chaveTs) {
      const t0 = agoraLocal();
      const r = await banco.gravarValor(mapa);
      const t1 = agoraLocal();
      if (r.ok && chaveTs && r.valor && Number.isFinite(r.valor[chaveTs])) registrarDesvio(t0, t1, r.valor[chaveTs]);
      return r;
    }

    // Código de jogador, visível só para os dois da sala: é por ele que o retrospecto reconhece o rival.
    const codigoNaSala = (sala, lado, p) => (R.ID.test(p.jogador) ? { [`pares/${sala}/ids/${lado}`]: p.jogador } : {});

    async function sincronizarRelogio(salaId, lado) {
      const chave = `salas/${salaId}/relogio/${lado}`;
      const r = await gravarComRelogio({ [chave]: AGORA }, chave);
      return r.ok ? { ok: true, desvio, agora: agoraServidor() } : r;
    }

    // `grupo`: vale troféus nesse grupo. `revanche`: { sala, lado } da partida que acabou; o rival encontra esta sala por ela.
    // `comp`: sala do modo competitivo, onde só entra quem a fila chamou. Não vale troféus de grupo.
    async function criarSala({ pacote = "BR", disputa = "forca", clube = false, nome, grupo = null, revanche = null, comp = false } = {}) {
      const p = eu();
      if (!p) return { ok: false, motivo: "login" };
      const d = R.disputaDe(disputa);
      if ((clube && pacote === "TODOS") || (d === "velho" && tipoDaSala({ pacote, clube }) !== "epoca")) return { ok: false, motivo: "invalido" };
      const sala = gerarId();
      const limpo = nomeSeguro(nome || p.nome);
      const segredos = Array.from({ length: RODADAS }, () => gerarId());
      const mapa = {
        [`salas/${sala}/donos/a`]: p.uid,
        [`salas/${sala}/vivo`]: {
          criada: AGORA, pacote, disputa: d, clube: Boolean(clube), modoSala: "duelo", estado: "esperando",
          jogadores: { a: { nome: limpo, em: AGORA } }, ...(grupo ? { grupo } : {}), ...(comp ? { comp: true } : {}),
        },
        ...codigoNaSala(sala, "a", p),
        ...(revanche ? { [`pares/${revanche.sala}/revanche`]: { sala, por: revanche.lado, em: AGORA } } : {}),
        ...Object.fromEntries(segredos.map((s, i) => [`salas/${sala}/segredos/${i}/a`, s])),
      };
      const t0 = agoraLocal();
      const r = await banco.gravarValor(mapa);
      const t1 = agoraLocal();
      if (!r.ok) return { ok: false, motivo: r.tentarDepois ? "rede" : "recusado" };
      const criada = r.valor && r.valor[`salas/${sala}/vivo`] && r.valor[`salas/${sala}/vivo`].criada;
      registrarDesvio(t0, t1, criada);
      return { ok: true, sala, lado: "a" };
    }

    async function entrarSala(salaId, nome) {
      const p = eu();
      if (!p) return { ok: false, motivo: "login" };
      if (!R.ID.test(salaId)) return { ok: false, motivo: "sala" };
      const limpo = nomeSeguro(nome || p.nome);
      const segredos = Array.from({ length: RODADAS }, () => gerarId());
      const chaveJog = `salas/${salaId}/vivo/jogadores/b`;
      const mapa = {
        [`salas/${salaId}/donos/b`]: p.uid,
        [chaveJog]: { nome: limpo, em: AGORA },
        ...codigoNaSala(salaId, "b", p),
        ...Object.fromEntries(segredos.map((s, i) => [`salas/${salaId}/segredos/${i}/b`, s])),
      };
      const t0 = agoraLocal();
      const r = await banco.gravarValor(mapa);
      const t1 = agoraLocal();
      if (!r.ok) return { ok: false, motivo: r.tentarDepois ? "rede" : "cheia" };
      const em = r.valor && r.valor[chaveJog] && r.valor[chaveJog].em;
      registrarDesvio(t0, t1, em);
      return { ok: true, sala: salaId, lado: "b" };
    }

    // { ids: { a, b }, revanche: { sala, por } }: o que os dois jogadores sabem um do outro.
    async function lerPar(salaId) {
      const r = await banco.ler(`pares/${salaId}`);
      return r.ok ? { ok: true, ids: {}, revanche: null, ...(r.valor || {}) } : r;
    }
    // A sala de revanche que um dos dois já abriu e ainda não acabou, ou null.
    async function revancheAberta(salaId) {
      const par = await lerPar(salaId);
      if (!par.ok || !par.revanche) return null;
      const v = await lerVivo(par.revanche.sala);
      return v.ok && v.valor && v.valor.estado !== "fim" ? par.revanche : null;
    }
    // Abre a sala de revanche, ou entra na que o rival abriu. Se os dois pedirem juntos, caem na mesma sala.
    async function pedirRevanche(salaId, lado, opcoes) {
      for (let vez = 0; vez < 2; vez++) {
        const par = await lerPar(salaId);
        if (!par.ok) return { ok: false, motivo: "rede" };
        if (par.revanche) {
          const { sala, por } = par.revanche, v = await lerVivo(sala);
          if (!v.ok || !v.valor) return { ok: false, motivo: !v.ok && v.tentarDepois ? "rede" : "usada" };
          if (v.valor.estado === "fim") return { ok: false, motivo: "usada" };
          if (por === lado) return { ok: true, sala, lado: "a" };
          const e = await entrarSala(sala, opcoes.nome);
          if (e.ok || e.motivo === "rede") return e;
          const meu = await identificarLado(sala);
          return meu.ok && meu.lado ? { ok: true, sala, lado: meu.lado } : { ok: false, motivo: "cheia" };
        }
        const c = await criarSala({ ...opcoes, revanche: { sala: salaId, lado } });
        if (c.ok || c.motivo !== "recusado") return c;
      }
      return { ok: false, motivo: "recusado" };
    }

    async function identificarLado(salaId) {
      const p = eu();
      if (!p || !R.ID.test(salaId)) return { ok: true, lado: null };
      const [ra, rb] = await Promise.all([banco.ler(`salas/${salaId}/donos/a`), banco.ler(`salas/${salaId}/donos/b`)]);
      if (ra.ok && ra.valor === p.uid) return { ok: true, lado: "a" };
      if (rb.ok && rb.valor === p.uid) return { ok: true, lado: "b" };
      if ((!ra.ok && ra.tentarDepois) || (!rb.ok && rb.tentarDepois)) return { ok: false, motivo: "rede" };
      return { ok: true, lado: null };
    }

    async function iniciarRodada(salaId, r) {
      const chaveInicio = `salas/${salaId}/vivo/rodadas/${r}/inicio`;
      const mapa = r === 0 ? { [`salas/${salaId}/vivo/estado`]: "jogando", [chaveInicio]: AGORA } : { [chaveInicio]: AGORA };
      const res = await gravarComRelogio(mapa, chaveInicio);
      if (res.ok) return { ok: true, inicio: res.valor && res.valor[chaveInicio] };
      if (res.tentarDepois) return { ok: false, motivo: "rede" };
      // O outro jogador pode ter iniciado instantes antes: confere se `inicio` já existe.
      const ja = await banco.ler(chaveInicio);
      if (ja.ok && Number.isFinite(ja.valor)) return { ok: true, inicio: ja.valor, jaExistia: true };
      return { ok: false, motivo: "intervalo" };
    }

    async function lerVivo(salaId) {
      return banco.ler(`salas/${salaId}/vivo`);
    }
    async function lerSegredos(salaId, r) {
      return banco.ler(`salas/${salaId}/segredos/${r}`);
    }
    async function lerMeuExtra(salaId, r, lado) {
      return banco.ler(`salas/${salaId}/extra/${r}/${lado}`);
    }
    async function lerMeuLance(salaId, r, lado) {
      return banco.ler(`salas/${salaId}/lances/${r}/${lado}`);
    }
    async function lerRevelacao(salaId, r) {
      const [lances, trava] = await Promise.all([banco.ler(`salas/${salaId}/lances/${r}`), banco.ler(`salas/${salaId}/trava/${r}`)]);
      if (!lances.ok) return { ok: false, motivo: lances.tentarDepois ? "rede" : "fechada" };
      if (!trava.ok) return { ok: false, motivo: trava.tentarDepois ? "rede" : "fechada" };
      return { ok: true, lances: lances.valor || {}, trava: trava.valor || {} };
    }

    // Lê tudo o que o placar final precisa. Se faltar qualquer parte devolve { ok: false }: nunca um placar pela metade.
    async function lerResultado(salaId) {
      const rv = await lerVivo(salaId);
      if (!rv.ok || !rv.valor) return { ok: false, motivo: rv.ok || !rv.tentarDepois ? "recusado" : "rede" };
      const vivo = rv.valor, info = vivo.rodadas || [];
      const segredos = {}, lances = {}, travas = {};
      const indices = Array.from({ length: RODADAS }, (_, i) => i).filter((i) => info[i] && Number.isFinite(info[i].inicio));
      const partes = await Promise.all(indices.flatMap((i) => [
        lerSegredos(salaId, i).then((s) => {
          if (!s.ok || !s.valor || !s.valor.a || !s.valor.b) return false;
          segredos[i] = s.valor;
          return true;
        }),
        (async () => {
          // Ninguém respondeu: não há o que ler, e a partida já está parada.
          if (!info[i].pronto) { lances[i] = {}; travas[i] = {}; return true; }
          const rev = await lerRevelacao(salaId, i);
          if (rev.ok) { lances[i] = rev.lances; travas[i] = rev.trava; }
          return rev.ok;
        })(),
      ]));
      if (partes.includes(false)) return { ok: false, motivo: "rede" };
      const res = julgar({ vivo, segredos, lances, trava: travas });
      return res ? { ok: true, vivo, ...res } : { ok: false, motivo: "recusado" };
    }

    // Responde uma rodada: grava trava + lance + pronto atomicamente.
    // Se recusado (401) e ainda sem extra na rodada, pede `extra/$r/$lado` ao banco;
    // só retorna { motivo: "pegado", extra: true } se o banco confirmar a gravação do extra.
    async function responder({ salaId, r, lado, sorteioId, nome, vaga, pena = 0, meuExtra = null, limite = Infinity }) {
      const chave = R.chavePessoa(nome, sorteioId);
      // Tentativa repetida do mesmo nome depois de já ter ganho o extra na rodada.
      if (meuExtra && meuExtra.p === chave) {
        if (agoraServidor() >= limite) return { ok: false, motivo: "tempo" };
        return { ok: false, motivo: "pegado", extra: false };
      }
      const chavePronto = `salas/${salaId}/vivo/rodadas/${r}/pronto/${lado}`;
      const mapa = {
        [`salas/${salaId}/trava/${r}/${chave}`]: { lado, em: AGORA },
        // O banco não aceita parênteses: "Felipe (goleiro)" vai como "Felipe goleiro", que avaliar() reconhece.
        [`salas/${salaId}/lances/${r}/${lado}`]: { n: nome.replace(/[()]/g, ""), v: vaga, p: chave, em: AGORA, pena },
        [chavePronto]: AGORA,
      };
      const res = await gravarComRelogio(mapa, chavePronto);
      if (res.ok) return { ok: true, lance: { n: nome, v: vaga, p: chave, em: res.valor && res.valor[chavePronto], pena } };
      if (res.tentarDepois) return { ok: false, motivo: "rede" };

      // 401: pode ser nome já travado pelo rival, lance já gravado cuja resposta se perdeu, ou tempo esgotado.
      if (!meuExtra) {
        const chaveExtraVivo = `salas/${salaId}/vivo/rodadas/${r}/extra/${lado}`;
        const ex = await gravarComRelogio({
          [`salas/${salaId}/extra/${r}/${lado}`]: { p: chave, em: AGORA },
          [chaveExtraVivo]: AGORA,
        }, chaveExtraVivo);
        if (ex.ok) {
          const em = ex.valor && ex.valor[chaveExtraVivo];
          return { ok: false, motivo: "pegado", extra: true, extraRegistro: { p: chave, em } };
        }
        if (ex.tentarDepois) return { ok: false, motivo: "rede" };
      }
      const ja = await lerMeuLance(salaId, r, lado);
      if (ja.ok && ja.valor) return { ok: true, lance: ja.valor, jaExistia: true };
      if (!ja.ok && ja.tentarDepois) return { ok: false, motivo: "rede" };
      return { ok: false, motivo: "tempo" };
    }

    async function passar({ salaId, r, lado, pena = 0, motivo = "passou" }) {
      const campo = motivo === "tempo" ? "tempo" : "passou";
      const chavePronto = `salas/${salaId}/vivo/rodadas/${r}/pronto/${lado}`;
      const res = await gravarComRelogio({
        [`salas/${salaId}/lances/${r}/${lado}`]: { [campo]: true, em: AGORA, pena },
        [chavePronto]: AGORA,
      }, chavePronto);
      if (res.ok) return { ok: true, em: res.valor && res.valor[chavePronto], lance: { [campo]: true, em: res.valor && res.valor[chavePronto], pena } };
      if (res.tentarDepois) return { ok: false, motivo: "rede" };
      const ja = await lerMeuLance(salaId, r, lado);
      if (ja.ok && ja.valor) return { ok: true, em: ja.valor.em, lance: ja.valor, jaExistia: true };
      if (!ja.ok && ja.tentarDepois) return { ok: false, motivo: "rede" };
      return { ok: false, motivo: "tempo" };
    }

    async function encerrar(salaId, abandono = null) {
      const mapa = { [`salas/${salaId}/vivo/estado`]: "fim" };
      if (abandono && abandono.lado && Number.isInteger(abandono.r)) {
        mapa[`salas/${salaId}/vivo/encerrada`] = { por: abandono.lado, r: abandono.r, em: AGORA };
      }
      const res = await banco.gravarValor(mapa);
      if (res.ok) return { ok: true };
      if (res.tentarDepois) return { ok: false, motivo: "rede" };
      const est = await banco.ler(`salas/${salaId}/vivo/estado`);
      if (est.ok && est.valor === "fim") return { ok: true, jaExistia: true };
      if (!est.ok && est.tentarDepois) return { ok: false, motivo: "rede" };
      return { ok: false, motivo: "recusado" };
    }

    // O que o relógio da partida grava sozinho. Chamar a cada batida, com a rodada atual `r` e o horário do banco.
    // Deu certo: não grava de novo, mesmo que o aviso da sala demore a chegar. Falhou: insiste depois de `INSISTIR`.
    function conduzir(salaId, lado) {
      const livreEm = new Map(), espera = lado === "a" ? 0 : FOLGA;
      const umaVez = (chave, agora, gravar) => {
        if (agora < (livreEm.get(chave) || 0)) return;
        livreEm.set(chave, Infinity);
        gravar().then((res) => { if (!res.ok) livreEm.set(chave, agora + INSISTIR); });
      };
      return (estado, r, agora) => {
        const info = estado.rodadas[r];
        if (r + 1 < RODADAS) {
          if (podeIniciarRodada(estado, r + 1, agora - espera)) umaVez(r + 1, agora, () => iniciarRodada(salaId, r + 1));
        } else if (rodadaEncerrada(info, agora) && agora >= fimDaRodada(info) + INTERVALO + espera) {
          umaVez("fim", agora, () => encerrar(salaId));
        }
      };
    }

    // Abre 1 único EventSource em /salas/{salaId}/vivo.json (sem token na URL, compatível com plateia).
    // `caminho`: o que acompanhar. As maletas ao vivo usam o mesmo cliente em outro lugar do banco.
    function acompanhar(salaId, aoMudar, aoErro, caminho = `salas/${salaId}/vivo`) {
      if (!base || !EventSourceImpl || !R.ID.test(salaId)) return { fechar() {}, pausar() {}, reconectar() {} };
      let es = null, vivo = null, ativo = true, espera = 500, timer = null;
      const limpar = () => { if (timer) { clearTimeout(timer); timer = null; } if (es) { es.close(); es = null; } };
      const abrir = () => {
        if (!ativo) return;
        limpar();
        const fonte = new EventSourceImpl(`${base}/${caminho}.json${sufixo}`);
        es = fonte;
        const tratar = (tipo) => (ev) => {
          if (!ativo || fonte !== es) return;
          espera = 500;
          try {
            const msg = JSON.parse(ev.data);
            vivo = aplicarEvento(vivo, tipo, msg.path, msg.data);
            aoMudar(vivo);
          } catch { /* evento malformado ignorado */ }
        };
        fonte.addEventListener("put", tratar("put"));
        fonte.addEventListener("patch", tratar("patch"));
        fonte.addEventListener("cancel", () => { if (ativo && fonte === es) { limpar(); if (aoErro) aoErro("cancel"); } });
        fonte.addEventListener("error", () => {
          if (!ativo || fonte !== es) return;
          limpar();
          if (aoErro) aoErro("rede");
          timer = setTimeout(abrir, espera);
          espera = Math.min(8000, espera * 2);
        });
      };
      abrir();
      return {
        fechar() { ativo = false; limpar(); },
        // Solta a conexão ao sair da página; `reconectar` a abre de novo se o navegador trouxer a página de volta.
        pausar() { limpar(); },
        reconectar() { if (ativo) { espera = 500; abrir(); } },
      };
    }

    return {
      criarSala, entrarSala, identificarLado, sincronizarRelogio, iniciarRodada,
      lerVivo, lerSegredos, lerMeuExtra, lerMeuLance, lerRevelacao, lerResultado, lerPar, revancheAberta, pedirRevanche,
      responder, passar, encerrar, conduzir, acompanhar, gravarComRelogio,
      agoraServidor, desvio: () => desvio, sincronizado: () => sincronizado,
    };
  }

  const api = {
    GIRO, TEMPO, EXTRA, MARGEM, INTERVALO, FOLGA, RODADAS, LIMITE_BASE, LIMITE_EXTRA,
    sementeDe, proximoNumero, outroLado, tipoDaSala, sorteiosAte, sorteioDaRodada, temExtra, limiteDe, fimDaRodada, rodadaEncerrada,
    podeIniciarRodada, tempoPessoal, rivalSumiu, salaLembrada, conferirLance, conferirRodada, montarTimes, julgar,
    aplicarEvento, criar,
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else raiz.Vivo = api;
})(typeof window !== "undefined" ? window : globalThis);
