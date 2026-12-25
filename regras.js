// Regras do Duelo 5x5. Sem tela aqui: tudo pode ser testado com `node --test`.
(function (raiz) {
  const dados = typeof module !== "undefined" ? require("./dados.js") : { SORTEIOS, HOMONIMOS, APELIDOS };

  const FORMACAO = ["GOL", "DEF", "MEI", "MEI", "ATA"];
  const RODADAS = 5;
  const TEMPO = 20000;
  const PENA = 5000;
  const FORCA_FORA_DA_BASE = 68;

  const normalizar = (s) =>
    s.toLowerCase().replace(/ø/g, "o").replace(/ı/g, "i").normalize("NFD").replace(/[\u0300-\u036f]/g, "")
      .replace(/['’.]/g, "").replace(/[^a-z0-9]+/g, " ").trim();

  // ---------- Base ----------
  const sorteios = new Map();
  for (const s of dados.SORTEIOS) {
    const jogadores = new Map();
    for (const vaga of Object.keys(s.jogadores)) {
      for (const texto of s.jogadores[vaga].split(", ")) {
        const m = /^(.+) (\d\d)(?:\+(\d))?((?:\/[A-Z]{3})*)$/.exec(texto);
        if (!m) throw new Error(`Linha inválida em ${s.id}: "${texto}"`);
        const nota = Number(m[2]);
        const bonus = Number(m[3] || 0);
        jogadores.set(m[1], { nome: m[1], nota, bonus, forca: nota + bonus, vagas: [vaga, ...m[4].split("/").filter(Boolean)] });
      }
    }
    sorteios.set(s.id, { id: s.id, pacote: s.pacote, clube: s.clube, epoca: s.epoca, cores: s.cores, jogadores });
  }
  // "Jailson" e "Jaílson" viram uma opção só: a pessoa não tem como saber qual acento é o certo.
  const unicos = new Map();
  for (const s of sorteios.values()) for (const nome of s.jogadores.keys()) if (!unicos.has(normalizar(nome))) unicos.set(normalizar(nome), nome);
  const NOMES = [...unicos.values()];
  const INDICE = NOMES.map((nome) => ({ nome, chave: normalizar(nome), partes: normalizar(nome).split(" ") }));

  // ---------- Busca ----------
  function quaseIgual(a, b) {
    // Até uma letra trocada, sobrando, faltando ou invertida.
    if (Math.abs(a.length - b.length) > 1) return false;
    let i = 0;
    while (i < a.length && i < b.length && a[i] === b[i]) i++;
    const ra = a.slice(i), rb = b.slice(i);
    return ra.slice(1) === rb.slice(1) || ra.slice(1) === rb || ra === rb.slice(1) ||
      (ra.length > 1 && ra[0] === rb[1] && ra[1] === rb[0] && ra.slice(2) === rb.slice(2));
  }

  function buscar(texto, limite = 5) {
    const q = normalizar(String(texto).slice(0, 60));
    if (q.replace(/ /g, "").length < 2) return [];
    const apelido = (Object.hasOwn(dados.APELIDOS, q) ? dados.APELIDOS[q] : undefined);
    if (q.length < 3 && !apelido) {
      // Nomes de duas letras, como "Jô", só aparecem quando digitados por inteiro.
      return INDICE.filter((x) => x.chave === q).map((x) => x.nome);
    }
    const termos = q.split(" ");
    const achados = [];
    for (const x of INDICE) {
      let pontos = 0, certos = 0;
      if (x.nome === apelido) pontos += 1000;
      if (x.chave === q) pontos += 500;
      else if (x.chave.startsWith(q)) pontos += 200;
      for (const t of termos) {
        let p = 0;
        for (const parte of x.partes) {
          if (parte === t) p = Math.max(p, 40 + t.length);
          else if (t.length >= 2 && parte.startsWith(t)) p = Math.max(p, 25);
          else if (t.length >= 5 && (quaseIgual(parte, t) || quaseIgual(parte.slice(0, t.length), t))) p = Math.max(p, 12);
        }
        if (p) certos++;
        pontos += p;
      }
      // "Andrés Iniesta" precisa achar "Iniesta"; "de" sozinho não pode achar todo mundo.
      const forte = termos.some((t) => t.length >= 3 && x.partes.some((p) => p === t || p.startsWith(t) || (t.length >= 5 && quaseIgual(p, t))));
      if (pontos >= 1000 || certos === termos.length || (certos && forte)) {
        achados.push({ nome: x.nome, pontos: pontos + (certos === termos.length ? 100 : 0) - x.chave.length / 100 });
      }
    }
    achados.sort((a, b) => b.pontos - a.pontos || a.nome.localeCompare(b.nome));
    return achados.slice(0, limite).map((x) => x.nome);
  }

  // ---------- Partida ----------
  const grupo = (nome, sorteio) => (Object.hasOwn(dados.HOMONIMOS, nome) ? dados.HOMONIMOS[nome] : []).findIndex((g) => g.includes(sorteio));
  const mesmaPessoa = (nomeA, sA, nomeB, sB) => normalizar(nomeA) === normalizar(nomeB) && grupo(nomeA, sA) === grupo(nomeB, sB);

  function vagasLivres(time) {
    const livres = FORMACAO.slice();
    for (const j of time) {
      const i = livres.indexOf(j.v);
      if (i >= 0) livres.splice(i, 1);
    }
    return livres;
  }

  // Aceita o nome exato, o mesmo nome com outro acento e o nome curto quando só pode ser
  // uma pessoa: "Rafinha" no PSG é o Rafinha Alcântara.
  function achar(id, nome) {
    const lista = sorteios.get(id).jogadores;
    if (lista.has(nome)) return lista.get(nome);
    const chave = normalizar(nome);
    const igual = [...lista.values()].find((j) => normalizar(j.nome) === chave);
    if (igual) return igual;
    const partes = chave.split(" ");
    const curtos = [...lista.values()].filter((j) => partes.every((p) => normalizar(j.nome).split(" ").includes(p)));
    return curtos.length === 1 ? curtos[0] : null;
  }

  // Diz o que acontece se a pessoa responder `nome` no sorteio `id`.
  function avaliar(time, id, nome) {
    const j = achar(id, nome);
    if (!j) return { erro: "clube" };
    if (time.some((t) => mesmaPessoa(t.n, t.s, j.nome, id))) return { erro: "repetido" };
    const livres = vagasLivres(time);
    const vagas = j.vagas.filter((v) => livres.includes(v));
    return vagas.length ? { vagas, jogador: j } : { erro: "vaga", vagas: j.vagas };
  }

  // Força de um item do time. Item: { v: vaga, s: sorteio, n: nome, x: 1 se não está na base }.
  function ficha(item) {
    const j = item.x ? null : sorteios.get(item.s).jogadores.get(item.n);
    return j ? { nota: j.nota, bonus: j.bonus, forca: j.forca } : { nota: 60, bonus: 8, forca: FORCA_FORA_DA_BASE };
  }

  function embaralhar(lista, rng) {
    const l = lista.slice();
    for (let i = l.length - 1; i > 0; i--) {
      const k = Math.floor(rng() * (i + 1));
      [l[i], l[k]] = [l[k], l[i]];
    }
    return l;
  }

  // Cinco sorteios e uma troca, sem repetir clube. Os vistos há pouco vão para o fim da fila.
  function sortear(pacote, rng = Math.random, recentes = []) {
    const todos = embaralhar([...sorteios.values()].filter((s) => s.pacote === pacote), rng);
    todos.sort((a, b) => recentes.includes(a.id) - recentes.includes(b.id));
    const escolha = [];
    for (const s of todos) {
      if (escolha.length <= RODADAS && !escolha.some((e) => e.clube === s.clube)) escolha.push(s);
    }
    const ids = embaralhar(escolha.map((s) => s.id), rng);
    return { ids: ids.slice(0, RODADAS), reserva: ids[RODADAS] };
  }

  // `foco`: quanto o computador prefere os mais fortes. `branco`: chance de não lembrar de ninguém.
  const NIVEIS = {
    facil: { foco: 0.05, branco: 0.2, ritmo: [9000, 19000] },
    normal: { foco: 0.22, branco: 0.07, ritmo: [6000, 17000] },
    dificil: { foco: 0.5, branco: 0, ritmo: [4000, 12000] },
  };

  function montarComputador(ids, nivel, rng = Math.random) {
    const n = NIVEIS[nivel];
    const time = [];
    let tempo = 0;
    for (const id of ids) {
      if (rng() < n.branco) { tempo += TEMPO; continue; }
      const livres = vagasLivres(time);
      const vaga = livres[Math.floor(rng() * livres.length)];
      const opcoes = [...sorteios.get(id).jogadores.values()]
        .filter((j) => j.vagas.includes(vaga) && !time.some((t) => mesmaPessoa(t.n, t.s, j.nome, id)))
        .sort((a, b) => b.nota - a.nota);
      let k = 0;
      while (k < opcoes.length - 1 && rng() > n.foco) k++;
      // Sem isto, a cauda acumularia sempre no pior jogador.
      if (k === opcoes.length - 1) k = Math.floor(rng() * opcoes.length);
      time.push({ v: vaga, s: id, n: opcoes[k].nome });
      tempo += Math.round(n.ritmo[0] + rng() * (n.ritmo[1] - n.ritmo[0]));
    }
    return { nome: "Computador", time, tempo };
  }

  // ---------- Resultado ----------
  function escalar(time) {
    const por = (v) => time.filter((j) => j.v === v).map((j) => ({ ...j, ...ficha(j) })).sort((a, b) => b.forca - a.forca);
    const meias = por("MEI");
    return [por("GOL")[0], por("DEF")[0], meias[0], meias[1], por("ATA")[0]].map((j) => j || null);
  }

  // a e b: { time, tempo }. Vencedor: "a", "b" ou null.
  function comparar(a, b) {
    const ea = escalar(a.time), eb = escalar(b.time);
    const placar = { a: 0, b: 0 };
    const duelos = FORMACAO.map((vaga, i) => {
      const fa = ea[i] ? ea[i].forca : 0, fb = eb[i] ? eb[i].forca : 0;
      const vence = fa > fb ? "a" : fb > fa ? "b" : null;
      if (vence) placar[vence]++;
      return { vaga, a: ea[i], b: eb[i], vence };
    });
    const soma = { a: ea.reduce((t, j) => t + (j ? j.forca : 0), 0), b: eb.reduce((t, j) => t + (j ? j.forca : 0), 0) };
    let vencedor = null, motivo = "duelos";
    if (placar.a !== placar.b) vencedor = placar.a > placar.b ? "a" : "b";
    else if (soma.a !== soma.b) { vencedor = soma.a > soma.b ? "a" : "b"; motivo = "soma"; }
    else if (a.tempo !== b.tempo) { vencedor = a.tempo < b.tempo ? "a" : "b"; motivo = "tempo"; }
    else motivo = "empate";
    return { duelos, placar, soma, vencedor, motivo };
  }

  // ---------- Link ----------
  // O conteúdo vem de fora: nada é aceito sem conferência, e a força é sempre recalculada.
  const paraBase64 = (s) => btoa(String.fromCharCode(...new TextEncoder().encode(s))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  const deBase64 = (s) => new TextDecoder("utf-8", { fatal: true }).decode(Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0)));

// Textos de fora aparecem sempre como texto (textContent), nunca como HTML. Esta limpeza é uma segunda barreira.
  const semTruques = (s) => String(s).slice(0, 400).normalize("NFC")
    .replace(/[\p{Cc}\p{Zl}\p{Zp}\u061c\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff]/gu, "")
    .replace(/(\p{M}{2})\p{M}+/gu, "$1");
  const limparNome = (s, max = 24) => semTruques(s).replace(/[<>&"`=\\/{}()[\];]/g, "").replace(/\s+/g, " ").trim().slice(0, max).trim();
  // Nome de jogador digitado fora da base: só letras, espaço, ponto, hífen e apóstrofo.
  const nomeValido = (s) => { const t = String(s).trim(); return /^[\p{L}\p{M} .'’-]{3,40}$/u.test(t) && semTruques(t) === t.normalize("NFC") && (t.match(/\p{L}/gu) || []).length >= 3; };
  // Código aleatório do jogador (ou do duelo). Serve só para reconhecer a mesma pessoa, não prova quem ela é.
  const ID = /^[a-z0-9]{22}$/;
  const lado = (j) => [j.nome, j.tempo, j.time.map((t) => [t.v, t.s, t.n, t.x ? 1 : 0]), ...(ID.test(j.id) ? [j.id] : [])];

  function codificar({ ids, reserva, a, b }) {
    return paraBase64(JSON.stringify([1, ids, reserva, lado(a), ...(b ? [lado(b)] : [])]));
  }

  function lerLado(l, permitidos) {
    if (!Array.isArray(l) || typeof l[0] !== "string" || !Number.isFinite(l[1]) || l[1] < 0 || l[1] > 1e6 || !Array.isArray(l[2]) || l[2].length > RODADAS) return null;
    const time = [];
    for (const item of l[2]) {
      if (!Array.isArray(item)) return null;
      const [v, s, n, x] = item;
      if (!FORMACAO.includes(v) || !permitidos.includes(s) || typeof n !== "string" || !limparNome(n, 40)) return null;
      if (!vagasLivres(time).includes(v) || time.some((t) => t.s === s)) return null;
      const j = sorteios.get(s).jogadores.get(n);
      if (!x && j && !j.vagas.includes(v)) return null;
      if (j && !x && time.some((t) => !t.x && mesmaPessoa(t.n, t.s, n, s))) return null;
      time.push(j && !x ? { v, s, n } : { v, s, n: limparNome(n, 40), x: 1 });
    }
    return { nome: limparNome(l[0]) || "Rival", tempo: Math.round(l[1]), time, ...(typeof l[3] === "string" && ID.test(l[3]) ? { id: l[3] } : {}) };
  }

  function decodificar(texto) {
    try {
      if (texto.length > 4000) return null;
      const d = JSON.parse(deBase64(texto));
      if (!Array.isArray(d) || d[0] !== 1 || !Array.isArray(d[1]) || d[1].length !== RODADAS) return null;
      const todos = [...d[1], d[2]];
      if (new Set(todos).size !== RODADAS + 1 || !todos.every((id) => sorteios.has(id))) return null;
      const pacote = sorteios.get(d[1][0]).pacote;
      if (!todos.every((id) => sorteios.get(id).pacote === pacote)) return null;
      const a = lerLado(d[3], todos);
      const b = d[4] === undefined ? null : lerLado(d[4], todos);
      if (!a || (d[4] !== undefined && !b)) return null;
      return { pacote, ids: d[1], reserva: d[2], a, b };
    } catch {
      return null;
    }
  }

  const api = { ID, FORMACAO, RODADAS, TEMPO, PENA, NOMES, sorteios, normalizar, buscar, vagasLivres, avaliar, ficha, sortear, montarComputador, escalar, comparar, codificar, decodificar, limparNome, nomeValido, mesmaPessoa };
  if (typeof module !== "undefined") module.exports = api;
  else raiz.Regras = api;
})(this);
