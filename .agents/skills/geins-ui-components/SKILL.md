---
name: geins-ui-components
description: "Conventions for adding or modifying UI components in Geins Studio (shadcn-vue primitives + app-level components). Use when creating components, understanding naming conventions, or working with shadcn-vue. Also use it to decide whether a UI part can reuse a shared component. Trigger on: reuse, one-off, custom UI, hand-rolled, component, shadcn, UI component, add component, ContentEditCard, FormGrid, SelectorPanel, component naming, component conventions."
---

# Geins Studio — UI Component Conventions

Add or modify UI components in a way that matches project conventions and avoids drift. See `APP.md` → "Component Conventions" for the canonical reference.

## Reuse first

Every one-off part makes the app bigger and drifts out of line with the rest. So a new component, or a part that only one page or panel would use, is the user's decision, never yours.

1. **Look it up.** Start with "Which component for what" below, then `docs/components/` and a grep for the closest existing page. shadcn-vue primitives count.
2. **Fits** → use it as it is, even when the prototype draws it a little differently.
3. **Almost fits** → extending it is the default, not copying it. A small backwards-compatible prop, slot or column type is yours to add. Anything that changes how it looks or works elsewhere → stop and ask.
4. **Nothing fits** → stop and ask before writing it.

**Counts as one-off:**

- a component, panel, dialog, list, pick list or menu with its own markup that only one place uses
- a copy of a shared component with changes
- markup for something a shared component already does (tooltip, row menu, empty or error state, bordered switch row)
- a table with every column written by hand
- the same markup pasted into a second file: propose a shared component instead

**Doesn't count:** a page's own card or panel that only puts shared components together, a single special column on top of `getColumns()`, and composables or utils without UI.

**How to ask.** Stop before writing the part (`AskUserQuestion`, or end the turn with the question), and give:

- what is needed, and where in the prototype it comes from
- the closest shared component, and exactly what it lacks
- your recommendation: use it as is (the design changes) / extend it / build a new shared component / build a one-off

Record the answer in the Linear issue's UI parts table, so nobody asks again (no issue → put it in the reviewer's brief), and list it under **Custom UI** in the summary and the PR. When the prototype drew something Studio already has, say so in plain words: the user takes that back to the designer. Never edit `studio-prototypes`.

## Rules

- **shadcn-vue primitives** live in `app/components/ui/` — install via CLI (`npx shadcn-vue@latest add`), never create manually.
- **Component filenames** must include the full directory path prefix — the filename IS the component name. Example: `app/components/content/edit/ContentEditCustomerPanel.vue` → auto-imported as `ContentEditCustomerPanel`.
- **Never modify UI primitives** in `app/components/ui/` for mode-specific styling.

## Which component for what

Props and examples are on each component's page in `docs/components/`.

| You need | Use |
|----------|-----|
| Page title, actions, tabs | `ContentHeader`, `ContentActionBar`, `ContentEditTabs` |
| Edit page layout | `ContentEditWrap` → `ContentEditMain` → `ContentEditMainContent` + `ContentEditSummary` |
| Section on an edit page | `ContentEditCard` (`#header-action` slot) |
| Page inside a tab, opened from a list | `ContentEditSubPage` + `useSubPage` |
| Card elsewhere | `ContentSection`, or `ContentCard` + `ContentCardHeader` |
| Form layout | `FormGridWrap` + `FormGrid` (`design`: `"1"`, `"1+1"`, `"1+1+1"`, `"2+1+1"`, …) |
| Pick one from a list | `FormInputSelectSearch` (country, language and market variants exist) |
| Pick several, or free tags | `FormInputTagsSearch` (`FormInputChannels`, `FormInputLanguages`) |
| Tick several in a visible list, each with a second line, some maybe locked | `FormInputPickList` |
| Text with suggestions | `FormInputCombobox` |
| Choice where each option has a description | `FormInputRadioCards` |
| Switch row for an on/off form field | `FormItemSwitch` |
| Switch row with content that unfolds, or a lock | `ContentSwitch` |
| Read-only value with a lock | `FormInputLocked` |
| Read-only label and value rows | `ContentDataList` |
| Any table, also in cards and panels | `TableView` + `useColumns` (`geins-table-patterns`) |
| Pagination for a list that isn't a table | `PaginationBar` |
| List filters / bulk actions | `ListFilterBar` + `ListFilterSheet` / `ListBulkBar` + `ListBulkActionSheet` |
| Quick add from a search field | `SelectorQuickAdd` (companies: `CompanyQuickAdd`) |
| Browse and pick in a wide panel | `SelectorPanel`, with its box `SelectorSelection` (products, categories, brands and SKUs; for other entities pass your own `lists`) |
| Picked items as tags | `SelectorTags` + `Tag` |
| Edit in a side panel | `PanelEdit` |
| Address: show / form / edit in a panel | `ContentAddressDisplay` / `ContentAddressForm` / `ContentEditAddressPanel` |
| Order or quotation totals | `ContentPriceSummary` |
| Confirm a delete | `DialogDelete` |
| Status / tag / other label | `StatusBadge` / `Tag` / `Badge` |
| Inline message | `Feedback` |
| Hover text | `ContentTextTooltip` |
| Icon and text button | `ButtonIcon` |
| Empty or error state outside a table | `Empty` |
| Loading | `Skeleton`, `AppLoader` |
| Change history | `ContentChangelog` |
| Joined inputs or buttons | `InputGroup` + `InputGroupAddon`, `ButtonGroup` |

Missing a component here? Add its row in the PR that adds the component.

## Common patterns

- **Labeled value sections** in read-only cards: `<p class="text-muted-foreground mb-1 text-xs font-medium">` for label, `<p class="text-sm">` for value, `'-'` as fallback.
- **Two-column layouts** in cards: `<div class="grid grid-cols-2 gap-4">` with `border-t pt-4` for separation.

## Verify

- Component auto-import name matches what you expect.
- `pnpm lint:check && pnpm typecheck` passes.
