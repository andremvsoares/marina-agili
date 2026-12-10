// Caixa de entrada: conversas do WhatsApp no painel.
//
// Marina lê o histórico e pode responder por aqui. Ao responder, o bot é
// pausado automaticamente (mesmo comportamento de quando ela responde pelo app).

import express from "express";
import { autenticar } from "./admin.js";
import { listarConversas, listarMensagens, marcarLidas, registrarSaida } from "../services/conversas.js";
import { enviarTexto, botConfigurado } from "../services/whatsapp.js";
import { pausarBot } from "../services/sessao.js";
import Cliente from "../models/Cliente.js";

const router = express.Router();

// ---------- lista ----------
router.get("/", autenticar, async (req, res) => {
  try {
    const conversas = await listarConversas();
    res.json({
      conversas,
      total: conversas.length,
      naoLidas: conversas.reduce((s, c) => s + (c.naoLidas || 0), 0)
    });
  } catch (err) {
    res.status(500).json({ erro: err.message });
  }
});

// ---------- mensagens de uma conversa ----------
router.get("/:telefone", autenticar, async (req, res) => {
  try {
    const telefone = String(req.params.telefone).replace(/\D/g, "");

    const [mensagens, cliente] = await Promise.all([
      listarMensagens(telefone),
      Cliente.findOne({ whatsapp: telefone }).select("nome whatsapp").lean()
    ]);

    await marcarLidas(telefone);

    res.json({
      telefone,
      nome: cliente?.nome || "",
      mensagens
    });
  } catch (err) {
    res.status(500).json({ erro: err.message });
  }
});

// ---------- responder ----------
router.post("/:telefone/mensagem", autenticar, async (req, res) => {
  try {
    const telefone = String(req.params.telefone).replace(/\D/g, "");
    const texto = String(req.body.texto || "").trim().slice(0, 1000);

    if (!texto) return res.status(400).json({ erro: "Escreva uma mensagem" });

    const resultado = await enviarTexto(telefone, texto, "marina");

    if (!resultado.ok) {
      if (resultado.simulado) {
        await registrarSaida({ telefone, texto, autor: "marina" });
        return res.json({ ok: true, simulado: true });
      }
      return res.status(502).json({
        erro: "O WhatsApp recusou o envio",
        detalhe: resultado.detalhe,
        status: resultado.status,
        botConfigurado: botConfigurado()
      });
    }

    // Marina assumiu: o bot fica quieto nesta conversa.
    await pausarBot(telefone, 12);

    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ erro: err.message });
  }
});

export default router;
