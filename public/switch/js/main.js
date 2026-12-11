import { api, setUnauthorized } from "./api.js";
import { t, setLang, getLang } from "./i18n.js";
import { routes, banner, modal, esc } from "./ui.js";
import { renderLogin, renderShell, bindChrome } from "./shell.js";
import "./pages-status.js";
import "./pages-admin.js";
import "./pages-switch.js";
import "./pages-secure.js";

const app = document.getElementById("app");
let state = null;
let cleanup = null;

function currentId() {
  const id = (location.hash || "#/dashboard").replace(/^#\//, "").split("?")[0];
  return routes[id] ? id : "dashboard";
}

function makeCtx() {
  return {
    state,
    can: (state.session?.priv || 0) >= 15,
    go(id) { location.hash = "#/" + id; },
    async save(section, data) {
      const res = await api.save(section, data);
      if (!res || res.error) {
        banner(res?.error && res.error !== "401" ? res.error : t("Não foi possível aplicar.", "Could not apply."), "err");
        return false;
      }
      state = res.config;
      render();
      banner(t("Sucesso. Gravado na configuração em execução.", "Success. Written to the running configuration."));
      return true;
    },
    async act(body) {
      const res = await api.action(body);
      if (!res || res.error) {
        if (res?.error && res.error !== "401") banner(res.error, "err");
        return res || { error: true };
      }
      if (res.loggedOut) {
        showLogin(t("O switch voltou ao padrão de fábrica. Entre com cisco / cisco.", "The switch returned to factory defaults. Log in with cisco / cisco."));
        return res;
      }
      if (res.output || res.result) return res;
      const cfg = await api.config();
      if (cfg && !cfg.error) state = cfg;
      render();
      banner(t("Sucesso.", "Success."));
      return res;
    },
    async refresh() {
      const cfg = await api.config();
      if (cfg && !cfg.error) {
        state = cfg;
        render();
        banner(t("Configuração restaurada para a execução.", "Configuration restored to running."));
      }
    },
  };
}

function render() {
  if (cleanup) {
    cleanup();
    cleanup = null;
  }
  const id = currentId();
  document.title = "Cisco Business 350";
  app.innerHTML = renderShell(state, id);
  const view = document.getElementById("view");
  const ctx = makeCtx();
  view.innerHTML = routes[id].render(ctx);
  view.querySelectorAll("button:not([type])").forEach((button) => { button.type = "button"; });
  const done = routes[id].mount?.(view, ctx);
  if (typeof done === "function") cleanup = done;
  bindChrome({
    go(next) { location.hash = "#/" + next; },
    saveCfg() {
      if (!ctx.can) return;
      modal(
        t("Copiar/Salvar configuração", "Copy/Save Configuration"),
        `<p><b>${esc(t("Origem", "Source"))}:</b> Running Configuration</p><p><b>${esc(t("Destino", "Destination"))}:</b> Startup Configuration</p><p class="note">${esc(t("A configuração de inicialização é a que permanece depois de um reinício.", "The startup configuration is the one that remains after a reboot."))}</p>`,
        async () => {
          const res = await api.action({ op: "save-startup" });
          if (res.error) {
            banner(res.error, "err");
            return false;
          }
          const cfg = await api.config();
          if (!cfg.error) state = cfg;
          render();
          banner(t("A configuração de inicialização foi atualizada.", "The startup configuration was updated."));
          return true;
        },
      );
    },
    async logout() {
      await api.logout();
      showLogin();
    },
    lang() {
      setLang(getLang() === "en" ? "pt" : "en");
      render();
    },
  });
}

function showLogin(error = "") {
  if (cleanup) {
    cleanup();
    cleanup = null;
  }
  state = null;
  document.title = "Cisco Business 350";
  app.innerHTML = renderLogin(error);
  const form = document.getElementById("login");
  form.onsubmit = async (event) => {
    event.preventDefault();
    const data = new FormData(form);
    const button = form.querySelector("button");
    button.disabled = true;
    const res = await api.login(data.get("username"), data.get("password"));
    if (!res?.ok) {
      showLogin(res?.error && res.error !== "401" ? res.error : t("Usuário ou senha incorretos.", "Incorrect username or password."));
      return;
    }
    state = await api.config();
    if (!state || state.error) {
      showLogin(t("Não foi possível carregar a configuração.", "Could not load the configuration."));
      return;
    }
    if (!location.hash) location.hash = "#/dashboard";
    render();
  };
}

setUnauthorized(() => {
  if (state) showLogin(t("Sessão expirada. Entre novamente.", "Session expired. Please log in again."));
});

window.addEventListener("hashchange", () => {
  if (state) render();
});

const session = await api.session();
if (!session?.ok) showLogin();
else {
  state = await api.config();
  if (!state || state.error) showLogin();
  else render();
}
