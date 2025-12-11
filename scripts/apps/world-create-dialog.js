// scripts/apps/world-create-dialog.js
// v13-safe dialog for Create/Edit World using ApplicationV2 (no FormApplication auto-binders)
const MODID = "ironic-lorebook-openrouter";
const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api;

export class CreateWorldDialog extends HandlebarsApplicationMixin(ApplicationV2) {
  constructor(opts = {}, ...rest) {
    super(opts, ...rest);
    this.entryId = opts.entryId ?? null;
    const j = this.entryId ? game.journal.get(this.entryId) : null;

    const firstHtml =
      j?.pages?.find(p => p.type === "text")?.text?.content ??
      j?.text?.content ??
      j?.content ?? "";

    // Fix: Check both img and flag for icon, ensure it's a string
    const existingIcon = j?.img || j?.flags?.[MODID]?.icon || "";
    
    this.ctx = {
      name: j?.name ?? "",
      icon: existingIcon || "icons/svg/book.svg", // Always have a fallback
      description: extractDescription(firstHtml, j?.name ?? ""),
      isEdit: !!this.entryId
    };
  }

  static get DEFAULT_OPTIONS() {
    return foundry.utils.mergeObject(super.DEFAULT_OPTIONS, {
      id: "ilb-world-create",
      classes: ["ironic-lorebook", "dialog"],
      position: { width: 520, height: "auto" },
      window: { title: "Create / Edit World", resizable: false },
      actions: {
        "pick-icon": function () { this._pickIcon(); },
        "save":      function () { this._save(); },
        "cancel":    function () { this.close(); }
      }
    });
  }

  static PARTS = {
    body: { template: new URL("../../templates/dialog-world-create.hbs", import.meta.url).pathname }
  };

  // ---------- Handlebars context ----------
  async _prepareContext() { return { ...this.ctx }; }

  // jQuery wrapper for ApplicationV2 root
  _$() { return this.element instanceof jQuery ? this.element : $(this.element); }

  activateListeners(html) {
    super.activateListeners?.(html);
    const $root = this._$();

    // Make sure no core auto file-picker hooks attach
    $root.find(".file-picker").removeClass("file-picker").addClass("ilb-file-picker");

    const bind = (evts, sel, fn) => $root.on(evts, sel, fn);
    bind("input.ilb change.ilb", "input[name='name']",
      ev => this.ctx.name = ev.currentTarget.value ?? "");
    bind("input.ilb change.ilb", "textarea[name='description']",
      ev => this.ctx.description = ev.currentTarget.value ?? "");
    bind("input.ilb change.ilb", "input[name='icon']",
      ev => this.ctx.icon = ev.currentTarget.value ?? "");

    // Our explicit file picker trigger
    bind("click.ilb", ".ilb-file-picker", () => this._pickIcon());
  }

  // Read live values from the form (prevents stale ctx issues)
  _readForm() {
    const $root = this._$();
    const name = ($root.find("input[name='name']").val()?.toString() ?? "").trim();
    const description = ($root.find("textarea[name='description']").val()?.toString() ?? "");
    
    // Get icon value from input
    let icon = ($root.find("input[name='icon']").val()?.toString() ?? "").trim();
    
    // For edit mode: if no icon in input, try to get from existing journal
    if (this.entryId && !icon) {
      const j = game.journal.get(this.entryId);
      icon = j?.img || j?.flags?.[MODID]?.icon || "";
    }

    this.ctx = { ...this.ctx, name, icon, description };
    return this.ctx;
  }

  _pickIcon() {
    new FilePicker({
      type: "image",
      current: this.ctx.icon || "icons/svg/book.svg",
      callback: (path) => {
        // Ensure we're getting a string path
        this.ctx.icon = String(path || "icons/svg/book.svg");
        
        // Update the input field
        const $input = this._$().find("input[name='icon']");
        $input.val(this.ctx.icon);
        
        // Don't need full re-render, just update the value
        // this.render(true); // Remove this line - it can cause issues
      }
    }).render(true);
  }

  async _save() {
    const { name, icon, description } = this._readForm();
    if (!name) return ui.notifications.warn("Enter a world name.");

    const mod = await import(new URL("../data/worlds.js", import.meta.url).href);
    const createWorldEntry = mod.createWorldEntry ?? mod.createWorld;

    if (this.entryId) {
      // ---- EDIT ----
      const j = game.journal.get(this.entryId);
      if (!j) return ui.notifications.error("World not found.");

      const htmlBody = toHtmlBody(description);
      try {
        // Update the journal name if it changed
        if (j.name !== name) {
          await j.update({ name });
        }

        // Update pages
        const page = j.pages?.find(p => p.type === "text");
        if (page) {
          await page.update({ text: { content: htmlBody, format: 1 } });
        } else if (j.pages) {
          await j.createEmbeddedDocuments("JournalEntryPage", [{
            name: "Overview",
            type: "text",
            text: { content: htmlBody, format: 1 }
          }]);
        } else {
          await j.update({ content: htmlBody });
        }

        // Fix: Only update icon if it's provided and different
        if (icon && icon !== j.img) {
          await j.update({ img: icon });
          
          // Also update the flag if you're using it
          if (j.flags?.[MODID]) {
            await j.update({ [`flags.${MODID}.icon`]: icon });
          }
        }

        Hooks.callAll("ilb:refresh-lorebook", j);
        ui.notifications.info(`World updated: ${name}`);
        this.close();
      } catch (e) {
        console.error(e);
        ui.notifications.error("Failed to update world.");
      }
      return;
    }

    // ---- CREATE ----
    try {
      // Ensure icon has a value for new entries
      const finalIcon = icon || "icons/svg/book.svg";
      const entry = await createWorldEntry({ 
        name, 
        description, 
        icon: finalIcon 
      });
      
      Hooks.callAll("ilb:refresh-lorebook", entry);
      ui.notifications.info(`World created: ${name}`);
      this.close();
    } catch (e) {
      console.error(e);
      ui.notifications.error("Failed to create world.");
    }
  }


}

/* ---------------- helpers ---------------- */

// Store ONLY the description in the page (no duplicated <h1> title)
function toHtmlBody(desc) {
  const safe = foundry.utils.escapeHTML(desc || "");
  // Simple paragraph formatting: blank line = new paragraph; single newline = <br>
  return `<p>${safe.replace(/\r\n/g, "\n")
                   .replace(/\n{2,}/g, "</p>\n<p>")
                   .replace(/\n/g, "<br/>")}</p>`;
}

// Strip HTML to plain text and drop a leading line equal to the journal name (for older entries)
function extractDescription(html = "", journalName = "") {
  const plain = String(html)
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/p>\s*<p>/gi, "\n\n")
    .replace(/<[^>]+>/g, "")
    .trim();

  const lines = plain.split(/\r?\n/);
  if (lines.length && journalName && lines[0].trim() === journalName.trim()) {
    lines.shift(); // remove old <h1> title line if present
  }
  return lines.join("\n").trim();
}
