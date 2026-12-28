// ==UserScript==
// @name         _ChatGPT - Bouton Supprimer Direct
// @namespace    chatgpt-delete-direct
// @version      1.1
// @description  Bouton "🗑" à la fin de chaque conversation de la barre latérale, pour la supprimer en un clic, avec annulation
// @updateURL    https://raw.githubusercontent.com/sisichakal/ChatGPT---Bouton-Supprimer-Direct/main/chatgpt-bouton-supprimer-direct.user.js
// @downloadURL  https://raw.githubusercontent.com/sisichakal/ChatGPT---Bouton-Supprimer-Direct/main/chatgpt-bouton-supprimer-direct.user.js
// @match        https://chatgpt.com/*
// @match        https://chat.openai.com/*
// @grant        none
// @run-at       document-end
// ==/UserScript==

(function () {
    'use strict';

    // ---------------------------------------------------------------------
    // Settings worth adjusting
    // ---------------------------------------------------------------------

    // The button sits in a strip of its own at the right edge of the row.
    // RESERVED_PX is how wide that strip is: the link is shortened by that
    // much, so ChatGPT's own hover buttons stop before it instead of pushing
    // it aside.
    const RESERVED_PX = 34;
    const EDGE_GAP_PX = 5;

    // How long the offer to undo stays on screen.
    const UNDO_MS = 8000;

    // ---------------------------------------------------------------------
    // Talking to ChatGPT
    // ---------------------------------------------------------------------

    // The site's own delete does not erase a conversation on the spot: it
    // hides it. That is why the same call with is_visible: true puts it back,
    // and why this script can offer an undo at all.
    //
    // The token below is read from the page's own session and only ever sent
    // back to chatgpt.com. It is never stored, logged or shown.
    let sToken = null;

    async function getToken(bForce) {
        if (sToken && !bForce) return sToken;
        const oResponse = await fetch('/api/auth/session', { credentials: 'include' });
        if (!oResponse.ok) throw new Error(`session HTTP ${oResponse.status}`);
        const oData = await oResponse.json();
        if (!oData || !oData.accessToken) throw new Error('aucun jeton dans la session');
        sToken = oData.accessToken;
        return sToken;
    }

    async function setVisibility(sId, bVisible) {
        // A token can expire while the tab stays open, so a refused call is
        // tried once more with a freshly fetched one before giving up.
        for (const bForce of [false, true]) {
            const sBearer = await getToken(bForce);
            const oResponse = await fetch(`/backend-api/conversation/${sId}`, {
                method: 'PATCH',
                credentials: 'include',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${sBearer}`,
                },
                body: JSON.stringify({ is_visible: bVisible }),
            });
            if (oResponse.ok) return;
            if (oResponse.status !== 401 && oResponse.status !== 403) {
                throw new Error(`HTTP ${oResponse.status}`);
            }
            sToken = null;
        }
        throw new Error('authentification refusée');
    }

    // ---------------------------------------------------------------------
    // The toast, which is also the undo
    // ---------------------------------------------------------------------

    let oToast = null;
    let nToastTimer = 0;

    function hideToast() {
        clearTimeout(nToastTimer);
        if (oToast) {
            oToast.remove();
            oToast = null;
        }
    }

    /**
     * @param {string}        sText    Message shown to the user.
     * @param {Function|null} fnUndo   Called if the user asks to undo.
     * @param {boolean}       bError   Colours the toast as a failure.
     */
    function showToast(sText, fnUndo, bError) {
        hideToast();

        oToast = document.createElement('div');
        oToast.style.cssText = `
            position: fixed;
            left: 50%;
            bottom: 24px;
            transform: translateX(-50%);
            display: flex;
            align-items: center;
            gap: 14px;
            max-width: 90vw;
            padding: 10px 16px;
            border-radius: 10px;
            border: 1px solid ${bError ? '#b91c1c' : 'rgba(255,255,255,0.14)'};
            background: ${bError ? '#2b1111' : '#1f1f1f'};
            color: #f3f4f6;
            font: 14px/1.4 system-ui, -apple-system, sans-serif;
            box-shadow: 0 8px 24px rgba(0,0,0,0.45);
            z-index: 2147483647;
        `;

        const oLabel = document.createElement('span');
        oLabel.textContent = sText;
        oToast.appendChild(oLabel);

        if (fnUndo) {
            const oUndo = document.createElement('button');
            oUndo.textContent = 'Annuler';
            oUndo.style.cssText = `
                flex: none;
                padding: 4px 12px;
                border: none;
                border-radius: 6px;
                background: #10a37f;
                color: #fff;
                font: inherit;
                font-weight: 600;
                cursor: pointer;
            `;
            oUndo.addEventListener('click', () => {
                hideToast();
                fnUndo();
            });
            oToast.appendChild(oUndo);
        }

        document.body.appendChild(oToast);
        nToastTimer = setTimeout(hideToast, bError ? UNDO_MS * 2 : UNDO_MS);
    }

    // ---------------------------------------------------------------------
    // The button on each row
    // ---------------------------------------------------------------------

    const ICON = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path><line x1="10" y1="11" x2="10" y2="17"></line><line x1="14" y1="11" x2="14" y2="17"></line></svg>`;

    function conversationIdOf(oRow) {
        const aMatch = (oRow.getAttribute('href') || '').match(/\/c\/([0-9a-f-]{36})/i);
        return aMatch ? aMatch[1] : null;
    }

    async function onDelete(oHost, sId, oButton) {
        oButton.disabled = true;

        // The whole row goes, not just the link: the button lives in the
        // container, so hiding the link alone would leave an empty strip
        // with a trash can in it. It is put back if the call fails.
        const sPreviousDisplay = oHost.style.display;
        oHost.style.display = 'none';

        try {
            await setVisibility(sId, false);
        } catch (oError) {
            oHost.style.display = sPreviousDisplay;
            oButton.disabled = false;
            showToast(`Suppression impossible : ${oError.message}`, null, true);
            return;
        }

        // Leaving the deleted conversation open would show a chat that is no
        // longer in the list.
        if (location.pathname === `/c/${sId}`) {
            history.pushState({}, '', '/');
            window.dispatchEvent(new PopStateEvent('popstate'));
        }

        showToast('Conversation supprimée', async () => {
            try {
                await setVisibility(sId, true);
                oHost.style.display = sPreviousDisplay;
                oButton.disabled = false;
                showToast('Conversation rétablie', null, false);
            } catch (oError) {
                showToast(`Rétablissement impossible : ${oError.message}`, null, true);
            }
        }, false);
    }

    function decorate(oRow) {
        if (oRow.dataset.suppressionDirecte) return;
        const sId = conversationIdOf(oRow);
        if (!sId) return;
        oRow.dataset.suppressionDirecte = '1';

        // The link itself is the wrong thing to anchor to: ChatGPT shrinks it
        // on hover to make room for its pin and "..." buttons, which dragged
        // the button left every time the mouse arrived. The row's container
        // keeps its width, so that is what the button is pinned to.
        //
        // The container is only trusted when it holds this one conversation.
        // Were it the whole list, every button would pile up in one corner.
        let oHost = oRow.parentElement;
        if (!oHost || oHost.querySelectorAll('a[href^="/c/"]').length !== 1) {
            oHost = oRow;
        }
        if (getComputedStyle(oHost).position === 'static') {
            oHost.style.position = 'relative';
        }

        // The strip is reserved on the container, not on the link. Shortening
        // the link alone was not enough: ChatGPT's buttons are a sibling of
        // the link, so they still reached the right edge and covered the
        // trash. Padding the container pushes the link and those buttons
        // together, and the strip is left clear.
        const nPadding = parseFloat(getComputedStyle(oHost).paddingRight) || 0;
        oHost.style.paddingRight = `${nPadding + RESERVED_PX}px`;

        const oButton = document.createElement('button');
        oButton.type = 'button';
        oButton.className = 'suppression-directe';
        oButton.title = 'Supprimer cette conversation';
        oButton.setAttribute('aria-label', 'Supprimer cette conversation');
        oButton.innerHTML = ICON;
        oButton.style.cssText = `
            position: absolute;
            right: ${EDGE_GAP_PX}px;
            top: 50%;
            transform: translateY(-50%);
            display: flex;
            align-items: center;
            justify-content: center;
            width: 24px;
            height: 24px;
            padding: 0;
            border: none;
            border-radius: 6px;
            background: transparent;
            color: #9ca3af;
            cursor: pointer;
            opacity: 0.75;
            z-index: 5;
        `;

        oButton.addEventListener('mouseenter', () => {
            oButton.style.opacity = '1';
            oButton.style.color = '#ef4444';
            oButton.style.background = 'rgba(239, 68, 68, 0.12)';
        });
        oButton.addEventListener('mouseleave', () => {
            oButton.style.opacity = '0.75';
            oButton.style.color = '#9ca3af';
            oButton.style.background = 'transparent';
        });

        // The row is a link, and ChatGPT navigates on the press rather than on
        // the click, so the press has to be stopped as well.
        ['pointerdown', 'mousedown'].forEach(sType => {
            oButton.addEventListener(sType, e => e.stopPropagation());
        });
        oButton.addEventListener('click', e => {
            e.preventDefault();
            e.stopPropagation();
            onDelete(oHost, sId, oButton);
        });

        oHost.appendChild(oButton);
    }

    // ---------------------------------------------------------------------
    // Keeping up with the sidebar
    // ---------------------------------------------------------------------

    function scan() {
        document.querySelectorAll('a[href^="/c/"]').forEach(decorate);
    }

    // A short timer rather than requestAnimationFrame: animation frames are
    // throttled while the tab is in the background, which would leave rows
    // that arrived meanwhile without a button until the tab came forward.
    let nScanTimer = 0;
    function queueScan() {
        clearTimeout(nScanTimer);
        nScanTimer = setTimeout(scan, 50);
    }

    // The sidebar is rebuilt as conversations load, are renamed or scroll into
    // view, so there is no single container worth watching. Watching the whole
    // body is fine because the work done per change is one querySelectorAll,
    // and several changes in a frame are answered once.
    new MutationObserver(queueScan).observe(document.body, {
        childList: true,
        subtree: true,
    });

    scan();
})();
