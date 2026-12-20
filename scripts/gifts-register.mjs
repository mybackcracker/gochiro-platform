// Dependency-free fallback for Node 24 when npm downloads are blocked.
// Application production builds still use the repository's normal Next/TypeScript tooling.
import { registerHooks } from 'node:module';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === 'next/dist/compiled/server-only') return { url: 'data:text/javascript,export {};', shortCircuit: true };
    if (specifier.startsWith('.') && context.parentURL?.startsWith('file:')) {
      const url = new URL(specifier, context.parentURL);
      if (!existsSync(fileURLToPath(url)) && existsSync(fileURLToPath(url) + '.ts')) return nextResolve(specifier + '.ts', context);
    }
    return nextResolve(specifier, context);
  },
});
