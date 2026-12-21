// API REST de chamados de suporte técnico — Node.js puro, sem dependências.
// Rotas: GET/POST /chamados, GET/PATCH/DELETE /chamados/:id, GET /saude
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");

const ARQUIVO = process.env.CHAMADOS_DB || path.join(__dirname, "chamados.json");
const STATUS = ["aberto", "em_andamento", "aguardando_usuario", "resolvido", "fechado"];
const PRIORIDADES = ["baixa", "media", "alta", "critica"];

function carregar() {
  try { return JSON.parse(fs.readFileSync(ARQUIVO, "utf8")); } catch { return []; }
}
function salvar(chamados) { fs.writeFileSync(ARQUIVO, JSON.stringify(chamados, null, 2)); }

function responder(res, codigo, corpo) {
  res.writeHead(codigo, { "Content-Type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(corpo));
}

function lerCorpo(req) {
  return new Promise((resolve, reject) => {
    let dados = "";
    req.on("data", (c) => { dados += c; if (dados.length > 1e6) req.destroy(); });
    req.on("end", () => { try { resolve(dados ? JSON.parse(dados) : {}); } catch { reject(new Error("JSON inválido")); } });
  });
}

function validar(dados, parcial = false) {
  const erros = [];
  if (!parcial || dados.titulo !== undefined) {
    if (!dados.titulo || String(dados.titulo).trim().length < 3) erros.push("titulo é obrigatório (mín. 3 caracteres)");
  }
  if (!parcial || dados.solicitante !== undefined) {
    if (!dados.solicitante) erros.push("solicitante é obrigatório");
  }
  if (dados.prioridade !== undefined && !PRIORIDADES.includes(dados.prioridade)) erros.push(`prioridade deve ser: ${PRIORIDADES.join(", ")}`);
  if (dados.status !== undefined && !STATUS.includes(dados.status)) erros.push(`status deve ser: ${STATUS.join(", ")}`);
  return erros;
}

function criarServidor() {
  return http.createServer(async (req, res) => {
    const url = new URL(req.url, "http://localhost");
    const partes = url.pathname.split("/").filter(Boolean);
    try {
      if (url.pathname === "/saude") return responder(res, 200, { ok: true, servico: "api-chamados-suporte" });
      if (partes[0] !== "chamados") return responder(res, 404, { erro: "rota não encontrada" });
      const chamados = carregar();

      if (req.method === "GET" && partes.length === 1) {
        let lista = chamados;
        for (const campo of ["status", "prioridade", "solicitante"]) {
          if (url.searchParams.get(campo)) lista = lista.filter((c) => c[campo] === url.searchParams.get(campo));
        }
        return responder(res, 200, { total: lista.length, chamados: lista });
      }
      if (req.method === "POST" && partes.length === 1) {
        const dados = await lerCorpo(req);
        const erros = validar(dados);
        if (erros.length) return responder(res, 400, { erros });
        const agora = new Date().toISOString();
        const chamado = {
          id: chamados.reduce((m, c) => Math.max(m, c.id), 0) + 1,
          titulo: String(dados.titulo).trim(),
          descricao: dados.descricao || "",
          solicitante: dados.solicitante,
          categoria: dados.categoria || "geral",
          prioridade: dados.prioridade || "media",
          status: "aberto",
          criado_em: agora, atualizado_em: agora,
        };
        chamados.push(chamado); salvar(chamados);
        return responder(res, 201, chamado);
      }
      const id = Number(partes[1]);
      const indice = chamados.findIndex((c) => c.id === id);
      if (indice === -1) return responder(res, 404, { erro: "chamado não encontrado" });
      if (req.method === "GET") return responder(res, 200, chamados[indice]);
      if (req.method === "PATCH") {
        const dados = await lerCorpo(req);
        const erros = validar(dados, true);
        if (erros.length) return responder(res, 400, { erros });
        Object.assign(chamados[indice], dados, { id, atualizado_em: new Date().toISOString() });
        salvar(chamados);
        return responder(res, 200, chamados[indice]);
      }
      if (req.method === "DELETE") {
        const [removido] = chamados.splice(indice, 1); salvar(chamados);
        return responder(res, 200, { removido: removido.id });
      }
      return responder(res, 405, { erro: "método não permitido" });
    } catch (erro) {
      return responder(res, 400, { erro: erro.message });
    }
  });
}

if (require.main === module) {
  const porta = process.env.PORT || 3000;
  criarServidor().listen(porta, () => console.log(`API de chamados em http://localhost:${porta}`));
}
module.exports = { criarServidor, validar, STATUS, PRIORIDADES };
