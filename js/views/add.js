import { h, segmented } from '../ui.js';
import * as store from '../store.js';
import { accountForm, assetForm, txForm } from '../forms.js';
import { screen } from '../components.js';
import { importForm } from './importer.js';
import { quickAssetForm } from './quickAdd.js';
import { navigate } from '../router.js';

const MODES = [
  { value: 'tx', label: 'פעולה' },
  { value: 'asset', label: 'נכס' },
  { value: 'account', label: 'חשבון' },
  { value: 'import', label: 'ייבוא' },
];

let fullAsset = false;

export function renderAdd(params) {
  const data = store.getData();
  let mode = params.get('mode');
  if (!MODES.some((m) => m.value === mode)) mode = data.assets.length ? 'tx' : data.accounts.length ? 'asset' : 'account';
  const presetAccount = params.get('account');
  const presetAsset = params.get('asset');

  const host = h('div', { class: 'add__form' });
  const seg = segmented({
    label: 'מה להוסיף', value: mode, options: MODES,
    onChange: (v) => { mode = v; history.replaceState(null, '', `#/add?mode=${v}`); paint(); },
  });

  function paint(extra = {}) {
    seg.set(mode);
    let form;
    if (mode === 'account') {
      form = accountForm({
        onSaved: (acc) => { mode = 'asset'; history.replaceState(null, '', `#/add?mode=asset&account=${encodeURIComponent(acc.id)}`); paint({ account: acc.id }); },
      });
    } else if (mode === 'import') {
      form = importForm({
        onDone: () => navigate('#/portfolio'),
        onNeedAccount: () => { mode = 'account'; history.replaceState(null, '', '#/add?mode=account'); paint(); },
      });
    } else if (mode === 'asset') {
      const common = {
        presetAccountId: extra.account ?? (store.getAccount(presetAccount) ? presetAccount : undefined),
        onSaved: (asset) => navigate(`#/asset/${encodeURIComponent(asset.id)}`),
        onNeedAccount: () => { mode = 'account'; history.replaceState(null, '', '#/add?mode=account'); paint(); },
      };
      form = fullAsset
        ? h('div', null, assetForm(common), h('button', { class: 'link link--center', type: 'button', onclick: () => { fullAsset = false; paint(); } }, 'חזרה להוספה מהירה'))
        : quickAssetForm({ ...common, onFull: () => { fullAsset = true; paint(); } });
    } else {
      form = txForm({
        assetId: undefined,
        initialType: undefined,
        presetAssetId: store.getAsset(presetAsset) ? presetAsset : undefined,
        onSaved: (tx) => navigate(`#/asset/${encodeURIComponent(tx.assetId)}`),
        onNeedAsset: () => { mode = 'asset'; history.replaceState(null, '', '#/add?mode=asset'); paint(); },
      });
    }
    host.replaceChildren(form);
  }
  paint();
  return screen({
    title: 'הוספה',
    children: [h('div', { class: 'add__seg' }, seg.el), host],
    className: 'screen--add',
  });
}
