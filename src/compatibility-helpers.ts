export const ORIGINAL_TITLE_ATTR = "data-folder-spaces-original-title";
export const MIRRORED_TITLE_ATTR = "data-folder-spaces-mirrored-title";
export const FRONT_MATTER_TITLE_PLUGIN_ID = "obsidian-front-matter-title-plugin";

export const STRUCTURAL_DATA_ATTRIBUTES = new Set([
  "data-file-basename",
  "data-file-extension",
  "data-file-name",
  "data-file-path",
  "data-folder-name",
  "data-folder-path",
  "data-folder-spaces-mirrored-icon",
  "data-folder-spaces-mirrored-title",
  "data-folder-spaces-original-title",
  "data-path",
  "data-tooltip-position",
  "data-type"
]);

export const ICON_ELEMENT_SELECTOR =
  ".obsidian-icon-folder-icon, .iconize-icon, .icon-folder-icon, [class*='icon-folder'], [class*='iconize']";

export const ITEM_TITLE_TEXT_SELECTOR =
  ".nav-file-title-content, .nav-folder-title-content, .tree-item-inner";

export interface FileExplorerItemLike {
  selfEl?: HTMLElement;
  titleEl?: HTMLElement;
  innerEl?: HTMLElement;
  file?: {
    path?: string;
    name?: string;
    basename?: string;
  };
  getTitle?: () => string;
}

export interface FrontMatterTitleResolver {
  resolve(path: string): string | null;
}

interface FrontMatterTitleApiLike {
  getResolverFactory?: () => {
    createResolver?: (name: string) => FrontMatterTitleResolver | null;
  } | null;
  getEnabledFeatures?: () => string[];
}

interface FrontMatterTitleDeferLike {
  isFeaturesReady?: () => boolean;
  awaitFeatures?: () => Promise<void>;
  getApi?: () => FrontMatterTitleApiLike | null;
}

interface FrontMatterTitlePluginLike {
  getDefer?: () => FrontMatterTitleDeferLike | null;
}

interface PluginRegistryLike {
  getPlugin?: (id: string) => unknown;
}

export interface FrontMatterTitleLookupResult {
  resolver: FrontMatterTitleResolver | null;
  awaitReady: (() => Promise<void>) | null;
}

export function getItemLabelElement(item: FileExplorerItemLike | undefined): HTMLElement | null {
  return item?.titleEl ?? item?.selfEl ?? null;
}

export function getMirrorAttributes(el: HTMLElement | undefined): Map<string, string> {
  const attributes = new Map<string, string>();
  if (!el) {
    return attributes;
  }

  for (const attribute of Array.from(el.attributes)) {
    if (isMirrorAttribute(attribute.name)) {
      attributes.set(attribute.name, attribute.value);
    }
  }

  return attributes;
}

export function isMirrorAttribute(name: string | null): boolean {
  return Boolean(name?.startsWith("data-") && !STRUCTURAL_DATA_ATTRIBUTES.has(name));
}

export function getSourceIconElement(item: FileExplorerItemLike | undefined): HTMLElement | null {
  const container = item?.selfEl ?? item?.titleEl;
  if (!container) {
    return null;
  }
  return container.querySelector<HTMLElement>(ICON_ELEMENT_SELECTOR);
}

export function mirrorIconElement(
  targetItem: FileExplorerItemLike | undefined,
  sourceIconEl: HTMLElement | null
): void {
  const targetContainer = targetItem?.selfEl ?? targetItem?.titleEl;
  if (!targetContainer) {
    return;
  }

  const existingMirrored = targetContainer.querySelector<HTMLElement>(
    "[data-folder-spaces-mirrored-icon='true']"
  );

  if (!sourceIconEl) {
    existingMirrored?.remove();
    return;
  }

  const newOuterHtml = sourceIconEl.outerHTML;

  if (existingMirrored) {
    if (existingMirrored.getAttribute("data-source-html") !== newOuterHtml) {
      const cloned = sourceIconEl.cloneNode(true) as HTMLElement;
      cloned.setAttribute("data-folder-spaces-mirrored-icon", "true");
      cloned.setAttribute("data-source-html", newOuterHtml);
      existingMirrored.replaceWith(cloned);
    }
    return;
  }

  const cloned = sourceIconEl.cloneNode(true) as HTMLElement;
  cloned.setAttribute("data-folder-spaces-mirrored-icon", "true");
  cloned.setAttribute("data-source-html", newOuterHtml);

  const innerTextEl = targetContainer.querySelector(
    ".tree-item-inner, .nav-file-title-content, .nav-folder-title-content"
  );
  if (innerTextEl) {
    targetContainer.insertBefore(cloned, innerTextEl);
  } else {
    targetContainer.appendChild(cloned);
  }
}

