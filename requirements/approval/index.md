# Approved NeoCloud visual baseline

The product owner approved the iPhone and iPad review on 3 December 2026. Start the port from the [product requirements](../index.md) and compare the result with the [iPhone baseline](iphone.png) and [iPad baseline](ipad.png). The original [versioned approval packet](https://github.com/flying-dice/neocloud-apps/blob/bfb6c0c06ed44d9dfe0c6b226ed6769508f802b2/design/2026-12-03-migration-review/README.md) records the approval across all applications.

## Implementation comparison

- [iPhone web capture](actual/iphone.png) and [pixel difference](actual/iphone-diff.png) at 402 × 874 CSS pixels, DPR 3.
- [iPad web capture](actual/ipad.png) and [pixel difference](actual/ipad-diff.png) at 1032 × 1376 CSS pixels, DPR 2.

Browser window chrome omits the iOS status bar. Framework7 uses its iOS navbar, panel, segmented control, cards, chip, Actions, popup and toast. The board alone needs a grid and contained horizontal scroll for the approved three-lane layout and next-lane peek. Content spacing and card controls differ from the native prototype. Native VoiceOver and touch drag still need device verification.

- [Framework7 panel](https://framework7.io/docs/panel)
- [Framework7 segmented](https://framework7.io/docs/segmented)
- [Framework7 cards](https://framework7.io/docs/cards)
