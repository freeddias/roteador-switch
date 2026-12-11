import * as api from "./api.js";
import { setLang, t, toast, overlay, confirm, bindEyes } from "./util.js";
import { renderLogin, renderShell, AP_BLOCK } from "./shell.js";
import { pages as network } from "./pages-network.js";
import { pages as wireless } from "./pages-wireless.js";
import { pages as protect } from "./pages-protect.js";
import { pages as system } from "./pages-system.js";

const pages = { ...network, ...wireless, ...protect, ...system };
const app = document.getElementById("app");
let state = null;
let cleanup = null;

api.onUnauthorized(() => {
  state = null;
  showLogin();
});

function modeFromHash() {
  return location.hash.startsWith("#/a/") ? "advanced" : "basic";
}
function routeFromHash() {
  const m = location.hash.match(/^#\/(?:b|a)\/([a-z0-9-]+)/);
  return m ? m[1] : "map";
}
function navigate(mode, id) {
  const hash = `#/${mode === "advanced" ? "a" : "b"}/${id}`;
  if (location.hash === hash) render();
  else location.hash = hash;
}

function makeCtx() {
  return {
    get cfg() { return state; },
    get mode() { return modeFromHash(); },
    t,
    toast,
    async save(section, data, opt = {}) {
      state = await api.save(section, data);
      setLang(state.meta.language);
      toast(t("Operação bem-sucedida", "Operation succeeded"));
      if (opt.refresh) render();
      return state;
    },
    async act(body) {
      const res = await api.action(body);
      if (res.loggedOut) {
        await overlay(t("Reiniciando…", "Rebooting…"));
        state = null;
        history.replaceState(null, "", "#/b/map");
        showLogin();
        return res;
      }
      if (res.meta) state = res;
      else if (res.config) state = res.config;
      return res;
    },
    refresh() { render(); },
    go(id) { navigate(modeFromHash(), id); },
  };
}

function showLogin() {
  if (cleanup) cleanup();
  cleanup = null;
  document.title = "TP-Link Archer BE550";
  app.innerHTML = renderLogin();
  bindEyes(app);
  app.querySelectorAll("[data-setlang]").forEach((btn) => {
    btn.onclick = () => {
      setLang(btn.dataset.setlang);
      showLogin();
    };
  });
  app.querySelector("#login-form").onsubmit = async (e) => {
    e.preventDefault();
    const btn = e.target.querySelector("button[type=submit]");
    btn.disabled = true;
    try {
      const res = await api.login(new FormData(e.target).get("password"));
      state = res.config;
      setLang(state.meta.language);
      navigate("basic", "map");
    } catch (err) {
      toast(err.message, "err");
      btn.disabled = false;
    }
  };
  app.querySelector("[data-forgot]").onclick = () => forgot();
}

async function forgot() {
  const info = await api.recoverInfo();
  const card = app.querySelector(".login-card");
  if (!info.recovery && !info.questions.length) {
    toast(t(
      "Recuperação desativada. A senha inicial do simulador é admin, ou restaure o padrão de fábrica pelo botão Reset do aparelho.",
      "Recovery is disabled. The simulator default password is admin, or factory-reset the device."
    ), "err");
    return;
  }
  const fields = info.questions.map((q, i) => `<label class="field"><span>${q}</span><input name="a${i}" required></label>`).join("");
  card.querySelector("#login-form").outerHTML = `<form id="recover-form">
    ${fields || `<p class="muted">${t("Solicite o código e informe-o abaixo.", "Request the code and enter it below.")}</p>`}
    <label class="field"><span>${t("Código", "Code")}</span><input name="code" ${info.questions.length ? "" : "required"}></label>
    <label class="field"><span>${t("Nova senha", "New password")}</span><input type="password" name="password" required minlength="6" maxlength="32"></label>
    <div class="form-actions" style="padding-top:12px"><button class="btn" type="submit">${t("REDEFINIR", "RESET")}</button></div>
  </form>`;
  card.querySelector("#recover-form").onsubmit = async (e) => {
    e.preventDefault();
    const data = new FormData(e.target);
    try {
      const res = await api.recover({
        password: data.get("password"),
        code: data.get("code"),
        answers: info.questions.map((_, i) => data.get(`a${i}`)),
      });
      if (res.needCode) {
        toast(`${res.hint} ${t("Código", "Code")}: ${res.code}`);
        e.target.querySelector("[name=code]").value = res.code;
        return;
      }
      toast(t("Senha redefinida. Entre com a nova senha.", "Password reset. Log in with the new password."));
      showLogin();
    } catch (err) {
      toast(err.message, "err");
    }
  };
}

function bindShell() {
  const mode = modeFromHash();
  app.querySelectorAll("[data-toggle]").forEach((btn) => {
    btn.onclick = () => btn.parentElement.classList.toggle("open");
  });
  app.querySelectorAll("[data-route]").forEach((btn) => {
    btn.onclick = () => {
      document.body.classList.remove("nav-open");
      if (btn.dataset.disabled) {
        toast(t("Indisponível no modo Ponto de Acesso.", "Unavailable in Access Point mode."), "err");
        return;
      }
      navigate(mode, btn.dataset.route);
    };
  });
  app.querySelectorAll("[data-uimode]").forEach((btn) => {
    btn.onclick = () => {
      let id = routeFromHash();
      if (btn.dataset.uimode === "basic" && !["map", "internet", "wireless", "guest", "usb", "hs-check", "cloud", "parental", "qos", "hs-more"].includes(id)) id = "map";
      navigate(btn.dataset.uimode, id);
    };
  });
  app.querySelector("[data-burger]").onclick = () => document.body.classList.toggle("nav-open");
  app.querySelector("[data-lang]").onclick = async () => {
    const language = state.meta.language === "en" ? "pt" : "en";
    await makeCtx().save("meta", { language, quickSetupDone: state.meta.quickSetupDone }, { refresh: true });
  };
  app.querySelector("[data-go]").onclick = () => navigate(mode, "cloud");
  app.querySelector("[data-reboot]").onclick = async () => {
    if (!await confirm(t("Reiniciar o roteador agora?", "Reboot the router now?"))) return;
    await api.action({ action: "reboot" });
    await overlay(t("Reiniciando…", "Rebooting…"));
    state = null;
    showLogin();
  };
  app.querySelector("[data-logout]").onclick = async () => {
    await api.logout();
    state = null;
    showLogin();
  };
}

function render() {
  if (!state) return showLogin();
  const id = pages[routeFromHash()] ? routeFromHash() : "map";
  if (state.operationMode === "ap" && AP_BLOCK.has(id)) {
    toast(t("Indisponível no modo Ponto de Acesso.", "Unavailable in Access Point mode."), "err");
    navigate(modeFromHash(), "map");
    return;
  }
  const page = pages[id];
  if (cleanup) cleanup();
  cleanup = null;
  setLang(state.meta.language);
  document.documentElement.lang = state.meta.language === "en" ? "en" : "pt-BR";
  document.title = `${state.meta.model} · ${t(page.titlePt, page.titleEn)}`;
  app.innerHTML = renderShell(state, modeFromHash(), id, page);
  const view = app.querySelector("#view");
  view.innerHTML = page.render(state, modeFromHash());
  view.querySelectorAll("button:not([type])").forEach((btn) => { btn.type = "button"; });
  const result = page.mount(view, makeCtx());
  if (typeof result === "function") cleanup = result;
  bindShell();
}

window.addEventListener("hashchange", render);

api.session().then(async (res) => {
  if (!res.ok) return showLogin();
  state = await api.config();
  if (!location.hash) location.hash = "#/b/map";
  render();
}).catch(() => showLogin());