interface QueryableContainerLike {
  find?: (selector: string) => HTMLElement | null;
  querySelector?: (selector: string) => Element | null;
}

export function getItemTitleTextElement(item: FileExplorerItemLike | undefined): HTMLElement | null {
  if (!item) {
    return null;
  }
  if (item.innerEl) {
    return item.innerEl;
  }
  const container = item.titleEl ?? item.selfEl;
  if (!container) {
    return null;
  }
  // Prefer Obsidian's native HTMLElement.find() helper over referencing
  // DOM querySelector as a property (whose deprecated tag-name overload triggers warnings).
  const queryable: QueryableContainerLike = container;
  if (typeof queryable.find === "function") {
    return queryable.find(ITEM_TITLE_TEXT_SELECTOR) ?? null;
  }
  if (typeof queryable.querySelector === "function") {
    return queryable.querySelector(ITEM_TITLE_TEXT_SELECTOR) as HTMLElement | null;
  }
  return null;
}

export function isItemBeingRenamed(item: FileExplorerItemLike | undefined): boolean {
  if (!item) {
    return false;
  }
  const candidates = [item.selfEl, item.titleEl, getItemTitleTextElement(item)];
  for (const el of candidates) {
    if (!el) {
      continue;
    }
    if (el.classList?.contains("is-being-renamed")) {
      return true;
    }
    if (el.getAttribute?.("contenteditable") === "true") {
      return true;
    }
  }
  return false;
}

export function getDefaultItemDisplayName(
  item: FileExplorerItemLike | undefined,
  path: string
): string {
  if (item && typeof item.getTitle === "function") {
    try {
      const nativeTitle = item.getTitle();
      if (typeof nativeTitle === "string" && nativeTitle.length > 0) {
        return nativeTitle;
      }
    } catch {
      // Fallback to file metadata / path parsing below.
    }
  }
  const fileName = item?.file?.name;
  if (typeof fileName === "string" && fileName.length > 0) {
    if (fileName.toLowerCase().endsWith(".md") && typeof item?.file?.basename === "string") {
      return item.file.basename;
    }
    return fileName;
  }
  const trimmed = path.replace(/^\/+|\/+$/g, "");
  const lastSegment = trimmed.includes("/") ? trimmed.slice(trimmed.lastIndexOf("/") + 1) : trimmed;
  return lastSegment.toLowerCase().endsWith(".md") ? lastSegment.slice(0, -3) : lastSegment;
}

export function getSourceCustomTitle(
  item: FileExplorerItemLike | undefined,
  path: string
): string | null {
  if (!item || isItemBeingRenamed(item)) {
    return null;
  }
  const textEl = getItemTitleTextElement(item);
  const text = textEl?.textContent?.trim() ?? "";
  if (text.length === 0) {
    return null;
  }
  const defaultName = getDefaultItemDisplayName(item, path).trim();
  return text !== defaultName ? text : null;
}

export function getFrontMatterTitleResolver(app: unknown): FrontMatterTitleLookupResult {
  // INTERNAL API: app.plugins.getPlugin - optional third-party Front Matter Title
  // official API integration with runtime detection and graceful fallback.
  const plugins = (app as { plugins?: PluginRegistryLike } | null | undefined)?.plugins;
  if (!plugins || typeof plugins.getPlugin !== "function") {
    return { resolver: null, awaitReady: null };
  }
  let rawPlugin: unknown;
  try {
    rawPlugin = plugins.getPlugin(FRONT_MATTER_TITLE_PLUGIN_ID);
  } catch {
    return { resolver: null, awaitReady: null };
  }
  const fmtPlugin = rawPlugin as FrontMatterTitlePluginLike | null | undefined;
  if (!fmtPlugin || typeof fmtPlugin.getDefer !== "function") {
    return { resolver: null, awaitReady: null };
  }
  let defer: FrontMatterTitleDeferLike | null | undefined;
  try {
    defer = fmtPlugin.getDefer();
  } catch {
    return { resolver: null, awaitReady: null };
  }
  if (!defer) {
    return { resolver: null, awaitReady: null };
  }
  if (typeof defer.isFeaturesReady === "function" && !defer.isFeaturesReady()) {
    const awaitReady =
      typeof defer.awaitFeatures === "function"
        ? () => defer?.awaitFeatures?.() ?? Promise.resolve()
        : null;
    return { resolver: null, awaitReady };
  }
  let api: FrontMatterTitleApiLike | null | undefined;
  try {
    api = defer.getApi?.();
  } catch {
    return { resolver: null, awaitReady: null };
  }
  if (!api) {
    return { resolver: null, awaitReady: null };
  }
  const enabledFeatures = api.getEnabledFeatures?.();
  if (Array.isArray(enabledFeatures) && !enabledFeatures.includes("explorer")) {
    return { resolver: null, awaitReady: null };
  }
  let rawResolver: FrontMatterTitleResolver | null | undefined;
  try {
    rawResolver = api.getResolverFactory?.()?.createResolver?.("explorer");
  } catch {
    return { resolver: null, awaitReady: null };
  }
  if (!rawResolver || typeof rawResolver.resolve !== "function") {
    return { resolver: null, awaitReady: null };
  }
  const safeResolver: FrontMatterTitleResolver = {
    resolve(filePath: string): string | null {
      try {
        const resolved = rawResolver?.resolve(filePath);
        if (typeof resolved === "string") {
          const trimmed = resolved.trim();
          return trimmed.length > 0 ? trimmed : null;
        }
        return null;
      } catch {
        return null;
      }
    }
  };
  return { resolver: safeResolver, awaitReady: null };
}

