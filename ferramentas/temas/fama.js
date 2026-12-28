// Gera conhecidos.js (nível de conhecimento das Maletas): visitas de 60 dias de cada jogador na Wikipédia em português (CC0).
// Rode depois de gerar.js. O jogo não carrega nada desta pasta. Uso: BRUTO=/alguma/pasta node ferramentas/temas/fama.js
const fs = require("node:fs"), path = require("node:path"), F = require("./fontes.js"), ALVO = path.join(__dirname, "../../conhecidos.js");
const escrever = (o) => fs.writeFileSync(ALVO, `// O quanto cada jogador das maletas é conhecido: visitas de 60 dias na Wikipédia em português (CC0). Para refazer, veja ferramentas/temas/LEIA.md.
const CONHECIDOS = {
${Object.entries(o).map(([s, l]) => `  ${s}: ${JSON.stringify(l.sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).map((x) => x.join(" ")).join(", "))},`).join("\n")}
};

if (typeof module !== "undefined") module.exports = { CONHECIDOS };
`);

async function gerar() {
  if (!fs.existsSync(ALVO)) escrever({});
  const { temas } = require("../../maletas.js"), gente = new Map([...temas.values()].flatMap((t) => t.gente.map((x) => [`${x.s}|${x.n}`, x])));
  const ids = [...new Set([...gente.values()].map((x) => F.itemDe(x.j)).filter(Boolean))].sort(), v = await F.visitas(ids), por = {};
  for (const x of [...gente.values()].sort((a, b) => (a.s < b.s ? -1 : a.s > b.s ? 1 : 0))) (por[x.s] ||= []).push([x.n, v[F.itemDe(x.j)] || 0]);
  escrever(por);
  console.log("pronto:", gente.size, "entradas,", ids.length, "pessoas, sem visita nenhuma:", ids.filter((q) => !v[q]).length);
}
gerar().catch((e) => { console.error(e.message); process.exitCode = 1; });
