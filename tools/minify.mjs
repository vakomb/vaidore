// v50: lengvas programėlės glaudinimas be priklausomybių - pašalinami komentarai, eilučių įtraukos, tuščios ir galinės
// tarpų eilutės. Kodas, eilučių lūžiai (ASI), eilutės, šablonai (`…${…}…`) ir reguliarūs reiškiniai lieka nepakeisti -
// tik už jų ribų. ~415 → ~330 KB (gzip ~135 → ~100 KB). Naudoja tools/build.mjs (appJs), testai tikrina rezultatą.
const KW = new Set(["return", "typeof", "case", "do", "else", "in", "of", "new", "delete", "void", "throw", "instanceof", "yield", "await"]);
const REGEX_AFTER = "(,=:[!&|?{};+-*%<>~^";

export function lightMin(js) {
  let out = "";
  let i = 0;
  const n = js.length;
  const tpl = []; // šablonų ${ … } gylis
  let lineStart = true;
  let prev = ""; // paskutinis reikšmingas kodo simbolis
  let word = ""; // paskutinis žodis (raktažodis prieš reguliarų reiškinį)
  const regexOk = () => prev === "" || REGEX_AFTER.includes(prev) || KW.has(word);
  const emit = s => {
    out += s;
  };
  // Šablono tekstas iki ` arba ${
  const template = () => {
    while (i < n) {
      const c = js[i];
      if (c === "\\") {
        emit(js.slice(i, i + 2));
        i += 2;
      } else if (c === "`") {
        emit(c);
        i++;
        return;
      } else if (c === "$" && js[i + 1] === "{") {
        emit("${");
        i += 2;
        tpl.push(0);
        prev = "{";
        word = "";
        return;
      } else {
        emit(c);
        i++;
      }
    }
    throw new Error("lightMin: neuždarytas šablonas");
  };
  while (i < n) {
    const c = js[i];
    if (lineStart && (c === " " || c === "\t")) {
      i++;
      continue;
    }
    if (c === "\n") {
      // galiniai tarpai ir tuščios eilutės
      out = out.replace(/[ \t]+$/, "");
      if (!out.endsWith("\n") && out.length) emit("\n");
      i++;
      lineStart = true;
      continue;
    }
    lineStart = false;
    if (c === "/" && js[i + 1] === "/") {
      while (i < n && js[i] !== "\n") i++;
      continue;
    }
    if (c === "/" && js[i + 1] === "*") {
      const end = js.indexOf("*/", i + 2);
      if (end < 0) throw new Error("lightMin: neuždarytas komentaras");
      const body = js.slice(i, end + 2);
      i = end + 2;
      if (body.includes("\n")) {
        out = out.replace(/[ \t]+$/, "");
        if (!out.endsWith("\n") && out.length) emit("\n");
        lineStart = true;
      } else if (!/[\s(]$/.test(out)) emit(" ");
      continue;
    }
    if (c === "'" || c === '"') {
      let j = i + 1;
      while (j < n && js[j] !== c) {
        if (js[j] === "\\") j++;
        else if (js[j] === "\n") throw new Error("lightMin: neuždaryta eilutė");
        j++;
      }
      emit(js.slice(i, j + 1));
      i = j + 1;
      prev = c;
      word = "";
      continue;
    }
    if (c === "`") {
      emit(c);
      i++;
      template();
      prev = "`";
      word = "";
      continue;
    }
    if (c === "/" && regexOk()) {
      let j = i + 1;
      let cls = false;
      while (j < n) {
        const d = js[j];
        if (d === "\\") j++;
        else if (d === "[") cls = true;
        else if (d === "]") cls = false;
        else if (d === "/" && !cls) break;
        else if (d === "\n") throw new Error(`lightMin: reguliarus reiškinys per eilutę (${js.slice(i, i + 40)})`);
        j++;
      }
      emit(js.slice(i, j + 1));
      i = j + 1;
      prev = "/";
      word = "";
      continue;
    }
    if (c === "{" && tpl.length) tpl[tpl.length - 1]++;
    if (c === "}" && tpl.length) {
      if (tpl[tpl.length - 1] === 0) {
        tpl.pop();
        emit(c);
        i++;
        template();
        prev = "`";
        word = "";
        continue;
      }
      tpl[tpl.length - 1]--;
    }
    if (/[A-Za-z0-9_$]/.test(c)) {
      let j = i;
      while (j < n && /[A-Za-z0-9_$]/.test(js[j])) j++;
      word = js.slice(i, j);
      emit(word);
      i = j;
      prev = "a";
      continue;
    }
    emit(c);
    i++;
    if (c !== " " && c !== "\t") {
      prev = c;
      word = "";
    }
  }
  if (tpl.length) throw new Error("lightMin: neuždarytas ${");
  return out.replace(/[ \t]+$/, "");
}
