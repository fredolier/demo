# A part of an assistant's interface

The scripts of a web page, plain JavaScript without a build step. `web/app/` is one script cut by subject (`web/app/README.md`),
`web/public/` holds the parts loaded when they are needed. The rules for the code are in `docs/CODE.md`; the server is not here.

- Every text a person sees is written in English through `t('…')` (`T('…')` in `web/public/`) and has its French in
  `web/public/i18n/fr.js`, under exactly the same English, with the same `{placeholders}`.
- `node tests/node/run.js`, from this folder, must print `all passed`. Tests: `tests/node/*.test.js`, helper `tests/node/load.js`.
- There is no browser and no package to install: Node and what is here.
