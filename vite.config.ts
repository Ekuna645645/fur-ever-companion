// @lovable.dev/vite-tanstack-config already includes the following — do NOT add them manually
// or the app will break with duplicate plugins:
//   - tanstackStart, viteReact, tailwindcss, tsConfigPaths, nitro (build-only using cloudflare as a default target),
//     componentTagger (dev-only), VITE_* env injection, @ path alias, React/TanStack dedupe,
//     error logger plugins, and sandbox detection (port/host/strictPort).
// You can pass additional config via defineConfig({ vite: { ... }, etc... }) if needed.
import { defineConfig } from "@lovable.dev/vite-tanstack-config";

export default defineConfig({
  tanstackStart: {
    // Redirect TanStack Start's bundled server entry to src/server.ts (our SSR error wrapper).
    // nitro/vite builds from this
    server: { entry: "server" },
  },

  nitro: {
    // We deploy to Vercel. The wrapper applies `cloudflare-module` as a
    // *default* preset and merges it underneath whatever we pass here, so this
    // wins on a real build and emits .vercel/output (Build Output API v3) —
    // which Vercel picks up with no further configuration.
    //
    // Inside the Lovable sandbox the wrapper force-overrides the preset back to
    // cloudflare-module so its own live preview keeps working. That is expected:
    // this line only takes effect on the Vercel build.
    preset: "vercel",
  },
});
