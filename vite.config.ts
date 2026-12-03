import { defineConfig } from 'vitest/config';

export default defineConfig({
  // 상대 경로로 빌드해 dist/index.html을 파일로 열어도(또는 하위 경로에 올려도) 동작하게 한다.
  base: './',
  test: {
    include: ['src/**/*.test.ts'],
    environment: 'node',
  },
});
