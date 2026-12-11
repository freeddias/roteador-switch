let lang = localStorage.getItem("lang") === "en" ? "en" : "pt";

export function setLang(value) {
  lang = value === "en" ? "en" : "pt";
  localStorage.setItem("lang", lang);
}
export function getLang() { return lang; }
export function t(pt, en) { return lang === "en" ? en : pt; }

export function esc(value) {
  return String(value ?? "").replace(/[&<>"']/g, (ch) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  }[ch]));
}

export function uid() {
  return Math.random().toString(36).slice(2, 10);
}

export function fmtDate(iso) {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
}

export function fmtUptime(sec) {
  sec = Math.max(0, Number(sec) || 0);
  const d = Math.floor(sec / 86400);
  const h = Math.floor((sec % 86400) / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  return `${d}d ${h}h ${m}m ${s}s`;
}

export function connName(conn) {
  if (conn === "wired") return t("Cabo", "Wired");
  if (conn === "mlo") return "MLO";
  return `${conn} GHz`;
}

export function toast(message, kind = "ok") {
  document.querySelectorAll(".toast").forEach((n) => n.remove());
  const el = document.createElement("div");
  el.className = `toast ${kind === "err" ? "err" : ""}`;
  el.textContent = message;
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 2600);
}

export function overlay(text, ms = 2000) {
  return new Promise((resolve) => {
    const el = document.createElement("div");
    el.className = "reboot";
    el.innerHTML = `<div class="reboot-box"><div class="spinner"></div><p>${esc(text)}</p></div>`;
    document.body.appendChild(el);
    setTimeout(() => { el.remove(); resolve(); }, ms);
  });
}

export function readForm(form) {
  const data = {};
  form.querySelectorAll("input, select, textarea").forEach((el) => {
    if (!el.name || el.disabled) return;
    if (el.type === "checkbox") return;
    if (el.type === "radio") {
      if (el.checked) data[el.name] = el.value;
      return;
    }
    data[el.name] = el.value;
  });
  const seen = new Set();
  form.querySelectorAll('input[type="checkbox"][name]').forEach((el) => {
    if (seen.has(el.name)) return;
    seen.add(el.name);
    const all = [...form.querySelectorAll(`input[type="checkbox"][name="${CSS.escape(el.name)}"]`)];
    if (all.length > 1) data[el.name] = all.filter((x) => x.checked).map((x) => x.value);
    else data[el.name] = el.checked;
  });
  return data;
}

export function field(label, control, hint = "") {
  return `<label class="field"><span>${label}</span>${control}${hint ? `<small>${hint}</small>` : ""}</label>`;
}
export function text(name, value, extra = "") {
  return `<input name="${esc(name)}" value="${esc(value ?? "")}" ${extra}>`;
}
export function pass(name, value) {
  return `<div class="pass"><input type="password" name="${esc(name)}" value="${esc(value ?? "")}" autocomplete="off"><button type="button" class="eye" data-eye aria-label="mostrar">◕</button></div>`;
}
export function num(name, value, extra = "") {
  return `<input type="number" name="${esc(name)}" value="${esc(value ?? "")}" ${extra}>`;
}
export function sel(name, value, options) {
  return `<select name="${esc(name)}">${options.map((o) => {
    const v = Array.isArray(o) ? o[0] : o;
    const l = Array.isArray(o) ? o[1] : o;
    return `<option value="${esc(v)}" ${String(v) === String(value) ? "selected" : ""}>${l}</option>`;
  }).join("")}</select>`;
}
export function toggle(name, checked) {
  return `<label class="switch"><input type="checkbox" name="${esc(name)}" ${checked ? "checked" : ""}><i></i></label>`;
}
export function check(name, checked, label, value) {
  const v = value === undefined ? "" : ` value="${esc(value)}"`;
  return `<label class="check"><input type="checkbox" name="${esc(name)}" ${checked ? "checked" : ""}${v}><span>${label}</span></label>`;
}
export function card(title, body, foot = "") {
  return `<section class="card">${title ? `<header class="card-h"><div>${title}</div></header>` : ""}<div class="card-b">${body}</div>${foot ? `<footer class="card-f">${foot}</footer>` : ""}</section>`;
}
export function saveBtn(extra = "") {
  return `<div class="form-actions"><button class="btn" type="submit">${t("SALVAR", "SAVE")}</button>${extra}</div>`;
}
export function table(headers, body) {
  const rows = body || `<tr><td class="empty" colspan="${headers.length}">${t("Nenhum item.", "No entries.")}</td></tr>`;
  return `<div class="table-wrap"><table><thead><tr>${headers.map((h) => `<th>${h}</th>`).join("")}</tr></thead><tbody>${rows}</tbody></table></div>`;
}

export function bindEyes(root) {
  root.querySelectorAll("[data-eye]").forEach((btn) => {
    btn.onclick = () => {
      const input = btn.parentElement.querySelector("input");
      input.type = input.type === "password" ? "text" : "password";
    };
  });
}

export function modal({ title, body, ok, cancel, wide }) {
  return new Promise((resolve) => {
    const back = document.createElement("div");
    back.className = "modal-back";
    back.innerHTML = `<form class="modal ${wide ? "wide" : ""}">
      <header><h3>${title}</h3><button type="button" class="x" data-x aria-label="fechar">×</button></header>
      <div class="modal-b">${body}</div>
      <footer>
        ${cancel === null ? "" : `<button type="button" class="btn-ghost" data-x>${cancel || t("CANCELAR", "CANCEL")}</button>`}
        <button class="btn" type="submit">${ok || t("SALVAR", "SAVE")}</button>
      </footer>
    </form>`;
    document.body.appendChild(back);
    const close = (value) => { back.remove(); resolve(value); };
    back.querySelectorAll("[data-x]").forEach((b) => { b.onclick = () => close(null); });
    back.addEventListener("mousedown", (e) => { if (e.target === back) close(null); });
    back.querySelector("form").onsubmit = (e) => {
      e.preventDefault();
      close(readForm(e.target));
    };
    bindEyes(back);
    const first = back.querySelector("input, select, textarea");
    if (first) first.focus();
  });
}

export function confirm(message, title) {
  return new Promise((resolve) => {
    const back = document.createElement("div");
    back.className = "modal-back";
    back.innerHTML = `<div class="modal">
      <header><h3>${title || t("Confirmar", "Confirm")}</h3><button class="x" data-x>×</button></header>
      <div class="modal-b"><p>${esc(message)}</p></div>
      <footer>
        <button class="btn-ghost" data-x>${t("CANCELAR", "CANCEL")}</button>
        <button class="btn" data-ok>${t("OK", "OK")}</button>
      </footer>
    </div>`;
    document.body.appendChild(back);
    const close = (v) => { back.remove(); resolve(v); };
    back.querySelectorAll("[data-x]").forEach((b) => { b.onclick = () => close(false); });
    back.querySelector("[data-ok]").onclick = () => close(true);
  });
}

export async function pickClients(clients, selected = [], multiple = true) {
  const set = new Set(selected);
  const rows = clients.map((c) => `<label class="pick"><input type="${multiple ? "checkbox" : "radio"}" name="ids" value="${esc(c.id)}" ${set.has(c.id) ? "checked" : ""}><span><b>${esc(c.name)}</b><small>${esc(c.ip)} · ${esc(c.mac)} · ${esc(connName(c.conn))}</small></span></label>`).join("");
  const data = await modal({
    title: t("Dispositivos conectados", "Connected devices"),
    body: `<div class="pick-list">${rows || `<p class="muted">${t("Nenhum dispositivo.", "No devices.")}</p>`}</div>`,
    ok: t("SELECIONAR", "SELECT"),
  });
  if (!data) return null;
  const ids = Array.isArray(data.ids) ? data.ids : (data.ids ? [data.ids] : []);
  return clients.filter((c) => ids.includes(c.id));
}

export const QUESTIONS = [
  ["pet", "Qual era o nome do seu primeiro animal?", "What was your first pet's name?"],
  ["team", "Qual é o seu time do coração?", "What is your favorite sports team?"],
  ["city", "Em que cidade você nasceu?", "In which city were you born?"],
  ["school", "Qual o nome da sua primeira escola?", "What was the name of your first school?"],
  ["food", "Qual é a sua comida favorita?", "What is your favorite food?"],
  ["movie", "Qual é o seu filme favorito?", "What is your favorite movie?"],
];

export function questionLabel(id) {
  const row = QUESTIONS.find((q) => q[0] === id);
  return row ? t(row[1], row[2]) : id;
}

export function weekGrid(selected, labels) {
  const days = labels;
  let html = '<div class="week">';
  for (let d = 0; d < 7; d += 1) {
    html += `<div class="week-row"><span>${days[d]}</span>`;
    for (let h = 0; h < 24; h += 1) {
      const key = `${d}-${h}`;
      html += `<i data-slot="${key}" class="${selected.includes(key) ? "on" : ""}" title="${days[d]} ${h}:00"></i>`;
    }
    html += "</div>";
  }
  return `${html}</div>`;
}

export function bindWeek(root) {
  let paint = null;
  const end = () => { paint = null; };
  root.querySelectorAll("[data-slot]").forEach((n) => {
    n.onmousedown = (e) => {
      paint = !n.classList.contains("on");
      n.classList.toggle("on", paint);
      e.preventDefault();
    };
    n.onmouseenter = () => {
      if (paint === null) return;
      n.classList.toggle("on", paint);
    };
  });
  window.addEventListener("mouseup", end);
  return () => window.removeEventListener("mouseup", end);
}

export function slotsOf(root) {
  return [...root.querySelectorAll("[data-slot].on")].map((n) => n.dataset.slot);
}

export async function guard(button, fn) {
  if (button) button.disabled = true;
  try {
    await fn();
  } catch (err) {
    toast(err.message || "Erro", "err");
  } finally {
    if (button) button.disabled = false;
  }
}
