// scripts/data/worlds.js
const MODID = "ironic-lorebook-openrouter";
const ROOT_FOLDER = "Lorebook";
const WORLDS_FOLDER = "Worlds";

function log(...args) {
  console.log(`[${MODID}]`, ...args);
}

/** Ensure Lorebook + Worlds folders exist */
export async function ensureWorldFolders() {
  log("Ensuring Lorebook folder structure...");

  // --- Find or create the root Lorebook folder ---
  let root = game.folders.find(f => f.type === "JournalEntry" && f.name === ROOT_FOLDER && !f.parent);
  if (!root) {
    log("→ Creating root folder:", ROOT_FOLDER);
    root = await Folder.create({ name: ROOT_FOLDER, type: "JournalEntry", parent: null });
  } else {
    log("✓ Root folder found:", root.name, `(id: ${root.id})`);
  }

  // --- Find any existing Worlds folder under this root (reuse one if it exists) ---
  let worlds = game.folders.find(f =>
    f.type === "JournalEntry" &&
    f.name === WORLDS_FOLDER &&
    (f.parent?.id === root.id || f.parent === root)
  );

  // 🔎 If there are *multiple* “Worlds” folders, pick the oldest
  if (!worlds) {
    const allWorlds = game.folders.filter(f => f.type === "JournalEntry" && f.name === WORLDS_FOLDER);
    if (allWorlds.length > 0) {
      log("⚠ Multiple 'Worlds' folders exist; reusing the first one:", allWorlds[0].id);
      worlds = allWorlds[0];
    }
  }

  // Create new if none were found
  if (!worlds) {
    log("→ Creating subfolder:", WORLDS_FOLDER, "under", root.name);
    worlds = await Folder.create({
      name: WORLDS_FOLDER,
      type: "JournalEntry",
      parent: root.id
    });
  } else {
    log("✓ Worlds folder found:", worlds.name, `(id: ${worlds.id})`);
  }

  log("✓ Using Worlds folder:", worlds.name, "id:", worlds.id);
  return { root, worlds };
}


/** Create a new World journal entry under Lorebook/Worlds */
export async function createWorldEntry({ name, description = "", icon = "" }) {
  log("Creating world entry:", { name, description, icon });
  const { worlds } = await ensureWorldFolders();

  const safeName = foundry.utils.escapeHTML(name || "New World");
  const safeDesc = foundry.utils.escapeHTML(description || "");
  const bodyHtml = `<h1>${safeName}</h1>\n<p>${safeDesc}</p>`;

  const data = {
    name: name || "New World",
    img: icon || "icons/svg/book.svg",
    folder: worlds.id,
    pages: [{
      name: "Overview",
      type: "text",
      text: { content: bodyHtml, format: 1 }
    }],
    flags: {
      [MODID]: { kind: "world", icon: icon || "icons/svg/book.svg", discovery: 0 }
    }
  };

  try {
    const entry = await JournalEntry.create(data, { renderSheet: false });
    log("✓ World created successfully:", entry);
    return entry;
  } catch (err) {
    log("⚠ JournalEntry.create failed, using legacy fallback", err);
    const entry = await JournalEntry.create({
      name: name || "New World",
      img: icon || "icons/svg/book.svg",
      folder: worlds.id,
      content: bodyHtml,
      flags: { [MODID]: { kind: "world", icon: icon || "icons/svg/book.svg", discovery: 0 } }
    }, { renderSheet: false });
    log("✓ Legacy world created successfully:", entry);
    return entry;
  }
}

/** Return all world entries as lightweight objects for UI rendering */
export async function getWorlds() {
  log("Fetching all worlds...");
  const { worlds } = await ensureWorldFolders();
  const entries = game.journal.contents.filter(j => j.folder?.id === worlds.id);

  log(`→ Found ${entries.length} entries in Lorebook/Worlds`);
  const list = entries.map(j => {
    let desc = "";
    const page = j.pages?.find?.(p => p.type === "text" && p.text?.content);
    if (page?.text?.content) desc = stripHtml(page.text.content).slice(0, 240);
    else if (j.text?.content) desc = stripHtml(j.text.content).slice(0, 240);
    else if (j.content) desc = stripHtml(j.content).slice(0, 240);

    const icon = j.flags?.[MODID]?.icon || j.img || "icons/svg/book.svg";
    const obj = { id: j.id, name: j.name, description: desc, icon, flags: j.flags?.[MODID] ?? {} };
    log("↳ World:", obj);
    return obj;
  });

  log("✓ getWorlds complete.");
  return list;
}

/** Strip HTML safely */
function stripHtml(html = "") {
  return String(html).replace(/<[^>]+>/g, "").trim();
}
