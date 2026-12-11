const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { baseState } = require("./defaultState");

const file = path.join(__dirname, "..", "data", "config.json");

function clone(v) {
  return JSON.parse(JSON.stringify(v));
}

function hashPassword(password, salt = crypto.randomBytes(16).toString("hex")) {
  const hash = crypto.scryptSync(password, salt, 32).toString("hex");
  return { hash, salt };
}

function verifyPassword(password, hash, salt) {
  if (!hash || !salt) return false;
  const next = crypto.scryptSync(String(password), salt, 32).toString("hex");
  const a = Buffer.from(next, "hex");
  const b = Buffer.from(hash, "hex");
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

function fill(target, defaults) {
  if (!defaults || typeof defaults !== "object") return;
  for (const key of Object.keys(defaults)) {
    if (key === "__proto__" || key === "constructor" || key === "prototype") continue;
    if (target[key] === undefined) target[key] = clone(defaults[key]);
    else if (
      defaults[key] &&
      typeof defaults[key] === "object" &&
      !Array.isArray(defaults[key]) &&
      target[key] &&
      typeof target[key] === "object" &&
      !Array.isArray(target[key])
    ) {
      fill(target[key], defaults[key]);
    }
  }
}

function createDefaultState() {
  const state = baseState();
  const pw = hashPassword("admin");
  state.auth.passwordHash = pw.hash;
  state.auth.passwordSalt = pw.salt;
  state.auth.answerSalt = crypto.randomBytes(16).toString("hex");
  return state;
}

function load() {
  if (!fs.existsSync(file)) {
    const state = createDefaultState();
    save(state);
    return state;
  }
  const state = JSON.parse(fs.readFileSync(file, "utf8"));
  fill(state, baseState());
  if (!state.auth.passwordHash) {
    const pw = hashPassword("admin");
    state.auth.passwordHash = pw.hash;
    state.auth.passwordSalt = pw.salt;
  }
  if (!state.auth.answerSalt) state.auth.answerSalt = crypto.randomBytes(16).toString("hex");
  return state;
}

function save(state) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = file + ".tmp";
  fs.writeFileSync(tmp, JSON.stringify(state, null, 2));
  fs.renameSync(tmp, file);
}

function addLog(state, type, level, content) {
  state.system.logs.unshift({
    id: crypto.randomBytes(4).toString("hex"),
    time: new Date().toISOString(),
    type,
    level,
    content,
  });
  state.system.logs = state.system.logs.slice(0, 400);
}

function publicView(state) {
  const c = clone(state);
  delete c.auth.passwordHash;
  delete c.auth.passwordSalt;
  delete c.auth.answerSalt;
  delete c.auth.resetCode;
  const questions = state.auth.questions || [];
  c.auth.questions = questions.map((q) => ({ q: q.q }));
  c.auth.hasQuestions = questions.length > 0;
  c.cloud = {
    loggedIn: !!state.cloud.loggedIn,
    email: state.cloud.email || "",
    users: (state.cloud.users || []).map((u) => ({ email: u.email, role: u.role })),
  };
  return c;
}

module.exports = {
  load,
  save,
  addLog,
  publicView,
  hashPassword,
  verifyPassword,
  createDefaultState,
  clone,
  fill,
};
