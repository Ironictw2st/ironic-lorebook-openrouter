// scripts/apps/world-view.js
const MODID = "ironic-lorebook-openrouter";
const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api;

export class WorldViewApp extends HandlebarsApplicationMixin(ApplicationV2) {
  constructor(worldId, opts = {}, ...rest) {
    super(opts, ...rest);
    this.worldId = worldId;
    this.worldDoc = game.journal.get(worldId);
    
    if (!this.worldDoc) {
      ui.notifications.error("World not found!");
      this.close();
      return;
    }
  }

  static get DEFAULT_OPTIONS() {
    return foundry.utils.mergeObject(super.DEFAULT_OPTIONS, {
      id: "ilb-world-view",
      classes: ["ironic-lorebook", "world-view"],
      position: { width: 900, height: 700 },
      window: { 
        title: "World Details",
        resizable: true 
      },
      actions: {
        "open-maps": function() { this._openSection('maps'); },
        "open-kingdoms": function() { this._openSection('kingdoms'); },
        "open-regions": function() { this._openSection('regions'); },
        "open-characters": function() { this._openSection('characters'); },
        "edit-world": function() { this._editWorld(); },
        "back-to-list": function() { this._backToList(); }
      }
    });
  }

  get title() {
    return `World: ${this.worldDoc?.name || "Unknown"}`;
  }

  static PARTS = {
    body: { 
      template: new URL("../../templates/world-view.hbs", import.meta.url).pathname 
    }
  };

  async _prepareContext() {
    const doc = this.worldDoc;
    if (!doc) return {};

    // Extract description from journal pages
    let description = "";
    const page = doc.pages?.find(p => p.type === "text");
    if (page?.text?.content) {
      description = this._stripHtml(page.text.content);
    } else if (doc.content) {
      description = this._stripHtml(doc.content);
    }

    return {
      world: {
        id: doc.id,
        name: doc.name,
        icon: doc.img || "icons/svg/book.svg",
        description: description
      },
      isGM: game.user.isGM,
      sections: {
        maps: this._getSectionData('maps'),
        kingdoms: this._getSectionData('kingdoms'),
        regions: this._getSectionData('regions'),
        characters: this._getSectionData('characters')
      }
    };
  }

  _stripHtml(html = "") {
    return String(html)
        .replace(/<br\s*\/?>/gi, "\n")
        .replace(/<\/p>\s*<p>/gi, "\n\n")
        .replace(/<[^>]+>/g, "")
        .trim() // This removes leading/trailing whitespace
        .replace(/^\s*\n/gm, '') // Remove empty lines at start
        .replace(/\n\s*$/gm, ''); // Remove empty lines at end
    }

  _getSectionData(sectionType) {
    // This will be expanded later to actually fetch related data
    // For now, return placeholder data
    return {
      count: 0,
      items: []
    };
  }

  async _openSection(sectionType) {
    try {
        switch (sectionType) {
        case "maps": {
            const mod = await import("./azgaar-map-import.js");
            const AzgaarMapImport = mod.AzgaarMapImport ?? mod.default;
            if (!AzgaarMapImport) {
            ui.notifications.warn("Could not load Azgaar importer.");
            return;
            }
            new AzgaarMapImport({ worldId: this.world?.id }).render(true);
            break;
        }

        case "characters":
        case "regions":
        case "kingdoms":
            ui.notifications.info(`Opening ${sectionType} section (coming soon)`);
            break;

        default:
            ui.notifications.warn(`Unknown section: ${sectionType}`);
        }
    } catch (err) {
        console.error(err);
        ui.notifications.error("Failed to open Maps (Azgaar Import). See console for details.");
    }
}



  _editWorld() {
    import("./world-create-dialog.js").then(module => {
      new module.CreateWorldDialog({ entryId: this.worldId }).render(true);
    });
  }

  _backToList() {
    this.close();
    // Reopen the main lorebook if needed
    import("./lorebook-app.js").then(module => {
      new module.LorebookApp().render(true);
    });
  }
}