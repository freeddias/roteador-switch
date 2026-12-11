import { getLang } from "./util.js";

let lost = () => {};
export function onUnauthorized(fn) { lost = fn; }

async function send(url, opt = {}) {
  const res = await fetch(url, {
    ...opt,
    headers: {
      "Content-Type": "application/json",
      "X-Lang": getLang(),
      ...(opt.headers || {}),
    },
  });
  const text = await res.text();
  let data = {};
  try { data = text ? JSON.parse(text) : {}; } catch { data = { error: text }; }
  if (res.status === 401 && !url.endsWith("/login") && !url.endsWith("/recover")) {
    lost();
    throw new Error(data.error || "401");
  }
  if (!res.ok) throw new Error(data.error || "Erro");
  return data;
}

export const login = (password) => send("/api/login", { method: "POST", body: JSON.stringify({ password }) });
export const logout = () => send("/api/logout", { method: "POST", body: "{}" });
export const session = () => send("/api/session");
export const config = () => send("/api/config");
export const save = (section, data) => send("/api/config", { method: "PUT", body: JSON.stringify({ section, data }) });
export const action = (body) => send("/api/action", { method: "POST", body: JSON.stringify(body) });
export const live = () => send("/api/live");
export const recoverInfo = () => send("/api/recover-info");
export const recover = (body) => send("/api/recover", { method: "POST", body: JSON.stringify(body) });
export const password = (body) => send("/api/password", { method: "POST", body: JSON.stringify(body) });
export const questions = (body) => send("/api/questions", { method: "POST", body: JSON.stringify(body) });
export const cloud = (path, body) => send(`/api/cloud/${path}`, { method: "POST", body: JSON.stringify(body || {}) });

export async function download(url, filename) {
  const res = await fetch(url, { headers: { "X-Lang": getLang() } });
  if (res.status === 401) { lost(); throw new Error("401"); }
  if (!res.ok) throw new Error("Falha no download");
  const blob = await res.blob();
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  URL.revokeObjectURL(a.href);
}
