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
  <div class="node-row">
    {#if node.isParser && hasCategories}
      <label>
        <input
          type="checkbox"
          checked={allCategoriesSelected}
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
  }

  /* Long names wrap instead of widening the list. */
  .node-row label {
    min-width: 0;
    overflow-wrap: anywhere;
  }

  .node-text {
    overflow-wrap: anywhere;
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
    margin: 0.35rem 0 0.5rem 1.5rem;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 0.25rem;
    font-size: 0.9rem;
  }

  .node-children label {
    overflow-wrap: anywhere;
  }
</style>