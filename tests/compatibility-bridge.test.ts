import assert from "node:assert/strict";
import test from "node:test";

import {
  findToolbarButton,
  FRONT_MATTER_TITLE_PLUGIN_ID,
  getDefaultItemDisplayName,
  getFolderSpaceTitle,
  getFrontMatterTitleResolver,
  getItemTitleTextElement,
  getRelativePathToFolderSpace,
  getSourceCustomTitle,
  isMirrorAttribute,
  isPathInsideFolder,
  MIRRORED_TITLE_ATTR,
  mirrorItemTitleText,
  normalizeState,
  ORIGINAL_TITLE_ATTR
} from "../src/compatibility-helpers.js";

test("isMirrorAttribute accurately filters non-structural data attributes", () => {
  // Should mirror third-party custom attributes
  assert.equal(isMirrorAttribute("data-icon"), true);
  assert.equal(isMirrorAttribute("data-custom-color"), true);
  assert.equal(isMirrorAttribute("data-tags"), true);

  // Should NOT mirror structural attributes
  assert.equal(isMirrorAttribute("data-path"), false);
  assert.equal(isMirrorAttribute("data-file-basename"), false);
  assert.equal(isMirrorAttribute("data-folder-path"), false);
  assert.equal(isMirrorAttribute("data-type"), false);

  // Should NOT mirror non-data attributes
  assert.equal(isMirrorAttribute("class"), false);
  assert.equal(isMirrorAttribute("id"), false);
  assert.equal(isMirrorAttribute(null), false);
});

test("findToolbarButton matches toolbar buttons semantically regardless of index order", () => {
  assert.equal(findToolbarButton(null, "file", 0), null);

  const fakeElement = {
    querySelectorAll() {
      return [
        {
          getAttribute(attr: string) {
            return attr === "aria-label" ? "Collapse all" : null;
          },
          querySelector() {
            return { getAttribute: () => "lucide-minus-square" };
          },
          innerHTML: "collapse"
        },
        {
          getAttribute(attr: string) {
            return attr === "aria-label" ? "New folder" : null;
          },
          querySelector() {
            return { getAttribute: () => "lucide-folder-plus" };
          },
          innerHTML: "folder"
        },
        {
          getAttribute(attr: string) {
            return attr === "aria-label" ? "New note" : null;
          },
          querySelector() {
            return { getAttribute: () => "lucide-file-plus" };
          },
          innerHTML: "file"
        }
      ];
    }
  } as unknown as HTMLElement;

  const fileBtn = findToolbarButton(fakeElement, "file", 0);
  const folderBtn = findToolbarButton(fakeElement, "folder", 1);

  assert.ok(fileBtn);
  assert.ok(folderBtn);
  assert.equal((fileBtn as unknown as { innerHTML: string }).innerHTML, "file");
  assert.equal((folderBtn as unknown as { innerHTML: string }).innerHTML, "folder");
});

test("normalizeState handles null, undefined, whitespace, and valid state objects", () => {
  assert.deepEqual(normalizeState(null), { folderPath: "" });
  assert.deepEqual(normalizeState(undefined), { folderPath: "" });
  assert.deepEqual(normalizeState({}) , { folderPath: "" });
  assert.deepEqual(normalizeState({ folderPath: "  " }), { folderPath: "" });
  assert.deepEqual(normalizeState({ folderPath: "Projects/Active" }), { folderPath: "Projects/Active" });
  assert.deepEqual(normalizeState({ folderPath: "  Notes/2026  " }), { folderPath: "Notes/2026" });
  // The empty path represents the vault root.
  assert.deepEqual(normalizeState({ folderPath: "" }), { folderPath: "" });
  assert.deepEqual(normalizeState({ folderPath: "Notes", viewMode: "flat" }), {
    folderPath: "Notes",
    viewMode: "flat"
  });
  assert.deepEqual(normalizeState({ folderPath: "Notes", depthMode: "two-level" }), {
    folderPath: "Notes",
    depthMode: "two-level"
  });
  assert.deepEqual(normalizeState({ folderPath: "Notes", viewMode: "unknown" }), {
    folderPath: "Notes"
  });
});