export function mirrorItemTitleText(
  targetItem: FileExplorerItemLike | undefined,
  customTitle: string | null
): void {
  if (!targetItem || isItemBeingRenamed(targetItem)) {
    return;
  }
  const textEl = getItemTitleTextElement(targetItem);
  if (!textEl) {
    return;
  }

  const nextTitle = customTitle?.trim() ?? "";
  if (nextTitle.length > 0) {
    if (!textEl.hasAttribute(ORIGINAL_TITLE_ATTR)) {
      textEl.setAttribute(ORIGINAL_TITLE_ATTR, textEl.textContent ?? "");
    }
    if (textEl.textContent !== nextTitle) {
      textEl.textContent = nextTitle;
    }
    textEl.setAttribute(MIRRORED_TITLE_ATTR, nextTitle);
    return;
  }

  if (textEl.hasAttribute(MIRRORED_TITLE_ATTR)) {
    const originalTitle = textEl.getAttribute(ORIGINAL_TITLE_ATTR);
    if (originalTitle !== null && textEl.textContent !== originalTitle) {
      textEl.textContent = originalTitle;
    }
    textEl.removeAttribute(ORIGINAL_TITLE_ATTR);
    textEl.removeAttribute(MIRRORED_TITLE_ATTR);
  }
}

export function findToolbarButton(
  navButtonsEl: HTMLElement | null | undefined,
  kind: "file" | "folder",
  fallbackIndex: number
): HTMLElement | null {
  if (!navButtonsEl) {
    return null;
  }

  const buttons = Array.from(navButtonsEl.querySelectorAll<HTMLElement>(".clickable-icon"));

  for (const btn of buttons) {
    const label = (
      btn.getAttribute("aria-label") ??
      btn.getAttribute("data-tooltip") ??
      ""
    ).toLowerCase();

    const svgClass = (btn.querySelector("svg")?.getAttribute("class") ?? "").toLowerCase();
    const innerHTML = btn.innerHTML.toLowerCase();

    if (kind === "file") {
      const matchesFile =
        label.includes("note") ||
        label.includes("file") ||
        label.includes("筆記") ||
        label.includes("文件") ||
        label.includes("檔案") ||
        label.includes("笔记") ||
        svgClass.includes("document-plus") ||
        svgClass.includes("file-plus") ||
        innerHTML.includes("file-plus") ||
        innerHTML.includes("document-plus");

      if (matchesFile) {
        return btn;
      }
    } else if (kind === "folder") {
      const matchesFolder =
        label.includes("folder") ||
        label.includes("資料夾") ||
        label.includes("文件夹") ||
        svgClass.includes("folder-plus") ||
        innerHTML.includes("folder-plus");

      if (matchesFolder) {
        return btn;
      }
    }
  }

  return buttons[fallbackIndex] ?? null;
}

