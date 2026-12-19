# SCRUM-16 — Phase 1 inventory and gated plan

## Scope

Phase 1 inventory completed; the user approved making every inventoried upload-entry action primary orange. Implementation and checks are recorded below.

## Inventory

| File / component | Pre-change appearance | Implemented change |
| --- | --- | --- |
| `apps/web/src/app/App.tsx` → `AppHeader` (`packages/ui/src/organisms/AppHeader/AppHeader.tsx`) | The header button defaults to `primary`; the app supplies `createActionDomain={headerUploadKind ?? "general"}`. When the active section is media-specific, `MediaPalette.css` recolors the primary button to dub/vocal/Stems-Presets colors. The action is shared across desktop/mobile and Simple/Explorer modes. | Keep the same button, accessible name, callback, and primary variant; make this upload action use the general/primary orange color independently of the selected media kind. |
| `apps/web/src/app/App.tsx` → media navigation actions (`packages/ui/src/organisms/Navigation/Navigation.tsx`, also used by `MobileNavigation`) | “Upload dub” / “Upload vocal” actions render as `primary`, but `Navigation` assigns the section's media domain. This exposes the media color in the desktop navigation and the mobile navigation menu. | Keep media colors on navigation destinations; make only the upload action general/primary orange. |
| `apps/web/src/app/App.tsx` → owned-media action groups | “Add Dub” / “Add Vocal” and “Start an upload” / “Add Stems/Presets” buttons open the upload flow. They use the default primary variant and pass the owned media kind as `actionDomain`, so media-specific sections recolor them. The all-uploads action uses `general`. | Use the general/primary orange color for upload-entry actions; preserve each callback's selected media kind. |
| `packages/ui/src/templates/SharedWithMeTemplate/SharedWithMeTemplate.tsx` | Desktop “Upload Stems/Presets” and its mobile icon action use the default primary variant with `actionDomain="stems-presets"`; the media palette can recolor both. | Keep desktop/mobile behavior and labels; use the general/primary orange color. |
| `packages/ui/src/templates/MessengerTemplate/MessengerTemplate.tsx` | “Upload New” uses `variant="primary"` and the selected share category's media domain, so the button can be dub/vocal/Stems-Presets colored. | Keep the share-category callback and use the general/primary orange color. |

The search did not find an Upload button in `apps/admin/src`. File inputs, upload-form submission buttons, upload-result dismissal controls, and buttons that share existing media are not entry-point Upload buttons in this inventory.

## Variant, overrides, and tests

- The shared `Button` defaults to `variant="primary"` in `packages/ui/src/atoms/Button/Button.tsx`. `.button--primary` in `packages/ui/src/atoms/Button/Button.css` uses `--action-primary`, `--action-primary-hover`, and `--action-primary-pressed`; `packages/tokens/src/theme.css` defines these using orange tokens.
- `packages/ui/src/foundations/MediaPalette.css` directly overrides primary-button colors for elements carrying non-general `data-action-domain` (including hover and active). It maps dub, vocal, and Stems/Presets to separate domain accents. This is the override that recolors the inventoried buttons. `DistributionSurfaces.css` has no direct primary-button or action-domain Upload override in the searched rules.
- Before the change, tests asserted primary classes, media domains, or behavior, but not computed Upload-button colors: `AppHeader.test.tsx`, `AppOpenPack.test.tsx`, `AppNavigation.test.tsx`, `MessengerTemplate.test.tsx`, `SharedWithMeTemplate.test.tsx`, and `MobileNavigation.test.tsx`. New focused assertions require the general action domain and primary class for Upload-entry buttons; no Upload-specific computed-color assertion exists.

## Approval

Approved by the user: all inventoried upload-entry actions use primary orange, including actions rendered in media-specific sections. The existing primary variant and orange tokens remain unchanged; upload actions now use the general action domain so `MediaPalette.css` does not replace their orange recipe.

## Implementation and verification

- Changed the header upload action, desktop/mobile navigation upload actions, owned-media entry actions, the received Stems/Presets upload actions, and Messenger's “Upload New” action to use the general action domain. Upload callbacks, media selection, labels, and accessibility behavior remain unchanged.
- Updated focused tests to assert primary variant/general domain while retaining behavior checks. The focused feature run passed 17 tests; the Theme and semantic-token run passed 11 tests.
- `pnpm.cmd --filter @craft/tokens build` and `pnpm.cmd --filter @craft/ui build` passed. The first web build caught an inferred string type for the navigation action domain; narrowing it with `as const` fixed it. The subsequent web and admin builds passed.
- The unfiltered changed-file test run still reports 35 failures and 164 passes, primarily existing pack-open/navigation expectations; these failures were also present in the pre-implementation run. The targeted upload tests pass.
- No browser visual/contrast check was run. The task leaves final desktop/mobile, dark/light, hover/focus/disabled review to the user.

