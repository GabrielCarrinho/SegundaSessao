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
    chave: "12991636741",                    // chave Pix de quem recebe: CPF, e-mail, celular (+5512...) ou aleatória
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

  /* Frete: valores de REFERÊNCIA para 1 disco. Ajuste depois de cotar no Melhor Envio. */
  frete: {
    retirada: true,               // permite retirar em São José dos Campos sem frete
    porDiscoExtra: 2,             // acréscimo por disco a partir do segundo
    gratisAcima: null,            // ex.: 150 = frete grátis a partir de R$ 150 (null = desligado)
    tabela: {
      SP:         { PAC: 22, SEDEX: 30 },
      SULSUDESTE: { PAC: 28, SEDEX: 45 },
      DEMAIS:     { PAC: 38, SEDEX: 70 },
    },
    prazos: {                     // dias úteis após a postagem (estimativa)
      SP:         { PAC: "3 a 5", SEDEX: "1 a 2" },
      SULSUDESTE: { PAC: "5 a 8", SEDEX: "2 a 4" },
      DEMAIS:     { PAC: "7 a 12", SEDEX: "3 a 6" },
    },
  },
};
