// Soma a dados.js as posições que os fatos abertos registram. Nunca retira.
// Uso: node ferramentas/notas/posicoes.js            (só regrava posicoes-novas.md)
//      node ferramentas/notas/posicoes.js --aplicar  (também altera dados.js)
const fs = require("node:fs");
const path = require("node:path");

// Item da propriedade P413 -> vagas. Rótulos conferidos em pt e en em 25/12/2026.
const VAGAS_DE = {
  Q201330: ["GOL"], // goleiro
  Q336286: ["DEF"], // zagueiro
  Q268258: ["DEF"], // defesa central
  Q90173132: ["DEF"], // lateral
  Q193592: ["MEI"], // meio-campista
  Q6008848: ["MEI"], // meio-armador
  Q18691898: ["MEI"], // volante (defensive midfielder)
  Q904289: ["MEI"], // volante (rótulo en "stopper")
  Q90326494: ["MEI"], // meia-atacante (attacking midfielder)
  Q1201458: ["MEI"], // armador (playmaker)
  Q11681748: ["MEI", "ATA"], // ponteiro
  Q114358150: ["MEI", "ATA"], // ponta-direita
  Q1369558: ["MEI", "ATA"], // winger (item genérico de esporte)
  Q2827965: ["MEI", "ATA"], // winger (item do hóquei, usado por engano)
  Q16501245: ["MEI", "ATA"], // ala
  Q8025128: ["MEI", "ATA"], // "wing half", sem rótulo em pt; na prática, meia-ala e ponta
  Q280658: ["ATA"], // atacante
  Q9731197: ["ATA"], // centroavante
  Q1642283: ["ATA"], // segundo atacante
  Q3446915: ["ATA"], // atacante (item genérico de esporte)
};
const ORDEM = ["DEF", "MEI", "ATA"];
// O dado existe, mas contraria a posição conhecida do jogador. Conferidos um a um.
const EXCECOES = new Set(["cor15|Gil", "mun06|Rafael", "int06|D'Alessandro", "int10|D'Alessandro"]);
const OPOSTA = { DEF: "ATA", ATA: "DEF" };

function acrescimos(vagas, posicoes) {
  const novas = [], recusadas = [];
  if (vagas.includes("GOL")) return { novas, recusadas };
  const dosDados = new Set(posicoes.flatMap((q) => VAGAS_DE[q] || []));
  for (const v of ORDEM) {
    if (!dosDados.has(v) || vagas.includes(v)) continue;
    // "Defensor" sozinho é genérico demais para pôr um meia na zaga: os dados precisam ter as duas funções.
    const vago = v === "DEF" && !dosDados.has("MEI");
    (vagas.includes(OPOSTA[v]) || vago ? recusadas : novas).push(v);
  }
  return { novas, recusadas };
}

// `novas`: { "<sorteio>|<nome>": ["MEI"] }. Só mexe no sufixo "/XXX" de cada jogador.
function comPosicoes(texto, novas) {
  let sorteio = null;
  return texto.split("\n").map((linha) => {
    sorteio = /\bid: "([a-z0-9]+)"/.exec(linha)?.[1] ?? sorteio;
    return linha.replace(/^(\s*(?:GOL|DEF|MEI|ATA): ")([^"]*)(".*)$/, (_, antes, lista, depois) => antes + lista.split(", ").map((item) => {
      const nome = item.replace(/ \d\d(\+\d)?(\/[A-Z]{3})*$/, "");
      const somar = (novas[`${sorteio}|${nome}`] || []).filter((v) => !item.includes(`/${v}`));
      return item + somar.map((v) => `/${v}`).join("");
    }).join(", ") + depois);
  }).join("\n");
}

function calcular(antes, fatos) {
  const novas = {}, recusadas = {};
  for (const [chave, vagas] of Object.entries(antes)) {
    const r = acrescimos(vagas, fatos[chave]?.posicoes || []);
    if (EXCECOES.has(chave)) r.recusadas.push(...r.novas.splice(0));
    if (r.novas.length) novas[chave] = r.novas;
    if (r.recusadas.length) recusadas[chave] = r.recusadas;
  }
  return { novas, recusadas };
}

function relatorio(antes, { novas, recusadas }) {
  const contagem = {};
  for (const [chave, somar] of Object.entries(novas)) {
    const tipo = `${antes[chave].join("/")} ganha ${somar.join(" e ")}`;
    contagem[tipo] = (contagem[tipo] || 0) + 1;
  }
  const porSorteio = (mapa) => {
    const grupos = {};
    for (const [chave, v] of Object.entries(mapa)) {
      const [s, nome] = chave.split("|");
      (grupos[s] = grupos[s] || []).push(`- ${nome} (${antes[chave].join("/")}): ${v.join(", ")}`);
    }
    return Object.entries(grupos).map(([s, l]) => `### ${s} (${l.length})\n\n${l.join("\n")}`).join("\n\n");
  };
  return `# Posições novas

Gerado por \`posicoes.js\` a partir de \`fatos.json\`, em relação à base anterior (\`vagas-antes.json\`). Posições só são somadas.

Total: ${Object.keys(novas).length} registros ganham posição.

| Acréscimo | Registros |
|---|---|
${Object.entries(contagem).sort((a, b) => b[1] - a[1]).map(([t, n]) => `| ${t} | ${n} |`).join("\n")}

Neymar (\`psg17\` e \`san10\`): a Wikidata só registra nele o item \`Q8025128\` ("wing half", sem rótulo em português). A tabela lê esse item como meia-ala, o que dá \`ATA\` e \`MEI\`. Nada foi acrescentado à mão.

## Não aplicados

${Object.keys(recusadas).length} registros ficaram como estavam: salto entre defesa e ataque, meia que a Wikidata só chama de defensor, ou dado que contraria a posição conhecida.

${porSorteio(recusadas)}

## Acréscimos por sorteio

${porSorteio(novas)}
`;
}

module.exports = { VAGAS_DE, acrescimos, comPosicoes, calcular };

if (require.main === module) {
  const ler = (f) => JSON.parse(fs.readFileSync(path.join(__dirname, f), "utf8"));
  const antes = ler("vagas-antes.json");
  const { fatos } = ler("fatos.json");
  const r = calcular(antes, fatos);
  fs.writeFileSync(path.join(__dirname, "posicoes-novas.md"), relatorio(antes, r));
  if (process.argv.includes("--aplicar")) {
    const dados = path.join(__dirname, "../../dados.js");
    fs.writeFileSync(dados, comPosicoes(fs.readFileSync(dados, "utf8"), r.novas));
  }
  console.log("ganham posição", Object.keys(r.novas).length, "não aplicados", Object.keys(r.recusadas).length);
}
