const { defineConfig } = require("cypress");

module.exports = defineConfig({
  // O Electron, padrão do Cypress, está obsoleto
  defaultBrowser: "chrome",
  e2e: {
    // Precisa ser "localhost": em 127.0.0.1 o app acessa o Firebase real
    baseUrl: "http://localhost:5173",
    // O Firestore dos emuladores pode demorar a responder; 4s (padrão) já causou falhas falsas
    defaultCommandTimeout: 15000,
  },
  projectId: "kogi6x",
});
