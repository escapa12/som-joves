import { defineConfig } from 'vite';
import preact from '@preact/preset-vite';
// __BUILD__: shown on the sound-check page so a report says which deploy the phone is really running
export default defineConfig({ base: './', plugins: [preact()], define: { __BUILD__: JSON.stringify(new Date().toISOString().slice(0, 16) + 'Z') } });
