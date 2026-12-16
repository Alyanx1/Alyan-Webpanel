const fs = require("node:fs");
const path = require("node:path");
const JavaScriptObfuscator = require("javascript-obfuscator");

const [, , srcDir, outDir] = process.argv;
if (!srcDir || !outDir) {
  console.error("Usage: node obfuscate_ui.cjs <src_static_dir> <out_static_dir>");
  process.exit(1);
}

fs.mkdirSync(outDir, { recursive: true });

const obfOpts = {
  compact: true,
  controlFlowFlattening: true,
  controlFlowFlatteningThreshold: 0.55,
  deadCodeInjection: true,
  deadCodeInjectionThreshold: 0.25,
  debugProtection: false,
  disableConsoleOutput: false,
  identifierNamesGenerator: "hexadecimal",
  log: false,
  numbersToExpressions: true,
  renameGlobals: false,
  selfDefending: false,
  simplify: true,
  splitStrings: true,
  splitStringsChunkLength: 8,
  stringArray: true,
  stringArrayCallsTransform: true,
  stringArrayEncoding: ["rc4"],
  stringArrayIndexShift: true,
  stringArrayRotate: true,
  stringArrayShuffle: true,
  stringArrayWrappersCount: 2,
  stringArrayWrappersChainedCalls: true,
  stringArrayWrappersType: "function",
  stringArrayThreshold: 0.85,
  transformObjectKeys: true,
  unicodeEscapeSequence: false,
};

function minifyCss(css) {
  return css
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/\s+/g, " ")
    .replace(/\s*([{:;,}])\s*/g, "$1")
    .replace(/;}/g, "}")
    .trim();
}

function minifyHtmlShell(html) {
  return html
    .replace(/<!--(?!\[if)[\s\S]*?-->/g, "")
    .replace(/>\s+</g, "><")
    .trim();
}

const appJsSrc = fs.readFileSync(path.join(srcDir, "app.js"), "utf8");
const obfAppJs = JavaScriptObfuscator.obfuscate(appJsSrc, obfOpts).getObfuscatedCode();
fs.writeFileSync(path.join(outDir, "app.js"), obfAppJs, "utf8");
console.log(`Obfuscated app.js: ${appJsSrc.length} -> ${obfAppJs.length} bytes`);

const appCssSrc = fs.readFileSync(path.join(srcDir, "app.css"), "utf8");
fs.writeFileSync(path.join(outDir, "app.css"), minifyCss(appCssSrc), "utf8");

const idxSrc = fs.readFileSync(path.join(srcDir, "index.html"), "utf8");
fs.writeFileSync(path.join(outDir, "index.html"), minifyHtmlShell(idxSrc), "utf8");

const subPath = path.join(srcDir, "sub.html");
if (fs.existsSync(subPath)) {
  let subSrc = fs.readFileSync(subPath, "utf8");
  subSrc = subSrc.replace(/<style>([\s\S]*?)<\/style>/i, (_, css) => `<style>${minifyCss(css)}</style>`);
  subSrc = subSrc.replace(/<script>([\s\S]*?)<\/script>/i, (_, js) => {
    const obfSub = JavaScriptObfuscator.obfuscate(js, obfOpts).getObfuscatedCode();
    return `<script>${obfSub}</script>`;
  });
  fs.writeFileSync(path.join(outDir, "sub.html"), minifyHtmlShell(subSrc), "utf8");
  console.log("Obfuscated & minified sub.html");
}
