/* ================================================================
   FRETE REAL DOS CORREIOS (PAC, SEDEX e Mini Envios) PELO MELHOR ENVIO
   Só Correios: não existe retirada pessoal.
   Roda na Vercel (não no navegador), para o token e o CEP de origem
   ficarem escondidos. Configure em Vercel > Settings > Environment Variables:
     ME_TOKEN        token do Melhor Envio (permissão "shipping-calculate")
     ME_CEP_ORIGEM   CEP de onde os pacotes saem (só números)
     ME_EMAIL        e-mail da conta do Melhor Envio (exigido pela API)
   O site chama: /api/frete?cep=01310100&n=2   (n = quantidade de discos)
   ================================================================ */

// Pacote: estojo de DVD/Blu-ray (19 x 13,5 x 1,4 cm, ~110 g) em envelope com plástico-bolha
function pacote(n) {
  return {
    width: 16,                                    // cm
    length: 22,                                   // cm
    height: Math.max(2, Math.ceil(1 + 1.6 * n)),  // cm (Correios: mínimo 2 cm)
    weight: Math.round((0.06 + 0.11 * n) * 1000) / 1000, // kg
  };
}

module.exports = async (req, res) => {
  const cep = String(req.query.cep || "").replace(/\D/g, "");
  const n = Math.min(Math.max(parseInt(req.query.n, 10) || 1, 1), 20);
  const { ME_TOKEN, ME_CEP_ORIGEM, ME_EMAIL, ME_SANDBOX } = process.env;

  if (cep.length !== 8) return res.status(400).json({ erro: "cep-invalido" });
  if (!ME_TOKEN || !ME_CEP_ORIGEM) return res.status(503).json({ erro: "frete-nao-configurado" });

  const base = ME_SANDBOX ? "https://sandbox.melhorenvio.com.br" : "https://melhorenvio.com.br";
  try {
    const r = await fetch(`${base}/api/v2/me/shipment/calculate`, {
      method: "POST",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
        Authorization: `Bearer ${ME_TOKEN}`,
        "User-Agent": `Segunda Sessao (${ME_EMAIL || "contato"})`,
      },
      body: JSON.stringify({
        from: { postal_code: String(ME_CEP_ORIGEM).replace(/\D/g, "") },
        to: { postal_code: cep },
        package: pacote(n),
        options: { receipt: false, own_hand: false },
        services: "1,2,17", // Correios: 1 = PAC, 2 = SEDEX, 17 = Mini Envios (só aparece quando o pacote cabe)
      }),
    });
    if (!r.ok) return res.status(502).json({ erro: "melhor-envio-" + r.status });
    const lista = await r.json();
    const opcoes = (Array.isArray(lista) ? lista : [])
      .filter(s => !s.error && (s.custom_price || s.price))
      .map(s => {
        const tipo = /sedex/i.test(s.name) ? "SEDEX" : /mini/i.test(s.name) ? "MINI" : "PAC";
        return {
        tipo,
        nome: tipo === "MINI" ? "Correios Mini Envios" : `Correios ${tipo}`,
        valor: Math.round(parseFloat(s.custom_price || s.price) * 100) / 100,
        dias: s.custom_delivery_time || s.delivery_time || null,
      }; })
      .sort((a, b) => a.valor - b.valor);
    if (!opcoes.length) return res.status(422).json({ erro: "sem-servico-para-este-cep" });
    res.setHeader("Cache-Control", "s-maxage=21600, stale-while-revalidate=86400");
    return res.status(200).json({ opcoes });
  } catch (e) {
    return res.status(502).json({ erro: "falha-na-consulta" });
  }
};
