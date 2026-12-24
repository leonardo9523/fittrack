// vite.config.js
import { defineConfig } from 'vitest/config'

export default defineConfig({
  server: {
    // O projeto Android guarda uma cópia do build e muda muito ao compilar
    watch: { ignored: ['**/android/**'] }
  },
  test: {
    include: ['tests/unit/**/*.test.js']
  },
  build: {
    rollupOptions: {
      input: {
        main: 'index.html',
        agenda: 'agenda.html',
        cadastro: 'cadastro.html',
        dashboard: 'dashboard.html',
        historico: 'historico.html',
        registrarNovoTreino: 'registrar_novo_treino.html',
        rotinaTreino: 'rotina_treino.html',
        treino: 'treino.html',
        usuario: 'usuario.html'
      }
    }
  }
})