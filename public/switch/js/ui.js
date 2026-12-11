import { t } from "./i18n.js";

export const routes = {};

export function page(id, render, mount) {
  routes[id] = { render, mount };
}

export function esc(value) {
  return String(value ?? "").replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));
}

export function field(label, control, hint = "") {
  return `<label class="row"><span class="lbl">${label}</span><span class="ctrl">${control}${hint ? `<small>${hint}</small>` : ""}</span></label>`;
}

export function opts(pairs, value) {
  return pairs.map(([v, label]) => `<option value="${esc(v)}"${String(v) === String(value) ? " selected" : ""}>${esc(label)}</option>`).join("");
}

export function card(title, body) {
  return `<section class="card"><h2>${title}</h2><div class="card-body">${body}</div></section>`;
}

export function applyBtn(can) {
  return `<div class="actions"><button class="primary" type="submit"${can ? "" : " disabled"}>${esc(t("Aplicar", "Apply"))}</button></div>`;
}

export function crumbs(items) {
  return `<p class="crumbs">${items.map((item) => esc(item)).join(" / ")}</p>`;
}

export function table(headers, rows) {
  const body = rows.length ? rows.join("") : `<tr><td class="empty" colspan="${headers.length}">${esc(t("Não há dados.", "No data to display."))}</td></tr>`;
  return `<div class="table-wrap"><table><thead><tr>${headers.map((h) => `<th>${h}</th>`).join("")}</tr></thead><tbody>${body}</tbody></table></div>`;
}

export function tools(html) {
  return `<div class="tools">${html}</div>`;
}

export function btn(id, label, extra = "") {
  return `<button type="button" id="${id}" ${extra}>${label}</button>`;
}

export function modal(title, body, onApply) {
  const el = document.createElement("div");
  el.className = "modal-back";
  el.innerHTML = `<div class="modal" role="dialog"><header><h3>${title}</h3><button type="button" class="icon" data-x>×</button></header><div class="modal-body">${body}</div><footer><button type="button" class="primary" data-ok>${esc(t("Aplicar", "Apply"))}</button><button type="button" data-x>${esc(t("Cancelar", "Cancel"))}</button></footer></div>`;
  document.body.appendChild(el);
  const close = () => el.remove();
  el.querySelectorAll("[data-x]").forEach((b) => (b.onclick = close));
  el.querySelector("[data-ok]").onclick = async () => {
    const ok = await onApply(el);
    if (ok !== false) close();
  };
  return el;
}

export function confirmBox(title, text) {
  return new Promise((resolve) => {
    const el = document.createElement("div");
    el.className = "modal-back";
    el.innerHTML = `<div class="modal" role="dialog"><header><h3>${esc(title)}</h3></header><div class="modal-body"><p>${esc(text)}</p></div><footer><button type="button" class="primary" data-ok>${esc(t("Aplicar", "Apply"))}</button><button type="button" data-x>${esc(t("Cancelar", "Cancel"))}</button></footer></div>`;
    document.body.appendChild(el);
    el.querySelector("[data-ok]").onclick = () => { el.remove(); resolve(true); };
    el.querySelector("[data-x]").onclick = () => { el.remove(); resolve(false); };
  });
}

export function banner(text, kind = "ok") {
  const el = document.getElementById("banner");
  if (!el) return;
  el.hidden = !text;
  el.className = `banner ${kind}`;
  el.textContent = text || "";
}

export function fmtUp(ms) {
  const s = Math.max(0, Math.floor(ms / 1000));
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  return `${d}d ${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(sec).padStart(2, "0")}`;
}

export function clock(zone) {
  try {
    return new Date().toLocaleString(undefined, { timeZone: zone, hour12: false });
  } catch {
    return new Date().toLocaleString();
  }
}

export function tagOf(port, vlanId, voice) {
  const id = String(vlanId);
  if (port.vlanMode === "access") {
    if (port.voice && voice?.enabled && String(voice.vlan) === id && String(port.pvid) !== id) return "T";
    return String(port.pvid) === id ? "U" : "E";
  }
  if ((port.vlanMode === "trunk" || port.vlanMode === "general" || port.vlanMode === "customer") && String(port.pvid) === id) return "U";
  if (port.vlanMode === "trunk" && port.trunkAll) return "T";
  return port.membership?.[id] || "E";
}

export function led(port) {
  if (port.oper?.stack) return "stack";
  if (!port.admin) return "off";
  if (port.errDisable) return "bad";
  if (!port.cable) return "down";
  if (port.oper?.stpState === "Discarding") return "block";
  return "up";
}

export function checked(on) {
  return on ? "checked" : "";
}

export function formObj(root) {
  const data = {};
  const fields = root.querySelectorAll("input, select, textarea");
  fields.forEach((el) => {
    if (!el.name || el.disabled) return;
    if (el.type === "checkbox") data[el.name] = el.checked;
    else if (el.type === "radio") {
      if (el.checked) data[el.name] = el.value;
    } else if (!(el.name in data)) data[el.name] = el.value;
  });
  return data;
}

export function selected(root, name = "sel") {
  return [...root.querySelectorAll(`input[name="${name}"]:checked`)].map((el) => el.value);
}

export function portLabel(port) {
  return port.desc ? `${port.id} — ${port.desc}` : port.id;
}