test("isPathInsideFolder accurately evaluates path boundary conditions", () => {
  assert.equal(isPathInsideFolder(null, "Projects"), false);
  assert.equal(isPathInsideFolder("Projects", null), false);
  assert.equal(isPathInsideFolder("Projects", "Projects"), true);
  assert.equal(isPathInsideFolder("Projects/SubFolder", "Projects"), true);
  assert.equal(isPathInsideFolder("Projects/SubFolder/File.md", "Projects"), true);

  // Border collision check
  assert.equal(isPathInsideFolder("Projects-archive", "Projects"), false);
  assert.equal(isPathInsideFolder("Projects-archive/File.md", "Projects"), false);

  // The vault root (empty path) contains everything
  assert.equal(isPathInsideFolder("Projects", ""), true);
  assert.equal(isPathInsideFolder("Projects/Sub/File.md", ""), true);
  assert.equal(isPathInsideFolder(null, ""), false);
  assert.equal(isPathInsideFolder("Projects", null), false);
});

test("unspecified folderPath defaults to vault root empty string", () => {
  assert.equal(normalizeState(null).folderPath, "");
  assert.equal(normalizeState(undefined).folderPath, "");
  assert.equal(normalizeState({}).folderPath, "");
});

test("getFolderSpaceTitle returns vault name for root and last segment for subfolders", () => {
  const mockApp = {
    vault: {
      getName: () => "MyVault"
    }
  } as any;

  assert.equal(getFolderSpaceTitle(mockApp, ""), "MyVault");
  assert.equal(getFolderSpaceTitle(mockApp, null), "MyVault");
  assert.equal(getFolderSpaceTitle(mockApp, undefined), "MyVault");
  assert.equal(getFolderSpaceTitle(mockApp, "Projects"), "Projects");
  assert.equal(getFolderSpaceTitle(mockApp, "Projects/Active"), "Active");
});

test("normalizeState preserves custom state while preparing for folder spaces display", () => {
  const stateWithSearch = {
    folderPath: "Projects",
    searchQuery: "compat",
    showSearch: true
  };
  const normalized = normalizeState(stateWithSearch);
  assert.equal(normalized.folderPath, "Projects");
  // ensure normalizeState correctly accepts and retains standard object properties
  assert.equal(normalized.searchQuery, "compat");
});

test("getRelativePathToFolderSpace calculates relative paths correctly for root and subfolders", () => {
  // Root scopes ("" or "/")
  assert.equal(getRelativePathToFolderSpace("docs/advanced", ""), "docs/advanced");
  assert.equal(getRelativePathToFolderSpace("docs/advanced", "/"), "docs/advanced");
  assert.equal(getRelativePathToFolderSpace("quartz/cli/templates", ""), "quartz/cli/templates");

  // Scoped folder path
  assert.equal(getRelativePathToFolderSpace("docs/advanced", "docs"), "advanced");
  assert.equal(getRelativePathToFolderSpace("quartz/cli/templates", "quartz"), "cli/templates");
  assert.equal(getRelativePathToFolderSpace("quartz/cli/templates", "quartz/cli"), "templates");

  // Identity
  assert.equal(getRelativePathToFolderSpace("docs", "docs"), "docs");
});

function createFakeTextEl(initialText: string, classes: string[] = []): HTMLElement {
  const attrs = new Map<string, string>();
  const classSet = new Set<string>(classes);
  return {
    textContent: initialText,
    classList: {
      contains: (cls: string) => classSet.has(cls)
    },
    hasAttribute: (name: string) => attrs.has(name),
    getAttribute: (name: string) => attrs.get(name) ?? null,
    setAttribute: (name: string, value: string) => {
      attrs.set(name, value);
    },
    removeAttribute: (name: string) => {
      attrs.delete(name);
    }
  } as unknown as HTMLElement;
}

test("getFrontMatterTitleResolver resolves titles via official API and respects explorer feature flag", () => {
  const mockAppEnabled = {
    plugins: {
      getPlugin: (id: string) =>
        id === FRONT_MATTER_TITLE_PLUGIN_ID
          ? {
              getDefer: () => ({
                isFeaturesReady: () => true,
                getApi: () => ({
                  getEnabledFeatures: () => ["explorer", "tab"],
                  getResolverFactory: () => ({
                    createResolver: (name: string) =>
                      name === "explorer"
                        ? {
                            resolve: (p: string) =>
                              p === "notes/20261210-id.md" ? "Readable Custom Title" : null
                          }
                        : null
                  })
                })
              })
            }
          : null
    }
  };

  const { resolver, awaitReady } = getFrontMatterTitleResolver(mockAppEnabled);
  assert.equal(awaitReady, null);
  assert.ok(resolver);
  assert.equal(resolver.resolve("notes/20261210-id.md"), "Readable Custom Title");
  assert.equal(resolver.resolve("notes/plain.md"), null);

  // Disabled explorer feature -> returns null resolver
  const mockAppDisabled = {
    plugins: {
      getPlugin: () => ({
        getDefer: () => ({
          isFeaturesReady: () => true,
          getApi: () => ({
            getEnabledFeatures: () => ["tab"],
            getResolverFactory: () => ({
              createResolver: () => ({ resolve: () => "Should Not Apply" })
            })
          })
        })
      })
    }
  };
  assert.equal(getFrontMatterTitleResolver(mockAppDisabled).resolver, null);

  // Startup deferral -> returns awaitReady callback
  const mockAppPending = {
    plugins: {
      getPlugin: () => ({
        getDefer: () => ({
          isFeaturesReady: () => false,
          awaitFeatures: () => Promise.resolve()
        })
      })
    }
  };
  const pending = getFrontMatterTitleResolver(mockAppPending);
  assert.equal(pending.resolver, null);
  assert.equal(typeof pending.awaitReady, "function");

  // Absent plugin -> safe null
  assert.deepEqual(getFrontMatterTitleResolver({}), { resolver: null, awaitReady: null });
});

