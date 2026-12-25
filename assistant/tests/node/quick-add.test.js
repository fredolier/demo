// The quick-add form sends both ends of a period, not only its due date.
'use strict';
const { app } = require('./load');

(async () => {
  const a = app({ now: '2027-01-06T10:00:00' }), sent = [];
  a.run('state.spaces = []; state.space = 1; toast = () => {}');
  const input = { value: 'réunion du 3 au 5 février de 14h à 16h', focus() {} };
  const chips = { innerHTML: '', querySelectorAll: () => [] };
  const form = {
    className: '', innerHTML: '',
    classList: { toggle() {}, add() {}, remove() {}, contains: () => false },
    querySelector: s => s === '.qa-in' ? input : chips,
  };
  a.window.document = { createElement: () => form };
  a.window.fetch = async (path, opts) => {
    sent.push({ path, body: JSON.parse(opts.body) });
    return { status: 200, ok: true, text: async () => JSON.stringify({ card: { code: 'T-1' } }) };
  };
  const f = a.get('quickAdd')({ defaults: () => ({ due_date: '2027-01-06' }) });
  await f.onsubmit({ preventDefault() {} });
  same('quickAdd: a period sends its start and due dates and its time', sent, [{
    path: 'api/board',
    body: { title: 'réunion', space: 1, start_date: '2027-02-03', due_date: '2027-02-05', start_time: '14:00', end_time: '16:00' },
  }]);
  check('quickAdd: the start never follows the due date', sent.every(x => !x.body.start_date || !x.body.due_date || x.body.start_date <= x.body.due_date));
})().catch(err => check('quickAdd: the form submission completes', false, err.stack));
