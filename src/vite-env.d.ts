/// <reference types="vite/client" />

declare module 'pdfjs-dist/build/pdf.worker.mjs?url' {
  const src: string;
  export default src;
}

declare const __APP_VERSION__: string;
declare const __BUILD_DATE__: string;
