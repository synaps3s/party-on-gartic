// Our pieces of interface, in a shadow root so Gartic's styles and ours stay apart. Gartic's own
// fonts (Black, Bold) are loaded by its page and work in here too.

(() => {
  const P = window.PartyOnGartic;

  const svg = (body, view = '0 0 24 24') => '<svg xmlns="http://www.w3.org/2000/svg" viewBox="' + view + '" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + body + '</svg>';
  const ICONS = {
    party: svg('<path d="M4 20 9 7l8 8-13 5Z"/><path d="M14 4c1.5 1 1.5 3 0 4"/><path d="M20 10c-1-1.5-3-1.5-4 0"/><path d="M18 3v.01M21 6v.01M12 2v.01"/>'),
    users: svg('<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><path d="M16 4.5a3.5 3.5 0 0 1 0 7"/><path d="M18 14.5a6.5 6.5 0 0 1 3.5 5.5"/>'),
    chevron: svg('<path d="m6 9 6 6 6-6"/>'),
    erase: svg('<path d="M18 6 6 18M6 6l12 12"/>'),
    warn: svg('<path d="M12 3 2 20h20L12 3Z"/><path d="M12 10v4M12 17v.01"/>'),
    late: svg('<circle cx="11" cy="12" r="8"/><path d="M11 8v4l2.5 2.5"/><path d="M20 3v5M17.5 5.5h5"/>'),
    copy: svg('<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>'),
    offline: svg('<path d="M2 8.8a15 15 0 0 1 4.2-2.6M22 8.8A15 15 0 0 0 10 5.1"/><path d="M5 12.5a10 10 0 0 1 3.5-2"/><path d="M8.5 16a5 5 0 0 1 5.5-.8"/><path d="M12 20h.01"/><path d="m2 2 20 20"/>'),
  };

  // the lobby tile's picture, in Gartic's colours
  const TILE = 'data:image/svg+xml,' + encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120">'
    + '<rect x="16" y="24" width="88" height="70" rx="7" fill="#fff" stroke="#301a6b" stroke-width="5"/>'
    + '<path d="M28 78c10-26 22 6 34-20s20-8 30-18" fill="none" stroke="#6e46d5" stroke-width="7" stroke-linecap="round"/>'
    + '<path d="M28 48c14-10 22 12 40 20s18 2 24-6" fill="none" stroke="#f6b73c" stroke-width="7" stroke-linecap="round"/>'
    + '<path d="M38 86 54 38" fill="none" stroke="#35c6a3" stroke-width="7" stroke-linecap="round"/>'
    + '<circle cx="20" cy="13" r="5" fill="#f25c7a"/><circle cx="104" cy="14" r="4" fill="#35c6a3"/>'
    + '<circle cx="110" cy="104" r="5" fill="#f6b73c"/><circle cx="10" cy="102" r="4" fill="#6e46d5"/>'
    + '</svg>');

  const CSS = `
    :host { all: initial; }
    * { box-sizing: border-box; }
    .ui { position: fixed; z-index: 2147483500; font-family: Bold, system-ui, sans-serif; color: #301a6b; }
    .ui svg { width: 18px; height: 18px; flex: none; }
    button { font: inherit; color: inherit; cursor: pointer; border: 0; background: none; padding: 0; }

    .banner { top: 12px; left: 50%; transform: translateX(-50%); display: flex; align-items: center; gap: 10px;
      padding: 10px 16px; max-width: min(720px, 92vw); background: #fff; border: 3px solid #301a6b; border-radius: 12px;
      box-shadow: 0 4px 0 #301a6b; font-size: 14px; line-height: 1.3; }
    .banner.solo { border-color: #c2410c; box-shadow: 0 4px 0 #c2410c; color: #7c2d12; }

    .pill { top: 12px; left: 12px; min-width: 200px; background: #fff; border: 3px solid #301a6b; border-radius: 12px; box-shadow: 0 4px 0 #301a6b; }
    .pill > button { display: flex; align-items: center; gap: 8px; width: 100%; padding: 8px 12px; font-size: 14px; }
    .pill > button span { flex: 1; text-align: left; }
    .pill.solo { border-color: #c2410c; box-shadow: 0 4px 0 #c2410c; color: #7c2d12; }
    .pill.offline { border-color: #8a83a8; box-shadow: 0 4px 0 #8a83a8; color: #5b5280; }
    .pill ul { list-style: none; margin: 0; padding: 4px 0 6px; border-top: 2px solid #ece8f7; max-height: 50vh; overflow: auto; }
    .pill li { display: flex; align-items: center; gap: 8px; padding: 5px 12px; font-size: 13px; }
    .pill li span { flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .pill li.off span { color: #a39cc0; text-decoration: line-through; }
    .pill li em { font-style: normal; font-size: 11px; color: #8a83a8; }
    .pill li button { display: flex; align-items: center; gap: 4px; padding: 3px 7px; border-radius: 6px; font-size: 11px; background: #fbe9ec; color: #a4133c; }
    .pill li button svg { width: 12px; height: 12px; }
    /* with Ps On Gartic's screen the top left is taken: bottom left, short, the list opening upwards */
    .pill.below { top: auto; bottom: 12px; min-width: 0; display: flex; flex-direction: column-reverse; }
    .pill.below ul { border-top: 0; border-bottom: 2px solid #ece8f7; min-width: 220px; }

    .late { top: 12px; left: 12px; width: 300px; background: #fff; border: 3px solid #301a6b; border-radius: 12px; box-shadow: 0 4px 0 #301a6b; padding: 8px 12px 10px; }
    .late.second { top: 64px; }
    .late.below { top: auto; bottom: 12px; }
    .late.below.second { bottom: 64px; }
    .late .head { display: flex; align-items: center; gap: 8px; font-size: 14px; }
    .late .head span { flex: 1; }
    .late .switch { min-width: 46px; padding: 3px 10px; border-radius: 20px; font-size: 12px; background: #ece8f7; color: #5b5280; }
    .late .switch.on { background: #6e46d5; color: #fff; }
    .late .link { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 8px; margin-top: 8px; padding: 6px 6px 6px 10px; border-radius: 8px; background: #f4f1fc; font-size: 12px; }
    .late .link span { flex: 1 1 140px; overflow-wrap: anywhere; line-height: 1.3; }
    .late .copy { margin-left: auto; }
    .late .copy { display: flex; align-items: center; gap: 4px; padding: 4px 9px; border-radius: 6px; background: #6e46d5; color: #fff; font-size: 12px; }
    .late .copy svg { width: 14px; height: 14px; }
    .late p { margin: 7px 0 0; font-size: 12px; line-height: 1.35; color: #5b5280; }

    .map { overflow: hidden; background: #fff; border: 3px solid #301a6b; border-radius: 10px; box-shadow: 0 4px 0 #301a6b;
      cursor: pointer; touch-action: none; user-select: none; }
    .map canvas { display: block; width: 100%; height: 100%; }
    .map .view { position: absolute; border: 2px solid #6e46d5; border-radius: 3px; background: rgba(110, 70, 213, .14); pointer-events: none; }
    .map .dot { position: absolute; width: 8px; height: 8px; margin: -4px 0 0 -4px; border-radius: 50%; background: var(--c);
      box-shadow: 0 0 0 1.5px #fff; pointer-events: none; }
    .map .level { position: absolute; right: 5px; bottom: 2px; font-size: 11px; pointer-events: none;
      text-shadow: 0 0 2px #fff, 0 0 2px #fff, 0 0 2px #fff; }

  `;

  let root = null;
  function mount() {
    if (root) return root;
    const host = document.createElement('party-on-gartic');
    root = host.attachShadow({ mode: 'open' });
    const style = document.createElement('style');
    style.textContent = CSS;
    root.append(style);
    (document.body || document.documentElement).append(host);
    return root;
  }

  function el(tag, attrs = {}, ...kids) {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (k === 'class') e.className = v;
      else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
      else if (v != null) e.setAttribute(k, v);
    }
    for (const k of kids.flat()) if (k != null) e.append(k.nodeType ? k : document.createTextNode(String(k)));
    return e;
  }
  function icon(name) {
    const s = document.createElement('span');
    s.style.display = 'contents';
    s.innerHTML = ICONS[name] || '';
    return s;
  }

  P.ui = { mount, el, icon, TILE };
})();
