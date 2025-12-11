export class AzgaarMapImport extends Application {
  static get defaultOptions() {
    return foundry.utils.mergeObject(super.defaultOptions, {
      id: "azgaar-map-import",
      classes: ["ironic-lorebook", "azgaar-import"],
      title: "Azgaar Map Import",
      width: 700,
      height: "auto",
      resizable: true
    });
  }

  constructor(options = {}) {
    super(options);
    this.worldId = options.worldId ?? null;
  }

  /** SAFELY BUILD WINDOW CONTENT */
  async getData() {
    return {
      worldId: this.worldId
    };
  }

  /** SAFELY BUILD DOM CONTENT */
  async render(force = false, options = {}) {
    const html = await super.render(force, options);

    // Build the content AFTER the window exists
    this._injectContent();
    return html;
  }

  /** Insert DOM content into the window */
  _injectContent() {
    const content = this.element.find(".window-content");
    if (!content.length) return;

    content.html(`
      <div class="azgaar-import-inner" style="display:grid; gap:1rem;">
        <p>Import an <strong>Azgaar Fantasy Map Generator</strong> export (.map or JSON).</p>

        <div class="form-group">
          <label>Azgaar File</label>
          <div class="form-fields" style="display:flex; gap:.5rem;">
            <input type="text" name="filePath" placeholder="Path to .map/.json" />
            <button type="button" class="ilb-file-picker" data-action="pick-file">
              <i class="fas fa-folder-open"></i>
            </button>
          </div>
        </div>

        <div class="form-group">
          <label>Options</label>
          <label><input type="checkbox" name="createRegions" checked /> Create Regions</label>
          <label><input type="checkbox" name="createLabels" checked /> Create Labels</label>
          <label><input type="checkbox" name="createNotes" /> Create Notes/POIs</label>
        </div>

        <footer class="sheet-footer" style="display:flex; gap:.5rem; margin-top:1rem;">
          <button class="button" data-action="import"><i class="fas fa-file-import"></i> Import</button>
          <button class="button" data-action="cancel"><i class="fas fa-times"></i> Close</button>
        </footer>
      </div>
    `);

    this._activateListeners(content);
  }

  /** Event Listeners */
  _activateListeners(html) {
    // File Picker
    html.find("[data-action='pick-file']").on("click", async () => {
      const fp = new FilePicker({
        type: "any",
        callback: (path) => {
          html.find('input[name="filePath"]').val(path);
        }
      });
      fp.render(true);
    });

    // Import
    html.find("[data-action='import']").on("click", async () => {
      const path = html.find('input[name="filePath"]').val();
      if (!path) {
        ui.notifications.warn("Select an Azgaar file first.");
        return;
      }

      ui.notifications.info("Importing Azgaar map… (stub)");
      // TODO: real parsing
    });

    // Close
    html.find("[data-action='cancel']").on("click", () => this.close());
  }
}

export default AzgaarMapImport;
