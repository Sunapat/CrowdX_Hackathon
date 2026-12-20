# CrowdX v4: interface and workflow

Six main menu items: Overview, Events, Footfall, Sustainability, Finances, Reports. Settings sits at the top right; tablet and mobile use a bottom navigation plus More. Footfall has Overview / Cameras / History; Sustainability has Overview / Journeys / Methodology; Reports has Event report / Activity history.

- Overview: camera entries/exits are the hero, manual counts are shown separately, there are no quick actions; it shows the camera state, travel CO₂e, net and recent activity.
- Events are switched through a popover; the dataset can be changed only from Settings, and only by an operator. The demo label must stay visible.
- The existing forms, confirmations, validation, export and record correction still work. Count history shows only counts; the full report is in Activity history.
- Typography: body 16px, page title 30–40px, heading 20px, caption 14px, hero number 40–72px, controls min-height 44px; card padding 24px desktop / 18px mobile; grid gap 18px / 12px.
- The glass effect is used only for the top/bottom navigation and the event popover; data sits on opaque cards. Original design, no native Apple frameworks, no endorsement.
- No data (—) is not zero. An AI crossing is not occupancy or unique visitors. The hourly chart uses recorded timestamps (Bangkok time), not the original video time.
- Printed reports use an independent monochrome A4 layout, numbered sections, metadata, table headers, limitations, and prepared/reviewed lines. The browser supports print/PDF; page counters depend on the browser's print implementation.
- Contrast targets: 4.5:1 for normal text, 3:1 for meaningful controls and large text. The selected palette pairs pass automated checks; a full accessibility audit has not been done.

## v4.0.1: UI refinement

- Welcome: the synthetic sample is a plain text caption with no box; the label is separated from the heading by 6px. No colour-switch button is shown on Welcome/Connect; a previously chosen theme or System still applies.
- Preferences in Settings: the heading is separated from the Appearance/Language labels; after the language changes, focus returns to the same control, and a token still being typed on the Connect page is kept in the DOM only.
- Dropdowns: a native select everywhere, 14px left padding, 44px reserved on the right, an 18px chevron 14px from the right edge and vertically centred. The icon does not intercept the pointer and does not create a focus stop; forced colors use the native arrow.
- Event switcher: uses a down/up chevron and the same edge area; More closes when the user clicks outside.
- Grid adjusted with minmax(0,1fr), long numeric text, small layouts, progress, and the empty space left by the event editor when it is closed. The focus ring is kept for keyboard access.

Principles referenced from the Apple Human Interface Guidelines (not a copy of their UI):

- https://developer.apple.com/design/human-interface-guidelines/layout
- https://developer.apple.com/design/human-interface-guidelines/pop-up-buttons
- https://developer.apple.com/design/human-interface-guidelines/buttons

The 14/44/18px spacing is a CrowdX decision for the web, not a size requirement from Apple.

## v4.0.2

The Light background blends peach, mint and lavender; number headers use a pale surface and dark green ink. Dark uses muted purple and mint light on a dark base. Glass is used for navigation and controls. The Back button is always at the left edge on desktop, and sits inside the box when the width is 800px or less.
