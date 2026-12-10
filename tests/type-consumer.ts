import { createInput, parseMapping } from '@cvit/input';
import type { ActionEvent, Mapping } from '@cvit/input';

const saved: Mapping<'bookmark' | 'seek', 'dialog'> = {
  version: 1,
  bindings: [{ action: 'bookmark', context: 'dialog', control: 'key:b' }],
};
const mapping = parseMapping(saved, { actions: ['bookmark', 'seek'], contexts: ['dialog'] });
const input = createInput({ mapping });
input.pushContext('dialog', event => {
  const action: ActionEvent<'bookmark' | 'seek', 'dialog'>['action'] = event.action;
  return action === 'bookmark' && event.phase === 'press';
});
input.pushContext('default', event => event.action === 'navigate');
// @ts-expect-error the context is not registered
input.pushContext('misspelled', () => {});
// @ts-expect-error the action is not registered
input.setMapping({ version: 1, bindings: [{ action: 'bogus', context: 'dialog', control: 'key:b' }] });
