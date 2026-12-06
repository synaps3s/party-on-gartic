const DEFAULT_SERVER = self.PARTY_SERVER || 'ws://127.0.0.1:8790';
const input = document.getElementById('server');
const note = document.getElementById('note');
const party = document.getElementById('party');

chrome.storage.local.get('server').then(({ server }) => { input.value = server || DEFAULT_SERVER; });

function save(value) {
  let v = value.trim() || DEFAULT_SERVER;
  if (/^https?:\/\//i.test(v)) v = v.replace(/^http/i, 'ws');
  if (!/^wss?:\/\//i.test(v)) v = 'wss://' + v;
  input.value = v;
  // the built-in address isn't stored, so a newer one in an update takes its place
  (v === DEFAULT_SERVER ? chrome.storage.local.remove('server') : chrome.storage.local.set({ server: v }))
    .then(() => { note.textContent = 'Saved. Reload Gartic to use it.'; });
}

document.getElementById('save').addEventListener('click', () => save(input.value));
document.getElementById('reset').addEventListener('click', () => save(DEFAULT_SERVER));
input.addEventListener('keydown', (e) => { if (e.key === 'Enter') save(input.value); });

chrome.storage.local.get('partyMode').then(({ partyMode }) => { party.checked = !!partyMode; });
party.addEventListener('change', () => {
  (party.checked ? chrome.storage.local.set({ partyMode: true }) : chrome.storage.local.remove('partyMode'))
    .then(() => { note.textContent = 'Saved. Reload Gartic to use it.'; });
});
