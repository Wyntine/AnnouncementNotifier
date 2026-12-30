<script lang="ts">
import type { ApiNode } from "../../../../types/api.ts";
import FilterNode from "./FilterNode.svelte";
import Icon from "./Icon.svelte";
import { store } from "./stores.svelte.ts";

let {
  node,
  expanded,
  onToggle,
}: {
  node: ApiNode;
  /** Keys of expanded nodes, shared across the whole tree. */
  expanded: Set<string>;
  onToggle: (name: string) => void;
} = $props();

const isOpen = $derived(expanded.has(node.name));
const label = $derived(node.label[store.lang]);
const hasCategories = $derived(node.categories.length > 0);
const allCategoriesSelected = $derived(
  hasCategories &&
    node.categories.every((category) =>
      store.selectedCategories.has(category.name),
    ),
);
/** Some but not all categories selected: show the dash state. */
const indeterminate = $derived(
  hasCategories &&
    !allCategoriesSelected &&
    node.categories.some((category) =>
      store.selectedCategories.has(category.name),
    ),
);
/** Expandable when it has child nodes or more than one category. */
const canExpand = $derived(
  node.children.length > 0 || node.categories.length > 1,
);
/** A lone category with nothing nested renders the row as a link. */
const singleCategory = $derived(
  hasCategories && node.children.length === 0 ? node.categories[0] : undefined,
);
</script>

<li class="filter-node" class:is-group={!node.isParser}>
  <div class="node-row" class:is-checked={allCategoriesSelected}>
    {#if node.isParser && hasCategories}
      <label>
        <input
          type="checkbox"
          checked={allCategoriesSelected}
          indeterminate={indeterminate}
          onchange={() => store.toggleDepartment(node)}
        />
        {#if singleCategory}
          <a href={singleCategory.url} target="_blank" rel="noreferrer">
            {label}
          </a>
        {:else}
          {label}
        {/if}
      </label>
    {:else}
      <span class="node-text">{label}</span>
    {/if}
    {#if canExpand}
      <button
        type="button"
        class="node-caret"
        data-node={node.name}
        aria-expanded={isOpen}
        aria-label={isOpen ? `Collapse ${label}` : `Expand ${label}`}
        onclick={() => onToggle(node.name)}
      >
        <Icon name="chevron-down" size={16} strokeWidth={2.4} />
      </button>
    {/if}
  </div>
  {#if isOpen}
    <ul class="node-children">
      {#each node.categories as category (category.name)}
        <li>
          <div
            class="node-row"
            class:is-checked={store.selectedCategories.has(category.name)}
          >
            <label>
              <input
                type="checkbox"
                checked={store.selectedCategories.has(category.name)}
                onchange={() => store.toggleCategory(category.name)}
              />
              <a href={category.url} target="_blank" rel="noreferrer">
                {category.label[store.lang]}
              </a>
            </label>
          </div>
        </li>
      {/each}
      {#each node.children as child (child.name)}
        <FilterNode node={child} {expanded} {onToggle} />
      {/each}
    </ul>
  {/if}
</li>

<style>
  .filter-node {
    min-width: 0;
  }

  .node-row {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 0.5rem;
    border-radius: 6px;
  }

  .node-row.is-checked {
    background: var(--accent-soft);
  }

  /* Hover last so it also gives feedback on checked rows. */
  .node-row:hover {
    background: color-mix(in srgb, var(--text) 6%, transparent);
  }

  /* Checkbox and text share one line; long names wrap instead of widening. */
  .node-row label {
    display: inline-flex;
    align-items: center;
    gap: 0.5rem;
    min-width: 0;
    overflow-wrap: anywhere;
  }

  /* Label-only rows reserve the checkbox slot so every label aligns. */
  .node-text {
    padding-left: 1.5rem;
    overflow-wrap: anywhere;
  }

  .node-row input[type="checkbox"] {
    appearance: none;
    flex: none;
    width: 1rem;
    height: 1rem;
    margin: 0;
    border: 1.5px solid var(--border);
    border-radius: 4px;
    background: var(--surface);
    display: inline-grid;
    place-content: center;
    cursor: pointer;
    transition:
      background 0.12s ease,
      border-color 0.12s ease;
  }

  .node-row input[type="checkbox"]::before {
    content: "";
    width: 0.6rem;
    height: 0.6rem;
    transform: scale(0);
    transition: transform 0.1s ease-in-out;
    background: #fff;
    clip-path: polygon(14% 44%, 0 60%, 38% 100%, 100% 18%, 84% 4%, 38% 68%);
  }

  .node-row input[type="checkbox"]:hover {
    border-color: var(--muted);
  }

  .node-row input[type="checkbox"]:checked {
    background: var(--accent);
    border-color: var(--accent);
  }

  .node-row input[type="checkbox"]:checked::before {
    transform: scale(1);
  }

  /* Partial selection: accent fill with a white dash instead of the tick. */
  .node-row input[type="checkbox"]:indeterminate {
    background: var(--accent);
    border-color: var(--accent);
  }

  .node-row input[type="checkbox"]:indeterminate::before {
    transform: scale(1);
    clip-path: polygon(0 42%, 100% 42%, 100% 58%, 0 58%);
  }

  .node-row input[type="checkbox"]:focus-visible {
    outline: 2px solid var(--unread);
    outline-offset: 2px;
  }

  .node-caret {
    display: inline-flex;
    align-items: center;
    border: none;
    background: none;
    color: var(--text);
    padding: 0.1rem 0.3rem;
    transition: transform 0.15s ease;
    transform: rotate(-90deg);
  }

  .node-caret[aria-expanded="true"] {
    transform: rotate(0deg);
  }

  .node-children {
    list-style: none;
    margin: 0.35rem 0 0 1.5rem;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 0.25rem;
    font-size: 0.9rem;
  }
</style>