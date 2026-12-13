import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');
const distDir = path.join(rootDir, 'dist');
const outDir = path.join(rootDir, 'desktop-bundle');
const outFile = path.join(outDir, 'LitDesktop_UI.html');

function main() {
  const indexHtmlPath = path.join(distDir, 'index.html');
  if (!fs.existsSync(indexHtmlPath)) {
    throw new Error('dist/index.html not found. Run vite build first.');
  }

  let html = fs.readFileSync(indexHtmlPath, 'utf8');

  // Inline SVG icon as data URL so offline Edge --app mode shows the orange-circle lit-joint icon cleanly
  const svgIconPath = path.join(rootDir, 'public', 'litdesktop-icon.svg');
  if (fs.existsSync(svgIconPath)) {
    const svgB64 = fs.readFileSync(svgIconPath).toString('base64');
    const dataUrl = `data:image/svg+xml;base64,${svgB64}`;
    html = html.replace(/href="\/litdesktop-icon\.svg"/g, `href="${dataUrl}"`);
  }

  // Inline built stylesheets cleanly
  html = html.replace(
    /<link\s+[^>]*rel="stylesheet"[^>]*href="([^"]+)"[^>]*>/gi,
    (fullTag, hrefPath: string) => {
      const cleanRel = hrefPath.replace(/^\//, '');
      const assetPath = path.join(distDir, cleanRel);
      if (!fs.existsSync(assetPath)) return fullTag;
      const css = fs.readFileSync(assetPath, 'utf8').replace(/<\/style>/gi, '<\\/style>');
      return `<style>${css}</style>`;
    }
  );

  // Inline any image assets referenced inside JS bundles so offline LitDesktop_UI.html has zero broken paths
  const assetsDir = path.join(distDir, 'assets');
  const assetDataUriMap = new Map<string, string>();
  if (fs.existsSync(assetsDir)) {
    const mimeByExt: Record<string, string> = {
      '.jpg': 'image/jpeg',
      '.jpeg': 'image/jpeg',
      '.png': 'image/png',
      '.webp': 'image/webp',
      '.svg': 'image/svg+xml',
    };
    for (const fileName of fs.readdirSync(assetsDir)) {
      const ext = path.extname(fileName).toLowerCase();
      const mime = mimeByExt[ext];
      if (!mime) continue;
      const b64 = fs.readFileSync(path.join(assetsDir, fileName)).toString('base64');
      assetDataUriMap.set(`/assets/${fileName}`, `data:${mime};base64,${b64}`);
    }
  }

  // Inline ES module script safely using UTF-8 Base64 -> Blob import (100% immune to </script> sequences)
  html = html.replace(
    /<script\s+type="module"[^>]*src="([^"]+)"[^>]*><\/script>/gi,
    (fullTag, srcPath: string) => {
      const cleanRel = srcPath.replace(/^\//, '');
      const assetPath = path.join(distDir, cleanRel);
      if (!fs.existsSync(assetPath)) return fullTag;
      let jsText = fs.readFileSync(assetPath, 'utf8');
      for (const [assetUrl, dataUri] of assetDataUriMap.entries()) {
        if (jsText.includes(assetUrl)) {
          jsText = jsText.split(assetUrl).join(dataUri);
        }
      }
      const jsB64 = Buffer.from(jsText, 'utf8').toString('base64');
      return `<script type="module">
(function(){
  const raw = atob("${jsB64}");
  const bytes = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
  const blob = new Blob([bytes], { type: "text/javascript" });
  const url = URL.createObjectURL(blob);
  import(url).finally(() => setTimeout(() => URL.revokeObjectURL(url), 5000));
})();
</script>`;
    }
  );

  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(outFile, html, 'utf8');
  console.log(`Built standalone offline Desktop UI bundle: ${outFile} (${(html.length / 1024).toFixed(1)} KB)`);
}

main();
