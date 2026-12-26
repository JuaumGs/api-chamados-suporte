// API REST de chamados de suporte técnico — Node.js puro, sem dependências.
// Rotas: GET/POST /chamados, GET/PATCH/DELETE /chamados/:id, GET /saude, GET /estatisticas
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");

const ARQUIVO = process.env.CHAMADOS_DB || path.join(__dirname, "chamados.json");
const STATUS = ["aberto", "em_andamento", "aguardando_usuario", "resolvido", "fechado"];
const PRIORIDADES = ["baixa", "media", "alta", "critica"];
const PESO_PRIORIDADE = { critica: 0, alta: 1, media: 2, baixa: 3 };
const ORDENACOES = ["prioridade", "recentes", "antigos"];

// Busca tolerante a acento e caixa: "conexao" encontra "conexão".
function normalizar(texto) {
  return String(texto ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
}

function inteiroPositivo(valor, nome, erros) {
  if (valor === null) return null;
  const numero = Number(valor);
  if (!Number.isInteger(numero) || numero < 1) { erros.push(`${nome} deve ser um inteiro positivo`); return null; }
  return numero;
}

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

// Resumo da fila para um painel: totais por status/prioridade/categoria,
// quantos seguem abertos (não resolvidos/fechados), críticos abertos e o
// chamado aberto mais antigo — o que um supervisor olha primeiro.
function estatisticas(chamados) {
  const contar = (campo, valores) => Object.fromEntries(
    valores.map((v) => [v, chamados.filter((c) => c[campo] === v).length]));
  const abertos = chamados.filter((c) => !["resolvido", "fechado"].includes(c.status));
  const categorias = {};
  for (const c of chamados) categorias[c.categoria || "geral"] = (categorias[c.categoria || "geral"] || 0) + 1;
  const maisAntigo = [...abertos].sort((a, b) =>
    String(a.criado_em).localeCompare(String(b.criado_em)) || a.id - b.id)[0];
  return {
    total: chamados.length,
    abertos: abertos.length,
    criticos_abertos: abertos.filter((c) => c.prioridade === "critica").length,
    por_status: contar("status", STATUS),
    por_prioridade: contar("prioridade", PRIORIDADES),
    por_categoria: categorias,
    mais_antigo_aberto: maisAntigo
      ? { id: maisAntigo.id, titulo: maisAntigo.titulo, prioridade: maisAntigo.prioridade, criado_em: maisAntigo.criado_em }
      : null,
  };
}

function criarServidor() {
  return http.createServer(async (req, res) => {
    const url = new URL(req.url, "http://localhost");
    const partes = url.pathname.split("/").filter(Boolean);
    try {
      if (url.pathname === "/saude") return responder(res, 200, { ok: true, servico: "api-chamados-suporte" });
      if (url.pathname === "/estatisticas") {
        if (req.method !== "GET") return responder(res, 405, { erro: "método não permitido" });
        return responder(res, 200, estatisticas(carregar()));
      }
      if (partes[0] !== "chamados") return responder(res, 404, { erro: "rota não encontrada" });
      const chamados = carregar();

      if (req.method === "GET" && partes.length === 1) {
        const erros = [];
        const ordenar = url.searchParams.get("ordenar");
        if (ordenar && !ORDENACOES.includes(ordenar)) erros.push(`ordenar deve ser: ${ORDENACOES.join(", ")}`);
        const pagina = inteiroPositivo(url.searchParams.get("pagina"), "pagina", erros) ?? 1;
        const limitePedido = inteiroPositivo(url.searchParams.get("limite"), "limite", erros);
        if (limitePedido !== null && limitePedido > 100) erros.push("limite deve ser no máximo 100");
        if (erros.length) return responder(res, 400, { erros });

        let lista = [...chamados];
        for (const campo of ["status", "prioridade", "solicitante"]) {
          if (url.searchParams.get(campo)) lista = lista.filter((c) => c[campo] === url.searchParams.get(campo));
        }
        const busca = normalizar(url.searchParams.get("busca"));
        if (busca) {
          lista = lista.filter((c) => [c.titulo, c.descricao, c.solicitante, c.categoria]
            .some((campo) => normalizar(campo).includes(busca)));
        }
        if (ordenar === "prioridade") {
          lista.sort((a, b) => (PESO_PRIORIDADE[a.prioridade] ?? 99) - (PESO_PRIORIDADE[b.prioridade] ?? 99)
            || String(a.criado_em).localeCompare(String(b.criado_em)));
        } else if (ordenar === "recentes") {
          lista.sort((a, b) => String(b.criado_em).localeCompare(String(a.criado_em)) || b.id - a.id);
        } else if (ordenar === "antigos") {
          lista.sort((a, b) => String(a.criado_em).localeCompare(String(b.criado_em)) || a.id - b.id);
        }

        const total = lista.length;
        const limite = limitePedido ?? total;
        const inicio = (pagina - 1) * limite;
        return responder(res, 200, {
          total,
          pagina,
          limite,
          total_paginas: limite ? Math.ceil(total / limite) : 0,
          chamados: limite ? lista.slice(inicio, inicio + limite) : [],
        });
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
module.exports = { criarServidor, validar, normalizar, estatisticas, STATUS, PRIORIDADES, ORDENACOES };
