import { defineConfig } from "tsup";

export default defineConfig({
  entry: ["src/server.ts", "src/vercel.ts"],
  format: ["esm", "cjs"],
  target: "esnext",
  noExternal: ["jsonwebtoken"],
  outDir: "dist",
  clean: true,
  bundle: true,
  splitting: false,
  sourcemap: true,
  // Add this banner to shim require() for CJS dependencies
  esbuildOptions(options, context) {
    if (context.format === "esm") {
      options.banner = {
        js: `
          import { createRequire } from 'module';
          const require = createRequire(import.meta.url);
        `,
      };
    }
  },
});