test("getSourceCustomTitle detects custom display title from collapsed fileItems and ignores default or renaming items", () => {
  const customItem = {
    innerEl: createFakeTextEl("Quarterly Plan"),
    file: { path: "work/2026-q4.md", name: "2026-q4.md", basename: "2026-q4" }
  };
  assert.equal(getDefaultItemDisplayName(customItem, "work/2026-q4.md"), "2026-q4");
  assert.equal(getSourceCustomTitle(customItem, "work/2026-q4.md"), "Quarterly Plan");

  const unmodifiedItem = {
    innerEl: createFakeTextEl("2026-q4"),
    file: { path: "work/2026-q4.md", name: "2026-q4.md", basename: "2026-q4" }
  };
  assert.equal(getSourceCustomTitle(unmodifiedItem, "work/2026-q4.md"), null);

  const renamingItem = {
    selfEl: createFakeTextEl("", ["is-being-renamed"]),
    innerEl: createFakeTextEl("Editing...")
  };
  assert.equal(getSourceCustomTitle(renamingItem, "work/2026-q4.md"), null);
});

test("mirrorItemTitleText applies, restores original filename, and skips active inline rename", () => {
  const textEl = createFakeTextEl("20261210-id");
  const targetItem = { innerEl: textEl };

  // Apply custom title
  mirrorItemTitleText(targetItem, "My Friendly Title");
  assert.equal(textEl.textContent, "My Friendly Title");
  assert.equal(textEl.getAttribute(ORIGINAL_TITLE_ATTR), "20261210-id");
  assert.equal(textEl.getAttribute(MIRRORED_TITLE_ATTR), "My Friendly Title");

  // Update custom title preserves original filename
  mirrorItemTitleText(targetItem, "Updated Title");
  assert.equal(textEl.textContent, "Updated Title");
  assert.equal(textEl.getAttribute(ORIGINAL_TITLE_ATTR), "20261210-id");

  // Clearing custom title restores original filename and cleans attributes
  mirrorItemTitleText(targetItem, null);
  assert.equal(textEl.textContent, "20261210-id");
  assert.equal(textEl.hasAttribute(ORIGINAL_TITLE_ATTR), false);
  assert.equal(textEl.hasAttribute(MIRRORED_TITLE_ATTR), false);

  // Active rename must not be overwritten
  const renamingTextEl = createFakeTextEl("draft-rename");
  renamingTextEl.setAttribute("contenteditable", "true");
  mirrorItemTitleText({ innerEl: renamingTextEl }, "Should Not Clobber");
  assert.equal(renamingTextEl.textContent, "draft-rename");
});

test("getItemTitleTextElement prefers Obsidian find() helper and falls back to querySelector", () => {
  const directInner = createFakeTextEl("Direct");
  assert.equal(getItemTitleTextElement({ innerEl: directInner }), directInner);

  const foundViaFind = createFakeTextEl("ViaFind");
  const findOnlyItem = {
    titleEl: {
      find: () => foundViaFind,
      querySelector: () => {
        throw new Error("querySelector fallback should not run when find() exists");
      }
    } as unknown as HTMLElement
  };
  assert.equal(getItemTitleTextElement(findOnlyItem), foundViaFind);

  const foundViaQuery = createFakeTextEl("ViaQuery");
  const queryFallbackItem = {
    selfEl: {
      querySelector: () => foundViaQuery
    } as unknown as HTMLElement
  };
  assert.equal(getItemTitleTextElement(queryFallbackItem), foundViaQuery);

  assert.equal(getItemTitleTextElement({ titleEl: {} as HTMLElement }), null);
  assert.equal(getItemTitleTextElement(undefined), null);
});


