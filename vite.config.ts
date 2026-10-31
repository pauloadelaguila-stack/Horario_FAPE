import { resolve } from 'node:path';
import { defineConfig } from 'vitest/config';

// Build en modo librería: un solo archivo JS autocontenido (Lit + ExcelJS +
// toda la lógica de negocio adentro), pensado para copiarse tal cual a los
// assets estáticos de la app host (PHP, sin build de JS propio ni npm).
// Ver README.md "Cómo se entrega a producción".
export default defineConfig({
  // El dev server sirve dev/index.html (harness para probar el componente
  // solo, sin la app host). "outDir" se deja absoluto para que el build
  // siga cayendo en <repo>/dist sin importar este "root". Bajo vitest NO
  // se cambia el root (si no, no encuentra los tests en /test).
  root: process.env.VITEST ? undefined : resolve(__dirname, 'dev'),
  build: {
    lib: {
      entry: resolve(__dirname, 'src/components/horarios-fape.ts'),
      name: 'HorariosFape',
      fileName: () => 'horarios-fape.js',
      formats: ['es'],
    },
    cssCodeSplit: false,
    rollupOptions: {
      output: {
        inlineDynamicImports: true,
      },
    },
    outDir: resolve(__dirname, 'dist'),
    // false: no borrar los .d.ts que genera "tsc --emitDeclarationOnly"
    // en el paso anterior del script "build" (ver package.json).
    emptyOutDir: false,
  },
  test: {
    environment: 'happy-dom',
    globals: false,
  },
});
