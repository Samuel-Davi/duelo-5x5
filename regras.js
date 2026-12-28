// Regras do Duelo 5x5. Sem tela aqui: tudo pode ser testado com `node --test`.
(function (raiz) {
  const dados = typeof module !== "undefined" ? { ...require("./dados.js"), ...require("./clubes.js"), ...require("./corpo.js") } : { SORTEIOS, CLUBES, MESMOS, HOMONIMOS, APELIDOS, CORPO };

  const FORMACAO = ["GOL", "DEF", "MEI", "MEI", "ATA"];
  const RODADAS = 5;
  const TEMPO = 20000;
  const PENA = 5000;
  const FORCA_FORA_DA_BASE = 68;

  // O que decide cada duelo. A força é a disputa padrão e não aparece no link.
  // `melhor`: 1 = ganha o maior, -1 = ganha o menor. `medio`: jogador da base sem o dado. `fraco`: nome fora da base.
  const metros = (cm) => `${(cm / 100).toFixed(2).replace(".", ",")}\u00a0m`;
  const decimal = (n) => String(Math.round(n * 10) / 10).replace(".", ",");
  const DISPUTAS = {
    forca: { melhor: 1, rotulo: "força" },
    alto: { melhor: 1, campo: "altura", rotulo: "altura", medio: 180, fraco: 170, escrever: metros, media: (cm) => `${decimal(cm)} cm` },
    baixo: { melhor: -1, campo: "altura", rotulo: "altura", medio: 180, fraco: 190, escrever: metros, media: (cm) => `${decimal(cm)} cm` },
    velho: { melhor: 1, campo: "idade", rotulo: "idade", medio: 27, fraco: 18, escrever: (n) => `${n} anos`, media: (n) => `${decimal(n)} anos` },
    // O mais velho das maletas: sem época não há idade, então vale quem nasceu antes. Só existe nas maletas, contra o computador ou ao vivo.
    antigo: { melhor: -1, campo: "nasc", rotulo: "ano de nascimento", medio: 1985, fraco: 2005, escrever: String, media: decimal },
  };
  const disputaDe = (d) => (typeof d === "string" && Object.hasOwn(DISPUTAS, d) ? d : "forca");

  const normalizar = (s) =>
    s.toLowerCase().replace(/ø/g, "o").replace(/ı/g, "i").replace(/ł/g, "l").normalize("NFD").replace(/[\u0300-\u036f]/g, "")
      .replace(/['’.]/g, "").replace(/[^a-z0-9]+/g, " ").trim();

  // ---------- Base ----------
  // `de`: o sorteio de onde veio o jogador. É ele que diz qual das pessoas de mesmo nome está ali.
  function lerJogadores(s) {
    const jogadores = new Map(), corpo = new Map();
    // "Nome altura nascimento", com "?" no que falta. A idade é a do último ano da época.
    for (const texto of dados.CORPO[s.id].split(", ")) {
      const m = /^(.+) (\d{3}|\?) (\d{4}|\?)$/.exec(texto);
      if (!m) throw new Error(`Linha inválida em corpo.js, ${s.id}: "${texto}"`);
      corpo.set(m[1], { altura: m[2] === "?" ? null : Number(m[2]), nasc: m[3] === "?" ? null : Number(m[3]), idade: m[3] === "?" || !s.epoca ? null : s.epoca[1] - Number(m[3]) });
    }
    for (const vaga of Object.keys(s.jogadores)) {
      for (const texto of s.jogadores[vaga].split(", ")) {
        const m = /^(.+) (\d\d)(?:\+(\d))?((?:\/[A-Z]{3})*)$/.exec(texto);
        if (!m) throw new Error(`Linha inválida em ${s.id}: "${texto}"`);
        const nota = Number(m[2]);
        const bonus = Number(m[3] || 0);
        jogadores.set(m[1], { nome: m[1], nota, bonus, forca: nota + bonus, vagas: [vaga, ...m[4].split("/").filter(Boolean)], de: dados.MESMOS[`${s.id}|${m[1]}`] || { n: m[1], s: s.id }, ...corpo.get(m[1]) });
      }
    }
    return jogadores;
  }
  const sorteios = new Map(dados.SORTEIOS.map((s) => [s.id, { id: s.id, pacote: s.pacote, clube: s.clube, epoca: s.epoca, cores: s.cores, jogadores: lerJogadores(s) }]));

  const grupo = (nome, sorteio) => (Object.hasOwn(dados.HOMONIMOS, nome) ? dados.HOMONIMOS[nome] : []).findIndex((g) => g.includes(sorteio));
  const mesma = (a, b) => normalizar(a.n) === normalizar(b.n) && grupo(a.n, a.s) === grupo(b.n, b.s);

  // ---------- Só o clube ----------
  // Um sorteio por clube, sem época: os ídolos de clubes.js mais todas as épocas daquele clube.
  // Cada pessoa vale a melhor fase dela no clube e joga em qualquer posição que já fez ali.
  const QUEM = { GOL: "goleiro", DEF: "defensor", MEI: "meia", ATA: "atacante" };
  function juntar(listas) {
    const pessoas = new Map();
    for (const j of listas.flatMap((l) => [...l.values()])) {
      const quem = `${normalizar(j.de.n)}|${grupo(j.de.n, j.de.s)}`, antes = pessoas.get(quem);
      if (!antes) { pessoas.set(quem, j); continue; }
      const [forte, outro] = j.forca > antes.forca ? [j, antes] : [antes, j];
      pessoas.set(quem, { ...forte, altura: forte.altura ?? outro.altura, nasc: forte.nasc ?? outro.nasc, vagas: [...new Set([...forte.vagas, ...outro.vagas])] });
    }
    // Duas pessoas com o mesmo nome no mesmo clube: a mais forte fica com o nome.
    // A outra só entra se jogar em outra posição, com a posição escrita: "Felipe (goleiro)".
    const jogadores = new Map(), donos = new Map();
    for (const j of [...pessoas.values()].sort((a, b) => b.forca - a.forca)) {
      const chave = normalizar(j.nome), dono = donos.get(chave);
      if (dono && j.vagas.some((v) => dono.includes(v))) continue;
      const nome = dono ? `${j.nome} (${QUEM[j.vagas[0]]})` : j.nome;
      donos.set(chave, [...(dono || []), ...j.vagas]);
      jogadores.set(nome, { ...j, nome, idade: null });
    }
    return jogadores;
  }
  const clubes = new Map(dados.CLUBES.map((c) => {
    const epocas = [...sorteios.values()].filter((s) => s.clube === c.clube), { pacote, cores } = epocas[0];
    return [c.id, { id: c.id, pacote, clube: c.clube, epoca: null, cores, jogadores: juntar([lerJogadores(c), ...epocas.map((s) => s.jogadores)]) }];
  }));
  const soClube = (ids) => clubes.has(ids[0]);

  // ---------- Letra inicial ----------
  // Um sorteio por letra e posição, como "R-DEF", com a base inteira. Só entram letras com gente em todas as posições.
  // Montado na primeira vez que alguém usa: quem joga outro modo não paga por isso.
  const LETRA = /^([A-Z])-(GOL|DEF|MEI|ATA)$/, POSICOES = ["GOL", "DEF", "MEI", "ATA"], MINIMO_POR_LETRA = 10;
  const CORES_POR_VAGA = { GOL: ["#ffd22e", "#062a1e", "#062a1e"], DEF: ["#0b3d2c", "#b9e2b4", "#b9e2b4"], MEI: ["#e2f5df", "#0b3d2c", "#0b3d2c"], ATA: ["#8f0b1c", "#ffffff", "#ffffff"] };
  let base = null;
  function letras() {
    if (base) return base;
    const todos = juntar([...dados.CLUBES.map(lerJogadores), ...[...sorteios.values()].map((s) => s.jogadores)]), por = new Map();
    for (const j of todos.values()) {
      const letra = normalizar(j.nome)[0].toUpperCase();
      for (const vaga of j.vagas) {
        const id = `${letra}-${vaga}`;
        if (!por.has(id)) por.set(id, { id, pacote: "TODOS", letra, vaga, clube: "", epoca: null, cores: CORES_POR_VAGA[vaga], jogadores: new Map() });
        por.get(id).jogadores.set(j.nome, { ...j, vagas: [vaga] });
      }
    }
    const lista = [...new Set([...por.values()].map((s) => s.letra))].filter((l) => POSICOES.every((v) => por.get(`${l}-${v}`)?.jogadores.size >= MINIMO_POR_LETRA)).sort();
    return (base = { lista, por: new Map([...por].filter(([, s]) => lista.includes(s.letra))), indice: indexar(new Map([["", { jogadores: todos }]])) });
  }
  const sorteioDe = (id) => sorteios.get(id) || clubes.get(id) || (LETRA.test(id) ? letras().por.get(id) : undefined);
  const tipoDe = (ids) => (soClube(ids) ? "clube" : LETRA.test(ids[0]) ? "letra" : "epoca");
  // A reserva de uma partida de letras é só a letra: a posição é a do sorteio trocado.
  const reservaPara = (reserva, atual) => (LETRA.test(reserva) ? `${reserva[0]}-${LETRA.exec(atual)[2]}` : reserva);

  // "Jailson" e "Jaílson" viram uma opção só: a pessoa não tem como saber qual acento é o certo.
  function indexar(mapa) {
    const unicos = new Map();
    for (const s of mapa.values()) for (const nome of s.jogadores.keys()) if (!unicos.has(normalizar(nome))) unicos.set(normalizar(nome), nome);
    return [...unicos].map(([chave, nome]) => ({ nome, chave, som: comoSoa(chave), partes: comoSoa(chave).split(" "), escritas: chave.split(" ") }));
  }
  // Só para a busca: quem digita não sabe se o nome é com S ou com Z. O nome guardado e a chave da pessoa não mudam.
  function comoSoa(chave) { return chave.replace(/\bluis\b/g, "luiz"); }
  const INDICE_EPOCAS = indexar(sorteios), INDICE_CLUBES = indexar(clubes);
  const NOMES = INDICE_EPOCAS.map((x) => x.nome);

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

  // `tipo`: "epoca", "clube" ou "letra". A partida ao vivo passa só verdadeiro ou falso para "clube".
  function buscar(texto, limite = 5, tipo = "epoca") {
    const INDICE = tipo === "letra" ? letras().indice : tipo === true || tipo === "clube" ? INDICE_CLUBES : INDICE_EPOCAS;
    const q = normalizar(String(texto).slice(0, 60));
    if (q.replace(/ /g, "").length < 2) return [];
    const apelido = (Object.hasOwn(dados.APELIDOS, q) ? dados.APELIDOS[q] : undefined);
    if (q.length < (tipo === "letra" ? 4 : 3) && !apelido) {
      // Nomes curtos, como "Jô", só aparecem quando digitados por inteiro. Nas letras a lista abre mais tarde: com três ela já daria a resposta.
      return INDICE.filter((x) => x.chave === q).map((x) => x.nome);
    }
    const som = comoSoa(q), escritos = q.split(" ");
    // As palavras maiores escolhem primeiro a parte do nome, e cada parte só serve a uma palavra.
    const termos = som.split(" ").sort((a, b) => b.length - a.length), inicial = termos[0].length >= 3;
    const achados = [];
    for (const x of INDICE) {
      let pontos = 0, certos = 0, forte = false;
      const livres = x.partes.slice();
      if (x.nome === apelido) pontos += 1000;
      if (x.som === som) pontos += 500;
      else if (x.som.startsWith(som)) pontos += 200;
      for (const t of termos) {
        let p = 0, qual = -1;
        livres.forEach((parte, i) => {
          const v = parte === t ? 40 + t.length
            : t.length >= 2 && parte.startsWith(t) ? 25
              : t.length >= 5 && (quaseIgual(parte, t) || quaseIgual(parte.slice(0, t.length), t)) ? 12
                // Uma letra só, como em "Luiz H", vale como começo quando há outra palavra para firmar a busca.
                : t.length === 1 && inicial && parte.startsWith(t) ? 5 : 0;
          if (v > p) { p = v; qual = i; }
        });
        if (!p) continue;
        certos++;
        pontos += p;
        livres.splice(qual, 1);
        // "Andrés Iniesta" precisa achar "Iniesta"; "de" sozinho não pode achar todo mundo.
        if (t.length >= 3) forte = true;
      }
      const todas = certos === termos.length || x.nome === apelido;
      if (todas || forte) {
        // Entre nomes que soam igual, vem antes o escrito como a pessoa digitou.
        achados.push({ nome: x.nome, todas, pontos: pontos + escritos.filter((t) => x.escritas.includes(t)).length - x.chave.length / 100 });
      }
    }
    // Primeiro quem tem todas as palavras digitadas; só depois quem tem uma parte delas.
    achados.sort((a, b) => b.todas - a.todas || b.pontos - a.pontos || a.nome.localeCompare(b.nome));
    return achados.slice(0, limite).map((x) => x.nome);
  }

  // ---------- Partida ----------
  const origem = (n, s) => sorteioDe(s)?.jogadores.get(n)?.de || { n, s };
  const mesmaPessoa = (nomeA, sA, nomeB, sB) => mesma(origem(nomeA, sA), origem(nomeB, sB));
  // Chave estável por pessoa, segura como chave no banco: duas entradas coincidem se e só se mesmaPessoa for verdadeiro.
  function chavePessoa(nome, sorteio) {
    const de = origem(nome, sorteio), base = normalizar(de.n).replace(/ /g, "_"), g = grupo(de.n, de.s);
    return g >= 0 ? `${base}__${g}` : base;
  }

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
    const lista = sorteioDe(id).jogadores;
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

  // Quanto vale um item do time na disputa. Item: { v: vaga, s: sorteio, n: nome, x: 1 se não está na base }.
  // `valor` decide o duelo; `texto` e `extra` são o que a tela mostra dele.
  function ficha(item, disputa) {
    const j = item.x ? null : sorteioDe(item.s).jogadores.get(item.n);
    const d = DISPUTAS[disputaDe(disputa)];
    if (d.campo) {
      const certo = j ? j[d.campo] : null, valor = j ? certo ?? d.medio : d.fraco;
      return { valor, bonus: 0, rotulo: d.rotulo, texto: d.escrever(valor), extra: certo != null ? "" : j ? "médio" : "fora da base" };
    }
    const { nota, bonus, forca } = j || { nota: 60, bonus: 8, forca: FORCA_FORA_DA_BASE };
    return { nota, bonus, forca, valor: forca, rotulo: d.rotulo, texto: String(forca), extra: bonus ? `inclui +${bonus}` : "" };
  }

  function embaralhar(lista, rng) {
    const l = lista.slice();
    for (let i = l.length - 1; i > 0; i--) {
      const k = Math.floor(rng() * (i + 1));
      [l[i], l[k]] = [l[k], l[i]];
    }
    return l;
  }

  // Cinco sorteios e uma troca, sem repetir clube. Os vistos há pouco vão para o fim da fila; `fora` não entra.
  // `clube`: sorteia só o clube, sem época.
  function sortear(pacote, rng = Math.random, recentes = [], fora = [], clube = false) {
    const todos = embaralhar([...(clube ? clubes : sorteios).values()].filter((s) => s.pacote === pacote && !fora.includes(s.id)), rng);
    todos.sort((a, b) => recentes.includes(a.id) - recentes.includes(b.id));
    const escolha = [];
    for (const s of todos) {
      if (escolha.length <= RODADAS && !escolha.some((e) => e.clube === s.clube)) escolha.push(s);
    }
    const ids = embaralhar(escolha.map((s) => s.id), rng);
    return { ids: ids.slice(0, RODADAS), reserva: ids[RODADAS] };
  }

  // Cinco letras e uma de reserva, todas diferentes, uma para cada vaga do time.
  function sortearLetras(rng = Math.random, recentes = []) {
    const vistas = recentes.filter((id) => LETRA.test(id)).map((id) => id[0]);
    const seis = embaralhar(letras().lista, rng).sort((a, b) => vistas.includes(a) - vistas.includes(b)).slice(0, RODADAS + 1);
    const ordem = embaralhar(seis, rng), vagas = embaralhar(FORMACAO, rng);
    return { ids: vagas.map((v, i) => `${ordem[i]}-${v}`), reserva: `${ordem[RODADAS]}-GOL` };
  }

  // `foco`: quanto o computador prefere os mais fortes. `branco`: chance de não lembrar de ninguém.
  const NIVEIS = {
    facil: { foco: 0.05, branco: 0.2, ritmo: [9000, 19000] },
    normal: { foco: 0.22, branco: 0.07, ritmo: [6000, 17000] },
    dificil: { foco: 0.5, branco: 0, ritmo: [4000, 12000] },
  };
  // Nas outras disputas ele lembra de alguns jogadores ao acaso e fica com o melhor: ninguém sabe a altura de todos.
  const LEMBRADOS = { facil: 1, normal: 2, dificil: 4 };

  function montarComputador(ids, nivel, rng = Math.random, disputa = "forca") {
    const n = NIVEIS[nivel], d = DISPUTAS[disputaDe(disputa)];
    const time = [];
    let tempo = 0;
    for (const id of ids) {
      if (rng() < n.branco) { tempo += TEMPO; continue; }
      const livres = vagasLivres(time);
      const vaga = sorteioDe(id).vaga || livres[Math.floor(rng() * livres.length)];
      const opcoes = [...sorteioDe(id).jogadores.values()]
        .filter((j) => j.vagas.includes(vaga) && !time.some((t) => mesmaPessoa(t.n, t.s, j.nome, id)))
        .sort((a, b) => b.nota - a.nota);
      if (d.campo) {
        const nomes = embaralhar(opcoes, rng).slice(0, LEMBRADOS[nivel]).map((j) => ({ v: vaga, s: id, n: j.nome }));
        time.push(nomes.reduce((a, b) => ((ficha(b, disputa).valor - ficha(a, disputa).valor) * d.melhor > 0 ? b : a)));
        tempo += Math.round(n.ritmo[0] + rng() * (n.ritmo[1] - n.ritmo[0]));
        continue;
      }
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
  function escalar(time, disputa) {
    const { melhor } = DISPUTAS[disputaDe(disputa)];
    const por = (v) => time.filter((j) => j.v === v).map((j) => ({ ...j, ...ficha(j, disputa) })).sort((a, b) => (b.valor - a.valor) * melhor);
    const meias = por("MEI");
    return [por("GOL")[0], por("DEF")[0], meias[0], meias[1], por("ATA")[0]].map((j) => j || null);
  }

  // O time inteiro em um número: força somada, ou média de altura ou idade de quem entrou.
  function resumo(time, disputa) {
    const { campo, media } = DISPUTAS[disputaDe(disputa)], quem = escalar(time, disputa).filter(Boolean);
    const soma = quem.reduce((t, j) => t + j.valor, 0);
    if (!campo) return { valor: soma, texto: String(soma), quantos: quem.length };
    const valor = quem.length ? soma / quem.length : 0;
    return { valor, texto: quem.length ? media(valor) : "nada", quantos: quem.length };
  }

  // a e b: { time, tempo }. Vencedor: "a", "b" ou null.
  function comparar(a, b, disputa) {
    const { campo, melhor } = DISPUTAS[disputaDe(disputa)];
    const ea = escalar(a.time, disputa), eb = escalar(b.time, disputa);
    const placar = { a: 0, b: 0 };
    const duelos = FORMACAO.map((vaga, i) => {
      const x = ea[i], y = eb[i];
      // Vaga vazia perde em qualquer disputa, mesmo na do menor.
      const vantagem = x && y ? (x.valor - y.valor) * melhor : (x ? 1 : 0) - (y ? 1 : 0);
      const vence = vantagem > 0 ? "a" : vantagem < 0 ? "b" : null;
      if (vence) placar[vence]++;
      return { vaga, a: x, b: y, vence };
    });
    const ra = resumo(a.time, disputa), rb = resumo(b.time, disputa);
    let vencedor = null, motivo = "duelos";
    if (placar.a !== placar.b) vencedor = placar.a > placar.b ? "a" : "b";
    else if (campo && ra.quantos !== rb.quantos) { vencedor = ra.quantos > rb.quantos ? "a" : "b"; motivo = "vagas"; }
    else if (ra.valor !== rb.valor) { vencedor = (ra.valor - rb.valor) * melhor > 0 ? "a" : "b"; motivo = "soma"; }
    else if (a.tempo !== b.tempo) { vencedor = a.tempo < b.tempo ? "a" : "b"; motivo = "tempo"; }
    else motivo = "empate";
    return { duelos, placar, soma: { a: ra.valor, b: rb.valor }, somaTexto: { a: ra.texto, b: rb.texto }, vencedor, motivo };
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

  // A disputa vai antes do lado b, onde a versão antiga do site espera um time: ela recusa o link em vez de julgar pela força.
  function codificar({ ids, reserva, a, b, disputa }) {
    const d = disputaDe(disputa);
    return paraBase64(JSON.stringify([1, ids, reserva, lado(a), ...(d === "forca" ? [] : [d]), ...(b ? [lado(b)] : [])]));
  }

  function lerLado(l, permitidos) {
    if (!Array.isArray(l) || typeof l[0] !== "string" || !Number.isFinite(l[1]) || l[1] < 0 || l[1] > 1e6 || !Array.isArray(l[2]) || l[2].length > RODADAS) return null;
    const time = [];
    for (const item of l[2]) {
      if (!Array.isArray(item)) return null;
      const [v, s, n, x] = item;
      if (!FORMACAO.includes(v) || !permitidos.includes(s) || typeof n !== "string" || !limparNome(n, 40)) return null;
      if (!vagasLivres(time).includes(v) || time.some((t) => t.s === s)) return null;
      const j = sorteioDe(s).jogadores.get(n);
      if (sorteioDe(s).vaga && sorteioDe(s).vaga !== v) return null;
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
      if (new Set(todos).size !== RODADAS + 1 || !todos.every((id) => typeof id === "string" && sorteioDe(id))) return null;
      const { pacote } = sorteioDe(d[1][0]), tipo = tipoDe(d[1]);
      if (!todos.every((id) => sorteioDe(id).pacote === pacote && tipoDe([id]) === tipo)) return null;
      if (tipo === "letra") {
        // Letras sem repetir, uma para cada vaga do time.
        if (new Set(todos.map((id) => id[0])).size !== RODADAS + 1 || vagasLivres(d[1].map((id) => ({ v: sorteioDe(id).vaga }))).length) return null;
        todos.push(...POSICOES.map((v) => `${d[2][0]}-${v}`));
      }
      const a = lerLado(d[3], todos);
      const disputa = typeof d[4] === "string" ? d[4] : undefined;
      if (disputa !== undefined && (disputa === "forca" || disputa === "antigo" || disputaDe(disputa) !== disputa || (tipo !== "epoca" && disputa === "velho"))) return null;
      const outro = disputa === undefined ? d[4] : d[5];
      const b = outro === undefined ? null : lerLado(outro, todos);
      if (!a || (outro !== undefined && !b)) return null;
      return { pacote, ids: d[1], reserva: d[2], a, b, ...(disputa ? { disputa } : {}) };
    } catch {
      return null;
    }
  }

  const api = { DISPUTAS, disputaDe, resumo, ID, FORMACAO, RODADAS, TEMPO, PENA, NOMES, sorteios, clubes, sorteioDe, soClube, tipoDe, letras, sortearLetras, reservaPara, embaralhar, normalizar, buscar, vagasLivres, avaliar, ficha, sortear, montarComputador, escalar, comparar, codificar, decodificar, limparNome, nomeValido, mesmaPessoa, chavePessoa };
  if (typeof module !== "undefined") module.exports = api;
  else raiz.Regras = api;
})(this);
