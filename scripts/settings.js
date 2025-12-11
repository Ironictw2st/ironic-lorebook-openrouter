// modules/ironic-lorebook/settings.js
const MODULE_ID = "ironic-lorebook-openrouter";
const TEMPLATE_PATH = "modules/ironic-lorebook-openrouter/templates/lorebook-settings-module.hbs";

// --- Provider metadata ---
const PROVIDERS = {
  openrouter: {
    name: "OpenRouter",
    keyLabel: "OpenRouter API Key",
    keyPlaceholder: "sk-or-...",
    loadModels: async (apiKey) => {
      const res = await fetch("https://openrouter.ai/api/v1/models", {
        headers: { Authorization: `Bearer ${apiKey}` }
      });
      if (!res.ok) throw new Error(`OpenRouter: ${res.status} ${res.statusText}`);
      const j = await res.json();
      return (j.data ?? []).map(m => m.id);
    }
  },
  openai: {
    name: "OpenAI",
    keyLabel: "OpenAI API Key",
    keyPlaceholder: "sk-...",
    loadModels: async (apiKey) => {
      const res = await fetch("https://api.openai.com/v1/models", {
        headers: { Authorization: `Bearer ${apiKey}` }
      });
      if (!res.ok) throw new Error(`OpenAI: ${res.status} ${res.statusText}`);
      const j = await res.json();
      return (j.data ?? []).map(m => m.id);
    }
  },
  gemini: {
    name: "Gemini",
    keyLabel: "Gemini API Key",
    keyPlaceholder: "AIza... (Google API key)",
    loadModels: async (apiKey) => {
      const res = await fetch(`https://generativelanguage.googleapis.com/v1/models?key=${apiKey}`);
      if (!res.ok) throw new Error(`Gemini: ${res.status} ${res.statusText}`);
      const j = await res.json();
      return (j.models ?? []).map(m => (m.name || "").replace(/^models\//, ""));
    }
  },
  claude: {
    name: "Claude",
    keyLabel: "Claude (Anthropic) API Key",
    keyPlaceholder: "sk-ant-...",
    loadModels: async () => [
      "claude-3-7-sonnet",
      "claude-3-5-sonnet",
      "claude-3-5-haiku",
      "claude-3-opus",
      "claude-3-sonnet",
      "claude-3-haiku"
    ]
  }
};

// ---------- V2/V1 base selection ----------
const HAS_V2 = !!foundry?.applications?.api?.FormApplicationV2;
const BaseForm = HAS_V2 ? foundry.applications.api.FormApplicationV2 : FormApplication;

// ---------- Settings Form ----------
class IronicLorebookProviderSettings extends BaseForm {
  constructor(...args) {
    super(...args);
    this.state = {
      provider: game.settings.get(MODULE_ID, "provider") ?? "openrouter",
      keys: {
        openrouter: game.settings.get(MODULE_ID, "openrouterKey") ?? "",
        openai:     game.settings.get(MODULE_ID, "openaiKey") ?? "",
        gemini:     game.settings.get(MODULE_ID, "geminiKey") ?? "",
        claude:     game.settings.get(MODULE_ID, "claudeKey") ?? ""
      },
      models: game.settings.get(MODULE_ID, "models") ?? [],
      selectedModel: game.settings.get(MODULE_ID, "selectedModel") ?? ""
    };
  }

  // ----- Options (V2 window + V1 compatibility) -----
  static get defaultOptions() {
    if (HAS_V2) {
      return foundry.utils.mergeObject(super.defaultOptions, {
        id: "ironic-lorebook-provider-settings",
        classes: ["ironic-lorebook", "sheet"],
        position: { width: 620, height: "auto" },
        window: {
          title: "Ironic Lorebook Settings",
          resizable: false
        }
      });
    }
    // V1 fallback
    return foundry.utils.mergeObject(super.defaultOptions, {
      id: "ironic-lorebook-provider-settings",
      title: "Ironic Lorebook Settings",
      template: TEMPLATE_PATH,
      width: 620,
      height: "auto",
      resizable: false,
      closeOnSubmit: true,
      submitOnChange: false,
      classes: ["ironic-lorebook", "sheet"]
    });
  }

  // V2 needs PARTS to render a template; V1 ignores this
  static PARTS = [{
    id: "body",
    template: TEMPLATE_PATH
  }];

  // ----- Data for template -----
  getData() {
    const p = this.state.provider;
    const meta = PROVIDERS[p];
    const providerOptions = Object.fromEntries(Object.entries(PROVIDERS).map(([k, v]) => [k, v.name]));
    return {
      provider: p,
      providerOptions,
      apiKeyLabel: meta.keyLabel,
      apiKeyPlaceholder: meta.keyPlaceholder,
      apiKeyValue: this.state.keys[p],
      models: this.state.models,
      selectedModel: this.state.selectedModel
    };
  }

  // ----- V2 action handlers (buttons using data-action="...") -----
  // V1 will still use activateListeners; V2 also supports it, but actions are nicer.
  static ACTIONS = {
    async save(event, app) { await app.#saveWithPrompt(); },
    cancel(event, app)     { app.close(); },
    async "load-models"(event, app) { await app.#loadModels(); }
  };

  // ----- Shared listeners (works for V1 and V2) -----
  activateListeners(html) {
    // V1/V2 both give us the root element; delegate off of it
    const root = this.element;

    // 1) Clean any prior handlers (namespaced)
    root.off('.ilb');

    // 2) Provider change (delegated)
    root.on('change.ilb', '[name="provider"]', (ev) => {
        this.state.provider = ev.currentTarget.value;
        this.render(true);
    });

    // 3) API key typing (delegated)
    root.on('input.ilb', '[name="apiKey"]', (ev) => {
        this.state.keys[this.state.provider] = ev.currentTarget.value ?? "";
    });

    // 4) Load models (delegated)
    root.on('click.ilb', '[data-action="load-models"]', async (ev) => {
        ev.preventDefault(); ev.stopPropagation();
        const provider = this.state.provider;
        const apiKey = this.state.keys[provider];
        if (!apiKey && provider !== "claude") {
        ui.notifications.warn("Enter an API key first.");
        return;
        }
        try {
        ui.notifications.info("Loading models…");
        const list = await PROVIDERS[provider].loadModels(apiKey);
        this.state.models = list;
        if (!list.includes(this.state.selectedModel)) {
            this.state.selectedModel = list[0] ?? "";
        }
        this.render(true);
        ui.notifications.info(`Loaded ${list.length} models.`);
        } catch (err) {
        console.error(err);
        ui.notifications.error(`Failed to load models: ${err.message}`);
        }
    });

    // 5) Save (delegated) — prompt to reload after saving
    root.on('click.ilb', '[data-action="save"]', async (ev) => {
        ev.preventDefault(); ev.stopPropagation(); ev.stopImmediatePropagation();
        await this.submit({ preventClose: false }); // triggers _onSubmit/_updateObject

        // const confirmed = await Dialog.confirm({
        // title: "Reload Foundry?",
        // content: `
           // <p>Your settings were saved.</p>
           // <p>Reload Foundry now to apply everything?</p>
        // `,
        // yes: () => true, no: () => false, defaultYes: false
        // });
        // if (confirmed) window.location.reload();
        // else ui.notifications.info("Settings saved. Reload skipped.");
    });

    // 6) Cancel (delegated)
    root.on('click.ilb', '[data-action="cancel"]', (ev) => {
        ev.preventDefault();
        this.close();
    });

    // 7) Enter key (native submit) → same save flow
    root.on('submit.ilb', 'form', async (ev) => {
        ev.preventDefault(); ev.stopPropagation(); ev.stopImmediatePropagation();
        await this.submit({ preventClose: false });
        const confirmed = await Dialog.confirm({
        title: "Reload Foundry?",
        content: `
            <p>Your settings were saved.</p>
            <p>Reload Foundry now to apply everything?</p>
        `,
        yes: () => true, no: () => false, defaultYes: false
        });
        if (confirmed) window.location.reload();
        else ui.notifications.info("Settings saved. Reload skipped.");
    });

    // Optional: call parent
    super.activateListeners?.(html);
    }


  // ----- Helpers -----
  async #loadModels() {
    const provider = this.state.provider;
    const apiKey = this.state.keys[provider];
    if (!apiKey && provider !== "claude") {
      ui.notifications.warn("Enter an API key first.");
      return;
    }
    try {
      ui.notifications.info("Loading models…");
      const list = await PROVIDERS[provider].loadModels(apiKey);
      this.state.models = list;
      if (!list.includes(this.state.selectedModel)) {
        this.state.selectedModel = list[0] ?? "";
      }
      this.render(true);
      ui.notifications.info(`Loaded ${list.length} models.`);
    } catch (err) {
      console.error(err);
      ui.notifications.error(`Failed to load models: ${err.message}`);
    }
  }

  async #saveWithPrompt() {
    try {
      await this.submit({ preventClose: false }); // V1/V2 both call _updateObject / _onSubmit
      const confirmed = await Dialog.confirm({
        title: "Reload Foundry?",
        content: `
          <p>Your settings were saved.</p>
          <p>Reload Foundry now to apply everything?</p>
        `,
        yes: () => true,
        no: () => false,
        defaultYes: false
      });
      if (confirmed) window.location.reload();
      else ui.notifications.info("Settings saved. Reload skipped.");
    } catch (err) {
      console.error(err);
      ui.notifications.error(`Save failed: ${err.message}`);
    }
  }

  // ----- Save handler (V2 & V1 compatible) -----
  // V2 calls _onSubmit(formData, event); V1 calls _updateObject(event, formData)
  async _onSubmit(formData /*, event */) {
    // Called by V2
    await this.#persist(formData);
  }
  async _updateObject(event, formData) {
    // Called by V1
    await this.#persist(formData);
  }

  async #persist(formData) {
    const selectedModel = formData.selectedModel ?? this.state.selectedModel ?? "";
    await Promise.all([
      game.settings.set(MODULE_ID, "provider",      this.state.provider),
      game.settings.set(MODULE_ID, "openrouterKey", this.state.keys.openrouter ?? ""),
      game.settings.set(MODULE_ID, "openaiKey",     this.state.keys.openai ?? ""),
      game.settings.set(MODULE_ID, "geminiKey",     this.state.keys.gemini ?? ""),
      game.settings.set(MODULE_ID, "claudeKey",     this.state.keys.claude ?? ""),
      game.settings.set(MODULE_ID, "models",        this.state.models ?? []),
      game.settings.set(MODULE_ID, "selectedModel", selectedModel)
    ]);

    // Print provider + model
    console.log(`[${MODULE_ID}] Saved settings → provider=${this.state.provider}, model=${selectedModel}`);
    ui.notifications.info(`Saved: ${this.state.provider} → ${selectedModel}`);
  }
}

// ---------- Register settings & menu ----------
Hooks.once("init", () => {
  if (!Handlebars.helpers.eq) Handlebars.registerHelper("eq", (a, b) => a === b);

  const base = { scope: "world", config: false, restricted: true, requiresReload: false, onChange: () => {} };

  game.settings.register(MODULE_ID, "provider",      { ...base, type: String, default: "openrouter" });
  game.settings.register(MODULE_ID, "openrouterKey", { ...base, type: String, default: "", secret: true });
  game.settings.register(MODULE_ID, "openaiKey",     { ...base, type: String, default: "", secret: true });
  game.settings.register(MODULE_ID, "geminiKey",     { ...base, type: String, default: "", secret: true });
  game.settings.register(MODULE_ID, "claudeKey",     { ...base, type: String, default: "", secret: true });
  game.settings.register(MODULE_ID, "models",        { ...base, type: Array,  default: [] });
  game.settings.register(MODULE_ID, "selectedModel", { ...base, type: String, default: "" });

  game.settings.registerMenu(MODULE_ID, "providerMenu", {
    name: "Ironic Lorebook",
    label: "Configure Provider & Model",
    hint: "Choose provider, set API key, and pick a model.",
    icon: "fa-solid fa-robot",
    type: IronicLorebookProviderSettings,
    restricted: true
  });

  console.log(`[${MODULE_ID}] settings registered (V${HAS_V2 ? "2" : "1"} mode)`);
});

// Helper for runtime use
export function getLorebookRuntimeConfig() {
  const provider = game.settings.get(MODULE_ID, "provider");
  const apiKey = {
    openrouter: game.settings.get(MODULE_ID, "openrouterKey"),
    openai:     game.settings.get(MODULE_ID, "openaiKey"),
    gemini:     game.settings.get(MODULE_ID, "geminiKey"),
    claude:     game.settings.get(MODULE_ID, "claudeKey")
  }[provider];

  return {
    provider,
    apiKey,
    model: game.settings.get(MODULE_ID, "selectedModel") || "",
    models: game.settings.get(MODULE_ID, "models") || []
  };
}
