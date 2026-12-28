# ChatGPT — Bouton Supprimer Direct

![userscript](https://img.shields.io/badge/userscript-v1.1-blue)

A trash button at the end of every conversation in the ChatGPT sidebar. One click deletes it — no menu, no confirmation dialog — and an **Annuler** button appears for eight seconds in case the click was a mistake.

## Install

1. Install [Tampermonkey](https://www.tampermonkey.net/) (Firefox, Chrome, Edge).
2. Open [chatgpt-bouton-supprimer-direct.user.js](chatgpt-bouton-supprimer-direct.user.js) and let Tampermonkey install it.
3. Reload `chatgpt.com`.

## How it works

ChatGPT's own Delete does not erase a conversation on the spot: it hides it, with `PATCH /backend-api/conversation/<id>` carrying `{"is_visible": false}`. This script makes that same call directly, which is why it needs neither the "…" menu nor the confirmation dialog — and why the undo is possible at all: the same call with `true` puts the conversation back.

The request is authenticated with the access token the page already holds, read from `/api/auth/session`. **The token stays in the script's memory, is only ever sent back to `chatgpt.com`, and is never stored, logged or displayed.** If it expires while the tab is open, the call is retried once with a fresh one.

Conversations are found by their link (`a[href^="/c/"]`), which is the most stable thing about a sidebar row, and a `MutationObserver` equips rows that arrive later as the list loads or scrolls.

## Tuning

Two constants at the top of the script, in case the button sits badly:

| Constant | Default | What it does |
| --- | --- | --- |
| `RESERVED_PX` | `34` | Width of the strip kept clear at the right end of a row, where the button lives. |
| `EDGE_GAP_PX` | `5` | Distance between the button and the right edge of that strip. |

The button is pinned to the row's **container**, not to the link. ChatGPT shrinks the link on hover to make room for its pin and "…" buttons, so a button anchored to the link slid left every time the mouse arrived. The strip is reserved by padding the container, which pushes the link *and* those buttons together and leaves the strip clear — padding the link alone was not enough, since the native buttons are its sibling and still reached the edge.

## Limits

- Deletion is **not** erasure. ChatGPT hides the conversation; OpenAI removes it for good later, on their own schedule.
- The undo only lasts as long as the toast. Once it is gone, the conversation can no longer be brought back from here.
- The script depends on two of ChatGPT's internal endpoints. They are not a public API and can change without warning; if deletion stops working, the toast says which call failed.

## History

- **v1.1** — the button no longer moves when the mouse enters a row, and ChatGPT's own pin and "…" buttons no longer cover it.
- **v1.0** — trash button at the end of each sidebar row, one-click delete through the site's own endpoint, with an eight-second undo.
