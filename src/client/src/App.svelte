<script lang="ts">
import { onMount } from "svelte";
import type { ApiCategory } from "../../../types/api.ts";
import Icon, { type IconName } from "./lib/Icon.svelte";
import {
  requestNotificationPermission,
  startNotifications,
} from "./lib/notifications.ts";
import { store } from "./lib/stores.svelte.ts";
import { applyTheme, getTheme, setTheme, type Theme } from "./lib/theme.ts";

let theme = $state(getTheme());
let notificationPermission = $state<"default" | "granted" | "denied">(
  "Notification" in window ? Notification.permission : "denied",
);
let filtersOpen = $state(false);
/** Whether the settings menu is open. */
let settingsOpen = $state(false);
/** Whether the floating "go to top" button is shown. */
let showGoToTop = $state(false);
let searchDraft = $state("");
/** Keys of announcements whose attachment list is expanded. */
let expandedFiles = $state(new Set<string>());
/** Keys of announcements whose link list is expanded. */
let expandedLinks = $state(new Set<string>());
/** Departments whose category drop-down is open in the filter panel. */
let expandedDepartments = $state(new Set<string>());
/** Max attachment pills shown inline before the "+N" overflow button. */
const MAX_VISIBLE_FILES = 3;

// Freeze page scrolling behind the filter panel. Compensate for the removed
// scrollbar with its measured width so the layout doesn't shift sideways.
$effect(() => {
  const html = document.documentElement;
  if (filtersOpen) {
    const scrollbarWidth = window.innerWidth - html.clientWidth;
    html.style.setProperty("--scrollbar-width", `${scrollbarWidth}px`);
    html.classList.add("filters-open");
  } else {
    html.classList.remove("filters-open");
  }
});

onMount(() => {
  applyTheme(theme);
  void store.loadParsers();
  void store.loadAnnouncements();
  startNotifications();

  // Load the next page of announcements when scrolling near the bottom.
  const onScroll = (): void => {
    showGoToTop = window.scrollY > 400;
    if (
      window.innerHeight + window.scrollY >=
      document.documentElement.scrollHeight - 400
    ) {
      void store.loadAnnouncements(true);
    }
  };
  window.addEventListener("scroll", onScroll, { passive: true });

  // Keep the theme-color meta in sync when the system theme changes.
  const query = window.matchMedia("(prefers-color-scheme: dark)");
  const onSystemThemeChange = (): void => applyTheme(theme);
  query.addEventListener("change", onSystemThemeChange);
  return () => {
    window.removeEventListener("scroll", onScroll);
    query.removeEventListener("change", onSystemThemeChange);
  };
});

function onSearchInput(event: Event): void {
  searchDraft = (event.target as HTMLInputElement).value;
}

