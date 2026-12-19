# Refine CRE8 left navigation

As a listener or creator I want to see my current collection and switch destinations quickly, without losing any of the navigation routes or controls I rely on.

Read AGENTS.md, tasks/prompts/design-quality.md and docs/developer/frontend.md. Use plans/cre8-review/CRE8-Studio.html for visual direction only. Its simplified menu omits production journeys. Preserve unfamiliar edits, including the activity shadow fix. Implement in the current repository.

## Design

1. Preserve the existing brand and collapse control. Use one continuous sidebar surface. Reduce repeated boxed buttons, heavy borders and all-caps labels. Use compact section headings, sentence-case visible labels and consistent leading icons. Preserve accessible names and tutorial anchors.
2. Keep the existing groups, order and eligibility. Use cyan for Dubs, violet for Vocals, green for Stems/Presets. Keep A-List treatment and access rules. Give each media parent a small accented icon, label and trailing chevron. Preserve the difference between expanding a group and visiting a page.
3. Indent child rows along one guide. Keep inactive rows quiet. Use a subtle tinted surface, narrow leading marker and stronger text for the current page. Do not apply a full saturated fill on hover. Expanded and current must look distinct. Retain tight focus rings and no clipped shadows.
4. Keep Communication and Messenger neutral. Right-align nonzero unread indicators and collection counts in a consistent column. Retain existing count semantics and screen-reader labels. Preserve Your space, Your Circle, profile, account actions and every conditional destination.
5. Keep header and account controls reachable on short screens. Let only the menu list scroll where supported. Reveal the active row on deep-link entry without stealing focus. Preserve desktop collapse, narrow layouts, mobile overflow, touch targets, Simple and Explorer. Leave player, upload controls and route logic alone.

## Work order

Inspect createNavigationSections in apps/web/src/app/App.tsx, packages/ui/src/organisms/Navigation/Navigation.tsx, Navigation.css, packages/ui/src/organisms/Organisms.css and packages/ui/src/foundations/NavigationPalette.css. Check overrides before editing. Start with shared styles and add minimal markup only where needed. No new dependencies, global token changes or invented destinations.

## Verification

Record the visible destinations and hrefs before and after for approved and restricted accounts. Check keyboard, focus, unread counts, long names, active versus expanded state, back/forward, legacy hashes, tutorial targeting, mobile overflow, and navigation away from a dirty upload followed by Resume. Capture before/after screenshots in both themes at desktop, tablet and phone sizes with a short-height case. Check 200% zoom. Add representative Navigation stories. Follow the build order in AGENTS.md and run Navigation, MobileNavigation, AppNavigation and AppOnboarding tests. Compare failures by test name against a fresh baseline. Preserve assertions. Report visual evidence and anything unverified.
