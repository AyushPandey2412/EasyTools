import hljs from "highlight.js/lib/core";
import typescript from "highlight.js/lib/languages/typescript";
import javascript from "highlight.js/lib/languages/javascript";
import python from "highlight.js/lib/languages/python";
import sql from "highlight.js/lib/languages/sql";
import json from "highlight.js/lib/languages/json";
import yaml from "highlight.js/lib/languages/yaml";
import xml from "highlight.js/lib/languages/xml";
import css from "highlight.js/lib/languages/css";
import bash from "highlight.js/lib/languages/bash";
import java from "highlight.js/lib/languages/java";
import go from "highlight.js/lib/languages/go";
import rust from "highlight.js/lib/languages/rust";
import php from "highlight.js/lib/languages/php";
import c from "highlight.js/lib/languages/c";
import cpp from "highlight.js/lib/languages/cpp";
import csharp from "highlight.js/lib/languages/csharp";
import ruby from "highlight.js/lib/languages/ruby";
import markdown from "highlight.js/lib/languages/markdown";
import dockerfile from "highlight.js/lib/languages/dockerfile";
import plaintext from "highlight.js/lib/languages/plaintext";

hljs.registerLanguage("typescript", typescript);
hljs.registerLanguage("javascript", javascript);
hljs.registerLanguage("python", python);
hljs.registerLanguage("sql", sql);
hljs.registerLanguage("json", json);
hljs.registerLanguage("yaml", yaml);
hljs.registerLanguage("html", xml);
hljs.registerLanguage("xml", xml);
hljs.registerLanguage("css", css);
hljs.registerLanguage("bash", bash);
hljs.registerLanguage("java", java);
hljs.registerLanguage("go", go);
hljs.registerLanguage("rust", rust);
hljs.registerLanguage("php", php);
hljs.registerLanguage("c", c);
hljs.registerLanguage("cpp", cpp);
hljs.registerLanguage("csharp", csharp);
hljs.registerLanguage("ruby", ruby);
hljs.registerLanguage("markdown", markdown);
hljs.registerLanguage("dockerfile", dockerfile);
hljs.registerLanguage("plaintext", plaintext);

export const SUPPORTED_LANGUAGES = [
  "plaintext",
  "typescript",
  "javascript",
  "python",
  "sql",
  "json",
  "yaml",
  "html",
  "css",
  "bash",
  "java",
  "go",
  "rust",
  "php",
  "c",
  "cpp",
  "csharp",
  "ruby",
  "markdown",
  "dockerfile",
] as const;

const EXT_MAP: Record<string, string> = {
  ts: "typescript",
  tsx: "typescript",
  js: "javascript",
  jsx: "javascript",
  mjs: "javascript",
  cjs: "javascript",
  py: "python",
  sql: "sql",
  json: "json",
  yaml: "yaml",
  yml: "yaml",
  html: "html",
  htm: "html",
  css: "css",
  sh: "bash",
  bash: "bash",
  zsh: "bash",
  java: "java",
  go: "go",
  rs: "rust",
  php: "php",
  c: "c",
  cpp: "cpp",
  cc: "cpp",
  h: "c",
  hpp: "cpp",
  cs: "csharp",
  rb: "ruby",
  md: "markdown",
  txt: "plaintext",
  env: "bash",
};

export function detectLanguage(filename: string, content: string, kind?: "code" | "prompt" | "note"): string {
  if (kind === "prompt" || kind === "note") {
    return "plaintext";
  }

  const lower = filename.trim().toLowerCase();
  if (lower === "dockerfile" || lower.endsWith(".dockerfile")) return "dockerfile";
  if (lower === ".env" || lower.startsWith(".env.")) return "bash";

  const dotIdx = lower.lastIndexOf(".");
  if (dotIdx > 0) {
    const ext = lower.slice(dotIdx + 1);
    if (EXT_MAP[ext]) return EXT_MAP[ext];
  }

  // Fallback: auto-detect from content limited to common languages
  if (content.trim().length > 0) {
    const res = hljs.highlightAuto(content, [
      "typescript",
      "javascript",
      "python",
      "sql",
      "json",
      "yaml",
      "html",
      "css",
      "bash",
      "java",
      "go",
      "rust",
      "php",
      "cpp",
      "csharp",
      "ruby",
      "markdown",
    ]);
    if (res.language && res.relevance >= 3) {
      return res.language;
    }
  }

  return "plaintext";
}

export function escapeHtml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function highlightLineHtml(line: string, language: string): string {
  if (!language || language === "plaintext" || !hljs.getLanguage(language)) {
    return escapeHtml(line);
  }
  try {
    return hljs.highlight(line, { language, ignoreIllegals: true }).value;
  } catch {
    return escapeHtml(line);
  }
}

export function downloadTextFile(filename: string, content: string): void {
  const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename || "file.txt";
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function getTextStats(content: string, cursorPos: number) {
  const before = content.slice(0, cursorPos);
  const linesBefore = before.split("\n");
  const line = linesBefore.length;
  const col = linesBefore[linesBefore.length - 1].length + 1;
  const eol = content.includes("\r\n") ? "CRLF" : "LF";
  const usesTabs = /\t/.test(content);
  const indentType = usesTabs ? "Tabs" : "Spaces";
  const chars = content.length;
  const bytes = new TextEncoder().encode(content).length;
  return { line, col, eol, indentType, chars, bytes };
}
