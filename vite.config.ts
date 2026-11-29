import { configDefaults, defineConfig } from 'vitest/config';

export default defineConfig({
  build: { target: 'esnext' },
  // host: true → o estúdio/preview também abre pelo celular na mesma rede.
  server: { port: 5173, watch: { ignored: ['**/.claude/**', '**/out/**'] } },
  // Não roda os testes das cópias de trabalho dos agentes (.claude/worktrees).
  test: { exclude: [...configDefaults.exclude, '**/.claude/**'] },
});