function goToTop(): void {
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function onSearchSubmit(event: SubmitEvent): void {
  event.preventDefault();
  store.setSearch(searchDraft.trim());
}

const THEME_OPTIONS: { value: Theme; label: string; icon: IconName }[] = [
  { value: "system", label: "System", icon: "monitor" },
  { value: "light", label: "Light", icon: "sun" },
  { value: "dark", label: "Dark", icon: "moon" },
];

function selectTheme(next: Theme): void {
  theme = next;
  setTheme(next);
}

/** The switch reflects both the in-app mute and the browser permission. */
const notificationsOn = $derived(
  store.notificationsEnabled && notificationPermission === "granted",
);

const notificationLabel = $derived(
  notificationPermission === "denied"
    ? window.isSecureContext
      ? "Blocked — allow them in the browser's site settings"
      : "Blocked — this page is served over http; notifications require https"
    : notificationPermission === "default"
      ? "Allow browser notifications"
      : store.notificationsEnabled
        ? "Enabled"
        : "Muted",
);

async function onNotificationsToggle(event: Event): Promise<void> {
  const checked = (event.target as HTMLInputElement).checked;
  if (checked && notificationPermission === "default") {
    await requestNotificationPermission();
    notificationPermission =
      "Notification" in window ? Notification.permission : "denied";
  }
  store.setNotificationsEnabled(checked);
}

function formatDate(date: number): string {
  return new Date(date).toLocaleString();
}

function announcementLink(announcement: {
  url?: string;
  links?: string[];
}): string | undefined {
  return announcement.url ?? announcement.links?.[0];
}

function announcementKey(announcement: {
  id?: string;
  title: string;
  date: number;
}): string {
  return announcement.id ?? announcement.title + announcement.date;
}

function toggleFiles(key: string): void {
  const next = new Set(expandedFiles);
  if (next.has(key)) {
    next.delete(key);
  } else {
    next.add(key);
  }
  expandedFiles = next;
}

function toggleLinks(key: string): void {
  const next = new Set(expandedLinks);
  if (next.has(key)) {
    next.delete(key);
  } else {
    next.add(key);
  }
  expandedLinks = next;
}

function toggleDepartmentExpanded(name: string): void {
  const next = new Set(expandedDepartments);
  if (next.has(name)) {
    next.delete(name);
  } else {
    next.add(name);
  }
  expandedDepartments = next;
}

/** Links not already used as the title's href. */
function extraLinks(announcement: {
  url?: string;
  links?: string[];
}): string[] {
  const titleLink = announcementLink(announcement);
  const links = announcement.links ?? [];
  return titleLink ? links.filter((link) => link !== titleLink) : links;
}

/** The filter category matching an announcement's parser name, if any. */
function categoryFor(parserName: string): ApiCategory | undefined {
  for (const parser of store.parsers) {
    const category = parser.categories.find(
      (candidate) => candidate.name === parserName,
    );
    if (category) {
      return category;
    }
  }
  return undefined;
}

/** Full link for display, percent-decoded; mailto:/tel: schemes hidden. */
function fullLink(url: string): string {
  let decoded = url;
  try {
    decoded = decodeURIComponent(url);
  } catch {
    // Keep the raw string when it is not valid percent-encoding.
  }
  return decoded.replace(/^(mailto:|tel:)/i, "");
}

/** Display name for a file URL: its last path segment, decoded. */
function fileName(url: string): string {
  let path = url;
  try {
    path = new URL(url).pathname;
  } catch {
    // Not a valid absolute URL; use the raw string.
  }
  const lastSegment = path.split(/[?#]/)[0].split("/").filter(Boolean).at(-1);
  if (!lastSegment) {
    return "Attachment";
  }
  try {
    return decodeURIComponent(lastSegment);
  } catch {
    return lastSegment;
  }
}
</script>

{#if filtersOpen}
  <div class="filter-backdrop" onclick={() => (filtersOpen = false)}></div>
  <section class="filters" role="dialog" aria-label="Filters">
    <div class="filters-head">
      <h2>Filters</h2>
      <button
        type="button"
        class="icon-button"
        aria-label="Close filters"
        onclick={() => (filtersOpen = false)}
      >
        <Icon name="close" />
      </button>
    </div>
    {#if store.parsers.length === 0}
      <p class="muted">Loading parsers…</p>
    {:else}
      <ul class="departments">
        {#each store.parsers as parser (parser.name)}
          <li>
            <div class="department-row">
              <label>
                <input
                  type="checkbox"
                  checked={parser.categories.length > 0 &&
                    parser.categories.every((category) =>
                      store.selectedCategories.has(category.name),
                    )}
                  onchange={() => store.toggleDepartment(parser)}
                />
                {#if parser.categories.length === 1}
                  <a
                    href={parser.categories[0].url}
                    target="_blank"
                    rel="noreferrer"
                  >
                    {parser.label}
                  </a>
                {:else}
                  {parser.label}
                {/if}
              </label>
              {#if parser.categories.length > 1}
                <button
                  type="button"
                  class="department-caret"
                  aria-expanded={expandedDepartments.has(parser.name)}
                  aria-label={expandedDepartments.has(parser.name)
                    ? `Collapse ${parser.label} categories`
                    : `Expand ${parser.label} categories`}
                  onclick={() => toggleDepartmentExpanded(parser.name)}
                >
                  <Icon name="chevron-down" size={16} strokeWidth={2.4} />
                </button>
              {/if}
            </div>
            {#if parser.categories.length > 1 && expandedDepartments.has(parser.name)}
              <ul class="categories">
                {#each parser.categories as category (category.name)}
                  <li>
                    <label>
                      <input
                        type="checkbox"
                        checked={store.selectedCategories.has(category.name)}
                        onchange={() => store.toggleCategory(category.name)}
                      />
                      <a href={category.url} target="_blank" rel="noreferrer">
                        {category.label}
                      </a>
                    </label>
                  </li>
                {/each}
              </ul>
            {/if}
          </li>
        {/each}
      </ul>
    {/if}
    <div class="filters-foot">
      <button type="button" onclick={() => store.clearFilters()}>
        Clear filters
      </button>
      <button
        type="button"
        class="save-filter"
        onclick={() => store.saveNotifyFilter()}
        title="Notifications are only sent for the categories saved here"
      >
        {store.notifyCategories.size > 0
          ? "Update notification filter"
          : "Save notification filter"}
      </button>
    </div>
    <p class="muted filter-hint">
      {store.notifyCategories.size > 0
        ? `Notifications use the saved filter (${store.notifyCategories.size.toString()} categories).`
        : "No notification filter saved — all announcements notify."}
    </p>
  </section>
{/if}

<div class="top-bar">
  <header>
    <h1>Announcement Notifier</h1>
  <div class="header-actions">
    {#if store.unreadCount > 0}
      <span class="badge">{store.unreadCount.toString()} new</span>
    {/if}
    <button
      type="button"
      onclick={() => {
        filtersOpen = !filtersOpen;
        if (filtersOpen) {
          settingsOpen = false;
        }
      }}
    >
      Filters
    </button>
    <div class="settings-anchor">
      <button
        type="button"
        class="icon-button"
        aria-label="Settings"
        aria-expanded={settingsOpen}
        title="Settings"
        onclick={() => (settingsOpen = !settingsOpen)}
      >
        <Icon name="settings" size={22} strokeWidth={2.4} />
      </button>
      {#if settingsOpen}
        <div
          class="settings-backdrop"
          onclick={() => (settingsOpen = false)}
        ></div>
        <div class="settings-menu" role="dialog" aria-label="Settings">
          <section>
            <h3>Theme</h3>
            <div class="theme-options">
              {#each THEME_OPTIONS as option}
                <button
                  type="button"
                  aria-pressed={theme === option.value}
                  onclick={() => selectTheme(option.value)}
                >
                  <Icon name={option.icon} size={16} /> {option.label}
                </button>
              {/each}
            </div>
          </section>
          <section>
            <h3>Notifications</h3>
            <label class="switch-row">
              <input
                type="checkbox"
                checked={notificationsOn}
                disabled={notificationPermission === "denied"}
                onchange={onNotificationsToggle}
              />
              <span class="switch" aria-hidden="true"></span>
              <span class="switch-label">{notificationLabel}</span>
            </label>
          </section>
        </div>
      {/if}
    </div>
  </div>
</header>

<form class="search" onsubmit={onSearchSubmit}>
  <input
    type="search"
    placeholder="Search announcements…"
    value={searchDraft}
    oninput={onSearchInput}
  />
  <button type="submit">Search</button>
</form>
</div>

{#if store.error}
  <p class="error">{store.error}</p>
{/if}

<main>
  {#if store.loading && store.announcements.length === 0}
    <p class="muted">Loading…</p>
  {:else if store.visibleAnnouncements.length === 0}
    <p class="muted">No announcements found.</p>
  {:else}
    <ul class="announcements">
      {#each store.visibleAnnouncements as announcement (announcementKey(announcement))}
        <li class={store.isRead(announcement) ? "read" : ""}>
          <div class="announcement-head">
            {#if announcementLink(announcement)}
              <a href={announcementLink(announcement)} target="_blank" rel="noreferrer">
                {announcement.title}
              </a>
            {:else}
              <span>{announcement.title}</span>
            {/if}
            {#if !store.isBeforeFirstLogin(announcement)}
              <button
                type="button"
                class="mark-read"
                disabled={store.isRead(announcement)}
                onclick={() => announcement.id && store.markRead(announcement.id)}
              >
                {store.isRead(announcement) ? "Read" : "Mark read"}
              </button>
            {/if}
          </div>
          <div class="announcement-meta">
            {#if categoryFor(announcement.parser)}
              <a
                class="parser"
                href={categoryFor(announcement.parser)?.url}
                target="_blank"
                rel="noreferrer"
              >
                {announcement.parser}
              </a>
            {:else}
              <span class="parser">
                {store.parserMap.get(announcement.parser)?.label ?? announcement.parser}
              </span>
            {/if}
            <span>{formatDate(announcement.date)}</span>
          </div>
          {#if announcement.description && announcement.description.length > 0}
            <div class="description">
              {#each announcement.description as paragraph}
                <p>{paragraph}</p>
              {/each}
            </div>
          {/if}
          {#if announcement.files && announcement.files.length > 0}
            <div class="file-row">
              <div
                class="file-pills"
                class:expanded={expandedFiles.has(announcementKey(announcement))}
              >
                {#each expandedFiles.has(announcementKey(announcement))
                  ? announcement.files
                  : announcement.files.slice(0, MAX_VISIBLE_FILES) as file, index (index + file)}
                  <a
                    class="file-pill"
                    href={file}
                    target="_blank"
                    rel="noreferrer"
                    title={fullLink(file)}
                  >
                    {fileName(file)}
                  </a>
                {/each}
                {#if announcement.files.length > MAX_VISIBLE_FILES}
                  <button
                    type="button"
                    class="file-more"
                    aria-expanded={expandedFiles.has(announcementKey(announcement))}
                    aria-label={expandedFiles.has(announcementKey(announcement))
                      ? "Collapse attachments"
                      : `Show all ${announcement.files.length.toString()} attachments`}
                    onclick={() => toggleFiles(announcementKey(announcement))}
                  >
                    {#if expandedFiles.has(announcementKey(announcement))}
                      <Icon name="minus" size={14} />
                    {:else}
                      <Icon name="plus" size={14} />
                      {(announcement.files.length - MAX_VISIBLE_FILES).toString()}
                    {/if}
                  </button>
                {/if}
              </div>
            </div>
          {/if}
          {#if extraLinks(announcement).length > 0}
            <div class="resource-toggles">
              <button
                type="button"
                class="files-toggle"
                aria-expanded={expandedLinks.has(announcementKey(announcement))}
                onclick={() => toggleLinks(announcementKey(announcement))}
              >
                <Icon name="link" size={14} />
                {extraLinks(announcement).length.toString()}
                {extraLinks(announcement).length === 1 ? "link" : "links"}
                <span class="caret" aria-hidden="true">
                  <Icon name="chevron-down" size={12} />
                </span>
              </button>
            </div>
            {#if expandedLinks.has(announcementKey(announcement))}
              <ul class="files">
                {#each extraLinks(announcement) as link, index (index + link)}
                  <li><a href={link} target="_blank" rel="noreferrer">{fullLink(link)}</a></li>
                {/each}
              </ul>
            {/if}
          {/if}
        </li>
      {/each}
    </ul>
    {#if store.hasMore}
      {#if store.loading}
        <p class="muted load-more">Loading older announcements…</p>
      {:else}
        <button
          type="button"
          class="load-more"
          onclick={() => void store.loadAnnouncements(true)}
        >
          Load older announcements
        </button>
      {/if}
    {/if}
  {/if}
</main>

{#if showGoToTop}
  <button
    type="button"
    class="announcer-top"
    aria-label="Go to top"
    title="Go to top"
    onclick={goToTop}
  >
    <Icon name="arrow-up" size={20} />
  </button>
{/if}

<style>
  /* Banner + search stick together at the top of the page. */
  .top-bar {
    position: sticky;
    top: 0;
    z-index: 5;
    background: var(--bg);
  }

  header {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
    align-items: center;
    justify-content: space-between;
    padding: 0.75rem 1rem;
    background: var(--accent);
    color: #fff;
  }

  header h1 {
    margin: 0;
    font-size: 1.1rem;
  }

  .header-actions {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
    align-items: center;
  }

  .header-actions button {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 0.35rem;
    height: 2rem;
    padding: 0 0.65rem;
    border: 1px solid rgba(255, 255, 255, 0.4);
    border-radius: 6px;
    background: transparent;
    color: #fff;
    font-size: 0.85rem;
  }

  /* Square icon-only buttons (settings, filter close) share the same box. */
  .icon-button {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 2rem;
    height: 2rem;
    padding: 0;
    border: 1px solid var(--border);
    border-radius: 6px;
    background: transparent;
    color: var(--text);
  }

  .header-actions .icon-button {
    border-color: rgba(255, 255, 255, 0.4);
    color: #fff;
  }

  .badge {
    background: var(--unread);
    border-radius: 999px;
    padding: 0.1rem 0.6rem;
    font-size: 0.85rem;
  }

  .settings-anchor {
    position: relative;
    display: inline-flex;
  }

  .settings-backdrop {
    position: fixed;
    inset: 0;
    z-index: 1;
  }

  .settings-menu {
    position: absolute;
    top: calc(100% + 0.5rem);
    right: 0;
    z-index: 2;
    width: 16rem;
    display: flex;
    flex-direction: column;
    gap: 0.9rem;
    padding: 0.75rem;
    border: 1px solid var(--border);
    border-radius: 8px;
    background: var(--surface);
    color: var(--text);
    box-shadow: 0 4px 16px rgba(0, 0, 0, 0.25);
  }

  .settings-menu h3 {
    margin: 0 0 0.4rem;
    font-size: 0.75rem;
    text-transform: uppercase;
    letter-spacing: 0.05em;
    color: var(--muted);
  }

  .theme-options {
    display: flex;
    gap: 0.35rem;
  }

  .theme-options button {
    flex: 1;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 0.3rem;
    padding: 0.35rem 0.25rem;
    border: 1px solid var(--border);
    border-radius: 6px;
    background: transparent;
    color: var(--text);
    font-size: 0.8rem;
    white-space: nowrap;
  }

  .theme-options button[aria-pressed="true"] {
    background: var(--accent);
    border-color: var(--accent);
    color: #fff;
  }

  .switch-row {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    cursor: pointer;
  }

  .switch-row input {
    position: absolute;
    width: 1px;
    height: 1px;
    margin: -1px;
    overflow: hidden;
    clip: rect(0 0 0 0);
    white-space: nowrap;
  }

  .switch {
    position: relative;
    flex: none;
    width: 2.2rem;
    height: 1.2rem;
    border-radius: 999px;
    background: var(--border);
    transition: background 0.15s ease;
  }

  .switch::after {
    content: "";
    position: absolute;
    top: 0.15rem;
    left: 0.15rem;
    width: 0.9rem;
    height: 0.9rem;
    border-radius: 50%;
    background: #fff;
    transition: transform 0.15s ease;
  }

  .switch-row input:checked + .switch {
    background: var(--accent);
  }

  .switch-row input:checked + .switch::after {
    transform: translateX(1rem);
  }

  .switch-row input:focus-visible + .switch {
    outline: 2px solid var(--accent);
    outline-offset: 2px;
  }

  .switch-row input:disabled + .switch {
    opacity: 0.5;
  }

  .switch-label {
    font-size: 0.85rem;
    color: var(--muted);
  }

  .announcer-top {
    position: fixed;
    right: 1rem;
    bottom: 1rem;
    z-index: 6;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 2.75rem;
    height: 2.75rem;
    border-radius: 50%;
    border: 1px solid var(--border);
    background: var(--surface);
    color: var(--text);
    box-shadow: 0 2px 10px rgba(0, 0, 0, 0.25);
  }

  .announcer-top:hover {
    background: var(--accent-soft);
  }

  .filter-backdrop {
    position: fixed;
    inset: 0;
    background: rgba(0, 0, 0, 0.4);
    z-index: 10;
  }

  .filters {
    position: fixed;
    top: 0;
    right: 0;
    bottom: 0;
    width: min(420px, 100vw);
    max-height: 100dvh;
    background: var(--surface);
    border-left: 1px solid var(--border);
    z-index: 11;
    padding: 0.75rem 1rem;
    display: flex;
    flex-direction: column;
    gap: 0.75rem;
  }

  .filters-head {
    display: flex;
    justify-content: space-between;
    align-items: center;
  }

  .filters-head h2 {
    margin: 0;
    font-size: 1rem;
  }

  .filters-foot {
    display: flex;
    gap: 0.5rem;
  }

  .filters-foot button {
    flex: 1;
    padding: 0.4rem 0.6rem;
    border: 1px solid var(--border);
    border-radius: 6px;
    background: transparent;
    color: var(--text);
  }

  .filters-foot .save-filter {
    background: var(--accent);
    border-color: var(--accent);
    color: #fff;
  }

  .filter-hint {
    margin: 0;
    font-size: 0.8rem;
  }

  .load-more {
    display: block;
    margin: 0.75rem auto;
    padding: 0.4rem 0.9rem;
    border: 1px solid var(--border);
    border-radius: 6px;
    background: transparent;
    color: var(--muted);
  }

  .departments {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 0.35rem;
    flex: 1;
    min-height: 0;
    overflow-y: auto;
    overflow-x: hidden;
    overscroll-behavior: contain;
  }

  .department-row {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 0.5rem;
  }

  /* Long department names wrap instead of widening the list. */
  .department-row label {
    min-width: 0;
    overflow-wrap: anywhere;
  }

  .department-caret {
    display: inline-flex;
    align-items: center;
    border: none;
    background: none;
    color: var(--text);
    padding: 0.1rem 0.3rem;
    transition: transform 0.15s ease;
    transform: rotate(-90deg);
  }

  .department-caret[aria-expanded="true"] {
    transform: rotate(0deg);
  }

  .categories {
    list-style: none;
    margin: 0.35rem 0 0.5rem 1.5rem;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 0.25rem;
    font-size: 0.9rem;
  }

  .categories label {
    overflow-wrap: anywhere;
  }

  .search {
    display: flex;
    gap: 0.5rem;
    padding: 0.75rem 1rem;
  }

  .search input {
    flex: 1;
    padding: 0.4rem 0.6rem;
    border: 1px solid var(--border);
    border-radius: 6px;
    font: inherit;
  }

  main {
    padding: 0 1rem 2rem;
  }

  .announcements {
    list-style: none;
    margin: 0;
    padding: 0;
    display: grid;
    gap: 0.75rem;
  }

  .announcements > li {
    background: var(--surface);
    border: 1px solid var(--border);
    border-left: 4px solid var(--unread);
    border-radius: 8px;
    padding: 0.75rem;
    min-width: 0;
  }

  .announcements > li.read {
    border-left-color: var(--border);
    opacity: 0.75;
  }

  .announcement-head {
    display: flex;
    justify-content: space-between;
    gap: 0.5rem;
    align-items: baseline;
  }

  .mark-read {
    border: 1px solid var(--border);
    border-radius: 6px;
    background: var(--accent-soft);
    padding: 0.1rem 0.5rem;
    font-size: 0.8rem;
    white-space: nowrap;
  }

  .mark-read:disabled {
    cursor: default;
    opacity: 0.6;
  }

  .announcement-meta {
    display: flex;
    gap: 0.75rem;
    color: var(--muted);
    font-size: 0.85rem;
    margin-top: 0.25rem;
  }

  .description {
    margin-top: 0.5rem;
    font-size: 0.9rem;
  }

  .description p {
    margin: 0.25rem 0;
  }

  .resource-toggles {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
    margin-top: 0.5rem;
  }

  .files-toggle {
    border: 1px solid var(--border);
    border-radius: 6px;
    background: var(--accent-soft);
    padding: 0.1rem 0.5rem;
    font-size: 0.8rem;
    display: inline-flex;
    align-items: center;
    gap: 0.3rem;
    transition: background 0.15s ease, color 0.15s ease;
  }

  .files-toggle:hover {
    filter: brightness(0.95);
  }

  .files-toggle[aria-expanded="true"] {
    background: var(--accent);
    border-color: var(--accent);
    color: #fff;
  }

  .files-toggle .caret {
    display: inline-flex;
    align-items: center;
    transition: transform 0.15s ease;
    transform: rotate(-90deg);
  }

  .files-toggle[aria-expanded="true"] .caret {
    transform: rotate(0deg);
  }

  .file-row {
    display: flex;
    align-items: center;
    gap: 0.35rem;
    margin-top: 0.5rem;
  }

  /* Mobile: pills always form one horizontally scrollable row. */
  .file-pills {
    display: flex;
    flex-wrap: nowrap;
    overflow-x: auto;
    gap: 0.35rem;
    min-width: 0;
    padding-bottom: 0.3rem;
  }

  @media (min-width: 768px) {
    .file-pills {
      flex-wrap: wrap;
      overflow-x: visible;
      padding-bottom: 0;
    }

    .file-more {
      position: static;
    }
  }

  .file-pill {
    flex: none;
    border: 1px solid var(--border);
    border-radius: 999px;
    background: var(--accent-soft);
    color: var(--text);
    padding: 0.1rem 0.6rem;
    font-size: 0.8rem;
    text-decoration: none;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    max-width: 14rem;
  }

  .file-pills.expanded .file-pill {
    max-width: 18rem;
  }

  .file-pill:hover {
    filter: brightness(0.95);
  }

  .file-more {
    flex: none;
    position: sticky;
    right: 0;
    display: inline-flex;
    align-items: center;
    gap: 0.15rem;
    border: 1px solid var(--border);
    border-radius: 999px;
    background: var(--accent-soft);
    color: var(--text);
    padding: 0.1rem 0.55rem;
    font-size: 0.8rem;
    line-height: 1.2;
  }

  .file-more:hover {
    filter: brightness(0.95);
  }

  .files {
    list-style: none;
    margin: 0.5rem 0 0;
    padding: 0.4rem 0.6rem;
    border: 1px solid var(--border);
    border-radius: 6px;
    display: flex;
    flex-direction: column;
    gap: 0.25rem;
    font-size: 0.85rem;
  }

  .files li {
    overflow-wrap: anywhere;
  }

  .muted {
    color: var(--muted);
  }

  .error {
    color: #b91c1c;
    padding: 0 1rem;
  }
</style>