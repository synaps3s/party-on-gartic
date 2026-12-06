// Other extensions that change the drawing in ways Party doesn't know yet: with one of them on,
// that player draws alone. Recognised by what each leaves on Gartic's page (asking Chrome which
// extensions are installed takes a permission Chrome warns everyone about).
// Ps On Gartic isn't here: it draws through Gartic's own canvas, and Party goes along with it.

(() => {
  const P = window.PartyOnGartic;
  const LIST = [
    { name: 'Artist Tools', here: () => !!document.querySelector('#new-settings-btn, #new-settings-panel') },
    { name: 'Gartic Big Canvas', here: () => !!document.querySelector('#gbc-menu-btn, #gbc-ui, #gbc-overlay') },
  ];

  // the first one found, or ''
  P.others = { check: () => (LIST.find((x) => x.here()) || {}).name || '' };
})();
