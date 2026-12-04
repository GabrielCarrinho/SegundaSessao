/* ================================================================
   CONFIGURAÇÃO DA LOJA
   Este é o arquivo para mexer no dia a dia: WhatsApp, Pix, planilha,
   descontos, cupons e frete. Mude só o que está entre aspas e os números,
   sem apagar vírgulas, chaves { } ou aspas.
   ================================================================ */
const CONFIG = {
  nome: "Segunda Sessão",
  banner: "",          // ex.: "img/banner.jpg" (1600 x 600). Vazio = banner padrão.
  whatsapp: "5512991636741",
  whatsappTexto: "(12) 99163-6741",
  planilhaCSV: "",     // link "Publicar na Web" da planilha, em CSV
  pastaFotos: "fotos/",
  porPagina: 12,
  postagem: "em até 2 dias úteis após o pagamento",

  pix: {
    chave: "+5512991636741",                    // chave Pix. Celular SEMPRE com +55 e DDD (+5512991636741); CPF só números; e-mail; ou chave aleatória
    nome: "Maria do Carmo Faria de Souza",                     // nome do titular da conta, como aparece no banco
    cidade: "SAO JOSE CAMPOS",    // até 15 letras, sem acento
  },

  /* Política de privacidade (página "Privacidade"). Preencha antes de publicar.
     Campo vazio aparece destacado em amarelo na página, para você lembrar de preencher. */
  privacidade: {
    controlador: "Gabriel Carrinho Faria de Souza",// nome de quem vende e responde pelos dados (pessoa física ou empresa)
    documento: "534.783.778-03",// CPF ou CNPJ. Opcional: vazio = a linha não aparece na página
    email: "gabriel.carrinho0@gmail.com",// e-mail para pedidos sobre dados pessoais
    encarregado: "",// nome do encarregado (DPO), se houver. Vazio = o próprio controlador atende
    emailEncarregado: "",// e-mail do encarregado (DPO), se houver
    atualizada: "03 de dezembro de 2026",
    // Ferramentas de análise ou publicidade ativas no site. Hoje: nenhuma.
    // Ex.: { nome: "Google Analytics", finalidade: "contar visitas e páginas mais vistas", link: "https://policies.google.com/privacy" }
    ferramentas: [],
  },

  descontos: {
    progressivo: [ { minimo: 3, pct: 10 }, { minimo: 5, pct: 15 } ],   // por quantidade de filmes
    cupons: {                                                         // não se somam ao progressivo: vale o maior
      "PRIMEIRASESSAO": { pct: 10 },
      "CINEFILO":       { valor: 15, minimo: 80 },
    },
  },

  /* Frete: calculado na hora pelo Melhor Envio, com o preço real dos Correios (PAC e SEDEX).
     O token e o CEP de origem ficam na Vercel (Settings > Environment Variables), não aqui.
     Se o cálculo falhar, o site oferece "frete a combinar pelo WhatsApp", sem valor inventado. */
  frete: {
    api: "/api/frete",
    gratisAcima: null,            // ex.: 150 = frete grátis a partir de R$ 150 (null = desligado)
  },
};
