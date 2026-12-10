// Caixa de entrada: histórico das conversas do WhatsApp.
//
// Este módulo NÃO envia mensagens (para não criar import circular com
// services/whatsapp.js). Quem envia é a rota, que chama enviarTexto e depois
// registra a saída aqui.

import Mensagem from "../models/Mensagem.js";
import Conversa from "../models/Conversa.js";
import Cliente from "../models/Cliente.js";

const simulado = () => process.env.BOT_DRY_RUN === "1";

export async function registrarEntrada({ telefone, texto, tipo = "text", messageId = "" }) {
  if (simulado()) return;

  await Mensagem.create({
    telefone,
    direcao: "entrada",
    autor: "cliente",
    texto: String(texto || "").slice(0, 4000),
    tipo,
    messageId
  });

  await Conversa.findOneAndUpdate(
    { telefone },
    { $inc: { naoLidas: 1 }, $set: { atualizadoEm: new Date() } },
    { upsert: true }
  );
}

export async function registrarSaida({ telefone, texto, autor = "bot", tipo = "text" }) {
  if (simulado()) return;

  await Mensagem.create({
    telefone,
    direcao: "saida",
    autor,
    texto: String(texto || "").slice(0, 4000),
    tipo
  });

  await Conversa.findOneAndUpdate(
    { telefone },
    { $set: { atualizadoEm: new Date() } },
    { upsert: true }
  );
}

export async function listarMensagens(telefone, limite = 100) {
  if (simulado()) return [];

  const mensagens = await Mensagem.find({ telefone })
    .sort({ em: -1 })
    .limit(limite)
    .lean();

  return mensagens.reverse();
}

export async function marcarLidas(telefone) {
  if (simulado()) return;
  await Conversa.updateOne({ telefone }, { $set: { naoLidas: 0 } });
}

// Lista para a caixa de entrada: última mensagem, não lidas e nome da cliente.
export async function listarConversas() {
  if (simulado()) return [];

  const conversas = await Conversa.find({}).sort({ atualizadoEm: -1 }).limit(100).lean();
  const telefones = conversas.map((c) => c.telefone);
  if (!telefones.length) return [];

  const clientes = await Cliente.find({ whatsapp: { $in: telefones } })
    .select("whatsapp nome")
    .lean();
  const nomes = new Map(clientes.map((c) => [c.whatsapp, c.nome]));

  const ultimas = await Mensagem.aggregate([
    { $match: { telefone: { $in: telefones } } },
    { $sort: { em: -1 } },
    {
      $group: {
        _id: "$telefone",
        texto: { $first: "$texto" },
        autor: { $first: "$autor" },
        em: { $first: "$em" },
        tipo: { $first: "$tipo" }
      }
    }
  ]);

  const resumo = new Map(ultimas.map((u) => [u._id, u]));

  return conversas
    .map((c) => {
      const u = resumo.get(c.telefone) || {};
      return {
        telefone: c.telefone,
        nome: nomes.get(c.telefone) || "",
        estado: c.estado,
        pausadaAte: c.pausadaAte,
        naoLidas: c.naoLidas || 0,
        atualizadoEm: c.atualizadoEm,
        ultima: {
          texto: u.texto || "",
          autor: u.autor || "",
          tipo: u.tipo || "",
          em: u.em || null
        }
      };
    })
    .filter((c) => c.ultima.texto || c.naoLidas > 0);
}
