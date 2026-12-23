import { defineConfig, type Plugin } from 'vite';
import preact from '@preact/preset-vite';
/** `vite build --mode test`: the test version (…/som-joves/test/) starts at src/testMain.tsx: password, then the demo backend. */
const testVersion = (): Plugin => ({
  name: 'test-version',
  transformIndexHtml: { order: 'pre', handler: (h) => h.replace('/src/main.tsx', '/src/testMain.tsx').replace(/<title>.*<\/title>/, '<title>Som joves · proves</title>\n  <meta name="robots" content="noindex" />').replace('content="Som joves"', 'content="SJ proves"') },
});
// __BUILD__: shown on the sound-check page so a report says which deploy the phone is really running
export default defineConfig(({ mode }) => ({ base: './', plugins: [preact(), ...(mode === 'test' ? [testVersion()] : [])], define: { __BUILD__: JSON.stringify(new Date().toISOString().slice(0, 16) + 'Z') } }));
