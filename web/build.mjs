import * as esbuild from "esbuild";
import { copyFile, mkdir } from "node:fs/promises";

await mkdir("vendor", { recursive: true });
await copyFile("node_modules/fluxa-webcp/dist/index.esm.js", "vendor/fluxa-webcp.js");

await esbuild.build({
    entryPoints: ["src/monaco-entry.js"],
    bundle: true,
    format: "esm",
    outfile: "vendor/monaco.js",
    loader: {
        ".ttf": "file",
        ".css": "css",
    },
    assetNames: "assets/[name]",
    logLevel: "info",
});

await esbuild.build({
    entryPoints: ["node_modules/monaco-editor/esm/vs/editor/editor.worker.js"],
    bundle: true,
    format: "esm",
    outfile: "vendor/editor.worker.js",
    logLevel: "info",
});
