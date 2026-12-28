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
  const VITORIA = 30, DERROTA = 25;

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

  const api = { VERSAO, VITORIA, DERROTA, ROBOS, semente, aplicar, teto, nivelDaPartida, modoDe, robo, partidaDe };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else raiz.Competitivo = api;
})(typeof window !== "undefined" ? window : globalThis);
