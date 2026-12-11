let lang = localStorage.getItem("cisco-lang") || "pt";

export function getLang() {
  return lang;
}

export function setLang(next) {
  lang = next === "en" ? "en" : "pt";
  localStorage.setItem("cisco-lang", lang);
  document.documentElement.lang = lang === "en" ? "en" : "pt-BR";
}

export function t(pt, en) {
  return lang === "en" ? en : pt;
}

setLang(lang);
