// scripts/ironic-lorebook.js
const MODID = "ironic-lorebook-openrouter";
const base = new URL("./", import.meta.url);
const url  = (rel) => new URL(rel, base).href;

console.log(`[${MODID}] file loaded`);

Hooks.once("init", async () => {
  console.log(`[${MODID}] init`);

  // Helpers
  if (!Handlebars.helpers.eq) Handlebars.registerHelper("eq", (a,b)=>a===b);
  if (!Handlebars.helpers.or) Handlebars.registerHelper("or", function(...args){ args.pop(); return args.some(Boolean); });

  // Settings (optional; won’t crash if missing)
  try {
    await import(url("./settings.js"));
    console.log(`[${MODID}] settings loaded`);
  } catch (e) {
    console.warn(`[${MODID}] settings not loaded (optional)`, e);
  }

  // Preload templates (safe even if some are missing)
  try {
    await loadTemplates([
      `modules/${MODID}/templates/lorebook-app.hbs`,
      `modules/${MODID}/templates/dialog-world-create.hbs`,
      `modules/${MODID}/templates/lorebook-provider-settings.hbs`
    ]);
  } catch (e) {
    console.warn(`[${MODID}] template preload issue`, e);
  }
});

let LorebookAppCls = null;
let CreateWorldDialogCls = null;

Hooks.once("ready", async () => {
  console.log(`[${MODID}] ready`);

  try {
    ({ LorebookApp: LorebookAppCls } = await import(url("./apps/lorebook-app.js")));
    console.log(`[${MODID}] lorebook-app loaded`);
  } catch (e) {
    console.error(`[${MODID}] Failed to load apps/lorebook-app.js`, e);
  }

  try {
    ({ CreateWorldDialog: CreateWorldDialogCls } = await import(url("./apps/world-create-dialog.js")));
    console.log(`[${MODID}] world-create-dialog loaded`);
  } catch (e) {
    console.warn(`[${MODID}] CreateWorldDialog not available`, e);
  }

  // Singleton app + tiny API
  game[MODID] ??= {};
  if (LorebookAppCls) {
    game[MODID].app = new LorebookAppCls();
  } else {
    ui.notifications?.error("Ironic Lorebook: UI failed to load (see console).");
  }

  const mod = game.modules.get(MODID);
  if (mod) {
    mod.api = {
      open: () => game[MODID].app?.render(true),
      createWorld: () => CreateWorldDialogCls ? new CreateWorldDialogCls().render(true) : ui.notifications?.warn("Create World dialog not available."),
      version: "0.1.0"
    };
  }
});

/** Add a GM-only Lorebook button under Notes (fallbacks supported) */
Hooks.on("getSceneControlButtons", (controls) => {
  const groups = Array.isArray(controls) ? controls : Object.values(controls ?? {});
  const target =
    groups.find(g => g?.name === "notes") ||
    groups.find(g => g?.name === "journal") ||
    groups.find(g => g?.name === "token");

  if (!target) return;
  target.tools ??= [];

  const tool = {
    name: "ironicLorebook",
    title: "Lorebook",
    icon: "fa-solid fa-book",
    button: true,
    visible: () => !!game.user?.isGM,
    onChange: () => game[MODID]?.app?.render(true), // v13+ preferred
    onClick:  () => game[MODID]?.app?.render(true)  // compat
  };

  if (Array.isArray(target.tools)) {
    if (!target.tools.some(t => t?.name === tool.name)) target.tools.push(tool);
  } else if (!target.tools[tool.name]) {
    target.tools[tool.name] = { ...tool, order: Object.keys(target.tools).length };
  }
});
