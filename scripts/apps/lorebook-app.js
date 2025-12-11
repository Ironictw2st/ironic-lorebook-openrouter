const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api;

export class LorebookApp extends HandlebarsApplicationMixin(ApplicationV2) {
    static get DEFAULT_OPTIONS() {
  return foundry.utils.mergeObject(super.DEFAULT_OPTIONS, {
    id: "ironic-lorebook",
    classes: ["ironic-lorebook", "sheet"],
    position: { width: 800, height: 600 },
    window: { title: "Ironic Lorebook", resizable: true },
    actions: {
      "create-world": function () { this._onCreateWorld(); },

      // Only open when not clicking the footer area
      // In the actions object:
      "open-world": function (ev) {
        if (ev.target.closest?.(".ilb-world-actions")) return; // ignore footer clicks
        const id =
          ev.currentTarget?.dataset?.worldId ||
          ev.target?.closest?.("[data-world-id]")?.dataset?.worldId;
        console.log("[ILB] open-world", { id, target: ev.target });
        
        if (id) {
          // Open the new world view instead of journal sheet
          import("./world-view.js").then(module => {
            new module.WorldViewApp(id).render(true);
          }).catch(err => {
            console.error("[ILB] Failed to open world view", err);
            // Fallback to journal sheet
            game.journal.get(id)?.sheet?.render(true);
          });
        }
      },

      "edit-world": function (ev) {
        ev.preventDefault(); ev.stopPropagation();
        const id =
          ev.currentTarget?.dataset?.worldId ||
          ev.target?.closest?.("[data-world-id]")?.dataset?.worldId;
        console.log("[ILB] edit-world", { id, target: ev.target });
        if (!id) return ui.notifications.warn("No world id on edit.");
        this._onEditWorld(id);
      },

      "delete-world": function (ev) {
        ev.preventDefault(); ev.stopPropagation();
        const id =
          ev.currentTarget?.dataset?.worldId ||
          ev.target?.closest?.("[data-world-id]")?.dataset?.worldId;
        console.log("[ILB] delete-world", { id, target: ev.target });
        if (!id) return ui.notifications.warn("No world id on delete.");
        this._onDeleteWorld(id);
      },
    }
  });
}

    // ---------------- handlers ----------------

    async _onEditWorld(ev) {
      // robust id resolution + stop bubbling if you call this from actions map
      const id =
        ev?.currentTarget?.dataset?.worldId ||
        ev?.target?.closest?.("[data-world-id]")?.dataset?.worldId ||
        ev; // allow passing an id directly

      const doc = id && game.journal.get(id);
      if (!doc) return ui.notifications.warn("World not found.");

      try {
        const url = new URL("./world-create-dialog.js", import.meta.url).href;
        const { CreateWorldDialog } = await import(url);
        // Open the same dialog in "edit" mode
        new CreateWorldDialog({ entryId: doc.id }).render(true);
      } catch (e) {
        console.error("[ILB] edit dialog import failed", e);
        ui.notifications.error("Edit World dialog failed to open.");
      }
    }


    async _onDeleteWorld(worldId) {
      const doc = game.journal.get(worldId);
      if (!doc) return ui.notifications.warn("World not found.");
      const yes = await Dialog.confirm({
        title: game.i18n.localize("LOREBOOK.DeleteConfirmTitle") || "Delete World?",
        content: `<p>${game.i18n.format("LOREBOOK.DeleteConfirmBody", {
          name: foundry.utils.escapeHTML(doc.name)
        })}</p>`,
        yes: () => true, no: () => false, defaultYes: false
      });
      if (!yes) return;
      try {
        await doc.delete();
        console.log("[ILB] world deleted", worldId, doc.name);
        Hooks.callAll("ilb:refresh-lorebook");
        ui.notifications.info(game.i18n.format("LOREBOOK.WorldDeleted", { name: doc.name }));
      } catch (e) {
        console.error("[ILB] delete failed", e);
        ui.notifications.error("Failed to delete world.");
      }
    }


  // Build template URL from *this file’s* location:
  static PARTS = {
    body: { template: new URL("../../templates/lorebook-app.hbs", import.meta.url).pathname }
  };

  async _prepareContext() {
    let worlds = [];
    try {
      const mod = await import(new URL("../data/worlds.js", import.meta.url).href);
      const getWorlds = mod.getWorlds ?? (() => []);
      worlds = await getWorlds();
    } catch (e) {
      console.warn("[lorebook] getWorlds not available yet:", e);
    }
    return {
      isGM: game.user.isGM,
      hasWorlds: worlds.length > 0,
      worlds
    };
  }

  async _onCreateWorld() {
    try {
      const url = new URL("./world-create-dialog.js", import.meta.url).href;
      const { CreateWorldDialog } = await import(url);
      new CreateWorldDialog().render(true);
    } catch (e) {
      console.error("[lorebook] Could not open Create World dialog", e);
      ui.notifications?.error("Create World dialog failed to open. Check console.");
    }
  }


  _activateEventBindings() {
    this.#_refresh = () => this.render(true);
    Hooks.on("createJournalEntry", this.#_refresh);
    Hooks.on("updateJournalEntry", this.#_refresh);
    Hooks.on("deleteJournalEntry", this.#_refresh);
    Hooks.on("ilb:refresh-lorebook", this.#_refresh);
  }
  _deactivateEventBindings() {
    if (!this.#_refresh) return;
    Hooks.off("createJournalEntry", this.#_refresh);
    Hooks.off("updateJournalEntry", this.#_refresh);
    Hooks.off("deleteJournalEntry", this.#_refresh);
    Hooks.off("ilb:refresh-lorebook", this.#_refresh);
    this.#_refresh = null;
  }
  #_refresh = null;

  /** ApplicationV2 lifecycle */
  async _onRender() { this._activateEventBindings(); }
  async close(options) { this._deactivateEventBindings(); return super.close(options); }
}
