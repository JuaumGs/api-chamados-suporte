# API de Chamados de Suporte Técnico

API REST em **Node.js puro, sem nenhuma dependência**, que simula o núcleo de um sistema de help desk: abertura, triagem por status/prioridade/solicitante, atualização e fechamento de chamados, com persistência em arquivo JSON.

## Como rodar

```bash
npm start          # sobe em http://localhost:3000
npm test           # testes automatizados (node:test)
```

## Rotas

| Método | Rota | Descrição |
|---|---|---|
| GET | `/saude` | Verifica se a API está no ar |
| GET | `/chamados?status=aberto&prioridade=alta` | Lista com filtros |
| POST | `/chamados` | Abre um chamado |
| GET | `/chamados/:id` | Detalha um chamado |
| PATCH | `/chamados/:id` | Atualiza status, prioridade etc. |
| DELETE | `/chamados/:id` | Remove um chamado |

Status possíveis: `aberto`, `em_andamento`, `aguardando_usuario`, `resolvido`, `fechado`.
Prioridades: `baixa`, `media`, `alta`, `critica`.

## Exemplo

```bash
curl -X POST http://localhost:3000/chamados \
  -H "Content-Type: application/json" \
  -d '{"titulo":"Sem internet no setor financeiro","solicitante":"Maria","prioridade":"alta","categoria":"rede"}'
```

## Contexto

Projeto de portfólio que junta minha experiência com suporte técnico e o curso de Node.js/APIs: modela o fluxo real de um chamado, da abertura ao fechamento, com validação de entrada e testes.

**Autor:** João Victor Guedes de Souza — Bacharel em Tecnologia da Informação (UNIVESP), suporte de TI em Osasco/SP.