export function makeNavigable(target: unknown): boolean {
  if (!target || typeof target !== "object") {
    return false;
  }

  const anyTarget = target as {
    getRoot?: () => unknown;
    leaf?: { getRoot?: () => unknown; app?: { workspace?: unknown } };
    app?: { workspace?: unknown };
  };
  const root = anyTarget.getRoot?.() ?? anyTarget.leaf?.getRoot?.();
  const workspace =
    (anyTarget.app?.workspace as { leftSplit?: unknown; rightSplit?: unknown } | undefined) ??
    (anyTarget.leaf?.app?.workspace as { leftSplit?: unknown; rightSplit?: unknown } | undefined);

  if (workspace && root && (root === workspace.leftSplit || root === workspace.rightSplit)) {
    try {
      Object.defineProperty(target, "navigation", {
        get: () => false,
        set: () => {},
        configurable: true,
        enumerable: true
      });
      return false;
    } catch {
      (target as { navigation?: boolean }).navigation = false;
      return false;
    }
  }

  const navigableTarget = target as { navigation?: boolean };

  try {
    Object.defineProperty(target, "navigation", {
      get: () => true,
      set: () => {},
      configurable: true,
      enumerable: true
    });
    return true;
  } catch {
    try {
      navigableTarget.navigation = true;
      return Boolean(navigableTarget.navigation);
    } catch {
      return false;
    }
  }
}

export type FolderSpaceViewMode = "tree" | "flat";
export type FolderSpaceDepthMode = "one-level" | "two-level" | "all-level";
export type FolderSpaceContentMode = "folders" | "files" | "all";

export interface FolderSpaceDisplayState {
  folderPath: string;
  viewMode?: FolderSpaceViewMode;
  depthMode?: FolderSpaceDepthMode;
  contentMode?: FolderSpaceContentMode;
}

export function normalizeState(state: unknown): Record<string, unknown> & FolderSpaceDisplayState {
  const objectState =
    state && typeof state === "object" ? ({ ...(state as Record<string, unknown>) } as Record<string, unknown>) : {};

  const folderPath = objectState.folderPath;
  if (folderPath === "") {
    // The empty path represents the vault root folder.
    objectState.folderPath = "";
  } else if (typeof folderPath === "string" && folderPath.trim().length > 0) {
    objectState.folderPath = folderPath.trim();
  } else {
    objectState.folderPath = "";
  }

  if (objectState.viewMode !== "tree" && objectState.viewMode !== "flat") {
    delete objectState.viewMode;
  }

  if (
    objectState.depthMode !== "one-level" &&
    objectState.depthMode !== "two-level" &&
    objectState.depthMode !== "all-level"
  ) {
    delete objectState.depthMode;
  }

  if (
    objectState.contentMode !== "folders" &&
    objectState.contentMode !== "files" &&
    objectState.contentMode !== "all"
  ) {
    delete objectState.contentMode;
  }

  return objectState as Record<string, unknown> & FolderSpaceDisplayState;
}

export function isPathInsideFolder(path: string | null | undefined, folderPath: string | null | undefined): boolean {
  if (!path) {
    return false;
  }
  if (folderPath === "" || folderPath === "/") {
    // The vault root contains every path.
    return true;
  }
  if (!folderPath) {
    return false;
  }
  return path === folderPath || path.startsWith(`${folderPath}/`);
}

export function getRelativePathToFolderSpace(filePath: string, folderPath: string | null | undefined): string {
  if (!folderPath || folderPath === "" || folderPath === "/") {
    return filePath;
  }
  const prefix = folderPath.endsWith("/") ? folderPath : `${folderPath}/`;
  if (filePath === folderPath) {
    return filePath.split("/").pop() || filePath;
  }
  if (filePath.startsWith(prefix)) {
    return filePath.slice(prefix.length);
  }
  return filePath;
}

export function isElement(value: unknown): value is Element {
  if (!value || typeof value !== "object") {
    return false;
  }
  const maybe = value as { instanceOf?: (type: unknown) => boolean; nodeType?: number };
  if (typeof maybe.instanceOf === "function") {
    return maybe.instanceOf(Element);
  }
  return maybe.nodeType === 1;
}

export function isHTMLElement(value: unknown): value is HTMLElement {
  if (!value || typeof value !== "object") {
    return false;
  }
  const maybe = value as { instanceOf?: (type: unknown) => boolean; nodeType?: number };
  if (typeof maybe.instanceOf === "function") {
    return maybe.instanceOf(HTMLElement);
  }
  return maybe.nodeType === 1;
}

export function getFolderSpaceTitle(
  app: { vault: { getName(): string } } | null | undefined,
  folderPath: string | null | undefined
): string {
  const vaultName = app?.vault?.getName() ?? "";
  if (!folderPath || folderPath.trim() === "") {
    return vaultName;
  }

  const segments = folderPath.split("/");
  const lastSegment = segments[segments.length - 1]?.trim();
  return lastSegment || vaultName;
}

