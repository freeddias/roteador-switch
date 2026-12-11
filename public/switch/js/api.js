import { getLang } from "./i18n.js";

let onUnauthorized = () => {};

export function setUnauthorized(fn) {
  onUnauthorized = fn;
}

async function call(url, options = {}) {
  const res = await fetch(url, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      "X-Lang": getLang(),
      ...(options.headers || {}),
    },
  });
  if (res.status === 401) {
    onUnauthorized();
    return { error: "401" };
  }
  const text = await res.text();
  const data = text ? JSON.parse(text) : {};
  if (!res.ok && !data.error) data.error = res.statusText;
  return data;
}

export const api = {
  session: () => call("/switch/api/session"),
  login: (username, password) => call("/switch/api/login", { method: "POST", body: JSON.stringify({ username, password }) }),
  logout: () => call("/switch/api/logout", { method: "POST", body: "{}" }),
  config: () => call("/switch/api/config"),
  save: (section, data) => call("/switch/api/config", { method: "PUT", body: JSON.stringify({ section, data }) }),
  action: (body) => call("/switch/api/action", { method: "POST", body: JSON.stringify(body) }),
  live: () => call("/switch/api/live"),
  restore: (config) => call("/switch/api/restore", { method: "POST", body: JSON.stringify({ config }) }),
};
