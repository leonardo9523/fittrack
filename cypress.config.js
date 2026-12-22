const { defineConfig } = require("cypress");

module.exports = defineConfig({
  e2e: {
    // Precisa ser "localhost": em 127.0.0.1 o app acessa o Firebase real
    baseUrl: "http://localhost:5173",
    // O Firestore responde devagar através do proxy do Cypress; 4s (padrão) causa falhas falsas
    defaultCommandTimeout: 15000,
    // Evita que o navegador trave por falta de memória em arquivos com muitos testes
    experimentalMemoryManagement: true,
  },
  projectId: "kogi6x",
});
