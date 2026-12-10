import mongoose from "mongoose";

// Histórico de mensagens de cada conversa (entrada e saída).
const MensagemSchema = new mongoose.Schema({
  telefone: { type: String, required: true, trim: true },

  direcao: { type: String, enum: ["entrada", "saida"], required: true },
  // cliente = veio da cliente; bot = o robô respondeu; marina = respondeu pelo painel
  autor: { type: String, enum: ["cliente", "bot", "marina"], required: true },

  texto: { type: String, default: "" },
  tipo: { type: String, default: "text" }, // text, interactive, audio, image...

  messageId: { type: String, default: "" },
  em: { type: Date, default: Date.now }
});

MensagemSchema.index({ telefone: 1, em: -1 });
MensagemSchema.index({ em: 1 }, { expireAfterSeconds: 60 * 60 * 24 * 180 }); // 180 dias

// O terceiro argumento fixa o nome da coleção (senão o Mongoose criaria "mensagems").
export default mongoose.model("Mensagem", MensagemSchema, "mensagens");
