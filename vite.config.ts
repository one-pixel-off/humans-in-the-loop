import {defineConfig} from 'vite';
import tailwindcss from '@tailwindcss/vite';
export default defineConfig({define:{"process.env.NODE_ENV":JSON.stringify("production")},plugins:[tailwindcss()],build:{outDir:'assets/interactive',emptyOutDir:true,lib:{entry:'src/main.tsx',formats:['es'],fileName:()=> 'interactive.js',cssFileName:'interactive'},rollupOptions:{output:{inlineDynamicImports:true}}}});
