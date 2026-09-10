// Render the real component with isolated state; never call auth, payment or AI services.
const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const ts = require('typescript');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
function compile(file, load = require) {
  const context = { exports: {}, require: load };
  const source = fs.readFileSync(file, 'utf8').replaceAll('import.meta.env.DEV', 'false');
  vm.runInNewContext(ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true },
  }).outputText, context);
  return context.exports;
}
// Use the platform's actual language configuration and translation bundles.
const { default: i18n, SUPPORTED_LANGUAGES } = compile('src/i18n.ts', name => {
  if (name.startsWith('./locales/')) return JSON.parse(fs.readFileSync(`src/${name.slice(2)}`, 'utf8'));
  return require(name);
});
const app = compile('src/shared/lib/companyIncorporation.ts');
let stateOverrides, hookIndex;
const hooks = { ...React, useEffect: () => {}, useRef: value => ({ current: value }), useState: initial => {
  const index = hookIndex++;
  return [Object.hasOwn(stateOverrides, index) ? stateOverrides[index] : initial, () => {}];
} };
const { CompanyIncorporationWizard } = compile('src/client/components/CompanyIncorporationWizard.tsx', name => {
  if (name === 'react') return hooks;
  if (name === 'react-i18next') return { useTranslation: () => ({ t: i18n.t.bind(i18n), i18n }) };
  if (name.endsWith('/companyIncorporation')) return app;
  if (name.endsWith('/AuthContext')) return { useClientAuth: () => ({ user: { id: 'render-only' } }) };
  if (name.startsWith('../')) return new Proxy({}, { get: () => () => { throw Error('Unexpected external call'); } });
  return require(name);
});
const escape = value => renderToStaticMarkup(React.createElement(React.Fragment, null, value));
const frenchDisplay = text => text.replaceAll('Guichet unique', 'Guichet Unique');
function render(country, form, step, paid = false) {
  stateOverrides = { 0: false, 2: country, 3: form, 4: step, 5: { birthDate: '1990-06-15' }, 9: paid ? 'paid' : 'unpaid' };
  hookIndex = 0;
  return renderToStaticMarkup(React.createElement(CompanyIncorporationWizard));
}
let panels = 0;
for (const [country, forms] of Object.entries(app.FORM_WORKFLOWS)) {
  for (const [form, workflow] of Object.entries(forms)) {
    const kinds = app.getSteps(country, form).map(app.classifyStep);
    for (let index = 0; index < kinds.length; index++) {
      const html = render(country, form, index);
      panels++;
      assert.ok(html.includes('jw-pane'), `${country}/${form}/${kinds[index]} renders a panel`);
      if (kinds[index] === 'legalForm') {
        for (const text of [...workflow.steps, ...(workflow.conditions || workflow.questions)]) assert.ok(html.includes(escape(frenchDisplay(text))), text);
        if (workflow.law) assert.ok(html.includes(escape(workflow.law)));
      }
      if (kinds[index] === 'documents') {
        for (const doc of workflow.docs) {
          assert.ok(html.includes(escape(doc.name)), doc.name);
          assert.ok(html.includes(escape(doc.description)), doc.description);
          if (country === 'Algérie') assert.ok(html.includes(`href="${escape(app.sourceForDoc(doc.sourceKey))}"`));
        }
        if (country === 'Algérie') {
          assert.ok(html.includes('Sources officielles'));
          for (const source of app.ALGERIA_OFFICIAL_SOURCES) assert.ok(html.includes(`href="${escape(source.url)}"`));
        } else {
          assert.ok(html.includes('Obligatoire'));
          assert.ok(html.includes('Conditionnelle'));
        }
      }
      if (kinds[index] === 'fiscalFormalities') assert.ok(html.includes(escape(workflow.fiscal)));
      if (kinds[index] === 'directors') {
        assert.match(html, /<input[^>]*type="date"[^>]*value="1990-06-15"/);
        assert.ok(!html.includes('readOnly'));
      }
      assert.ok(!/incorporation\.(sources|conditions|questions|docStatus)\./.test(html), 'No untranslated content labels');
    }
  }
}
console.log(`PASS ${panels} real component panels: exact French text, document status, source links, fiscal notes and editable birth-date input`);

const structuralKeys = [
  'questions.title', 'conditions.title', 'sourceSteps.franceTitle', 'sourceSteps.algeriaTitle',
  'sources.title', 'sources.dgiLabel', 'sources.commerce', 'sources.code', 'sources.cnrc',
  'sources.docs', 'sources.dgiIBS', 'sources.dgiTVA', 'sources.dgiTLS',
  'actions.source', 'docStatus.required', 'docStatus.conditional',
];
const texts = [...new Set(Object.values(app.FORM_WORKFLOWS).flatMap(forms => Object.values(forms).flatMap(w => [
  ...(w.questions || []), ...(w.conditions || []), ...w.steps,
  ...w.docs.flatMap(d => [d.name, d.description]), ...(w.law ? [w.law] : []), ...(w.fiscal ? [w.fiscal] : []),
])))];
const protectedNames = /Guichet Unique|Ministère du Commerce|Code de commerce|Micro-entreprise|\b(?:CNRC|BOAL|DGI|ANAE|Sidjilcom|SASU|SAS|SARL|EURL|EI|SPA|SNC|AE|CAPE|IBS|IFU|TAP|TLS)\b/g;
const numbers = text => (text.match(/\d+(?:[.,]\d+)?/g) || []).map(n => n.replace(',', '.')).sort();
(async () => {
  let languagePanels = 0;
  for (const { code } of SUPPORTED_LANGUAGES) {
    await i18n.changeLanguage(code);
    assert.equal(i18n.language, code);
    const dictionary = i18n.getResource(code, 'translation', 'incorporation.legalContent');
    assert.deepEqual(Object.keys(dictionary).sort(), [...texts].sort(), `${code}: exact source-item coverage`);
    for (const text of texts) {
      const translated = dictionary[text];
      assert.ok(typeof translated === 'string' && translated.trim(), `${code}: missing ${text}`);
      assert.equal(app.translateIncorporationText(text, i18n.t.bind(i18n)), translated, `${code}: actual lookup, including punctuation`);
      for (const name of frenchDisplay(text).match(protectedNames) || []) assert.ok(translated.includes(name), `${code}: official name ${name}`);
      assert.deepEqual(numbers(translated), numbers(text), `${code}: numbers in ${text}`);
      if (code === 'fr') assert.equal(translated, frenchDisplay(text), 'French source fidelity');
      else if (text !== 'CNRC' && !(code === 'en' && text === 'Entrepreneur')) assert.notEqual(translated, text, `${code}: untranslated French fallback`);
    }
    for (const key of structuralKeys) {
      const own = i18n.getResource(code, 'translation', `incorporation.${key}`);
      assert.ok(typeof own === 'string' && own.trim(), `${code}/${key}: own translation, no fallback`);
      assert.equal(i18n.t(`incorporation.${key}`), own);
    }
    // Audit existing surrounding labels too: older translations must not rename
    // the institutions in navigation, official references or disclaimers.
    function checkNames(reference, localized, path = '') {
      for (const [key, value] of Object.entries(reference)) {
        if (key === 'legalContent') continue;
        if (value && typeof value === 'object') checkNames(value, localized?.[key], `${path}.${key}`);
        else if (typeof value === 'string') {
          for (const name of frenchDisplay(value).match(protectedNames) || []) {
            assert.ok(localized?.[key]?.includes(name), `${code}/${path}.${key}: preserve ${name}`);
          }
        }
      }
    }
    checkNames(i18n.getResource('fr', 'translation', 'incorporation'), i18n.getResource(code, 'translation', 'incorporation'));
    for (const [country, forms] of Object.entries(app.FORM_WORKFLOWS)) {
      for (const [form, workflow] of Object.entries(forms)) {
        const kinds = app.getSteps(country, form).map(app.classifyStep);
        const html = render(country, form, kinds.indexOf('legalForm'));
        languagePanels++;
        const headers = country === 'France'
          ? ['questions.title', 'sourceSteps.franceTitle']
          : ['conditions.title', 'sourceSteps.algeriaTitle'];
        for (const key of headers) {
          const localized = i18n.t(`incorporation.${key}`);
          assert.ok(html.includes(`<label class="jw-label">${escape(localized)}</label>`), `${code}/${form}/${key}`);
          if (code !== 'fr') {
            const french = i18n.getResource('fr', 'translation', `incorporation.${key}`);
            assert.ok(!html.includes(`<label class="jw-label">${escape(french)}</label>`), `${code}: no French header`);
          }
        }
        // Every source item must render its own translation, in source order.
        for (const list of [workflow.steps, workflow.conditions || workflow.questions]) {
          let previous = -1;
          for (const text of list) {
            const item = `<li>${escape(dictionary[text])}</li>`;
            const position = html.indexOf(item, previous + 1);
            assert.ok(position > previous, `${code}/${form}: ordered translation of ${text}`);
            previous = position;
          }
        }
        if (workflow.law) assert.ok(html.includes(escape(dictionary[workflow.law])));
        for (const name of app.LEGAL_FORMS_BY_COUNTRY[country]) assert.ok(html.includes(`class="jw-doctype-card__name">${name === 'Micro' ? 'Micro-entreprise' : name}</span>`));
        const docsHtml = render(country, form, kinds.indexOf('documents'));
        const paidHtml = render(country, form, 0, true);
        for (const doc of workflow.docs) {
          assert.ok(docsHtml.includes(`class="clt-doc-checklist__name">${escape(dictionary[doc.name])}</span>`), `${code}/${form}: ${doc.name}`);
          assert.ok(docsHtml.includes(`class="clt-doc-checklist__desc">${escape(dictionary[doc.description])}</span>`), `${code}/${form}: ${doc.description}`);
          assert.ok(paidHtml.includes(escape(dictionary[doc.name])) && paidHtml.includes(escape(dictionary[doc.description])), `${code}/${form}: translated paid document summary`);
        }
        for (const key of country === 'France' ? ['docStatus.required', 'docStatus.conditional'] : ['sources.title', 'actions.source']) {
          assert.ok(docsHtml.includes(escape(i18n.t(`incorporation.${key}`))), `${code}/${form}/${key}`);
        }
        if (country === 'Algérie') {
          for (const source of app.ALGERIA_OFFICIAL_SOURCES) assert.ok(docsHtml.includes(escape(i18n.t(source.labelKey))));
          const fiscalHtml = render(country, form, kinds.indexOf('fiscalFormalities'));
          assert.ok(fiscalHtml.includes(escape(dictionary[workflow.fiscal])), `${code}/${form}: fiscal translation`);
        }
      }
    }
    console.log(`PASS platform language ${code}: ${texts.length} translations, rendered legal content, official names, legal-form names and numerical fidelity`);
  }
  await i18n.changeLanguage('fr');
  console.log(`PASS language switching across ${SUPPORTED_LANGUAGES.length} languages / ${languagePanels} legal-form panels`);
})().catch(error => { console.error(error); process.exitCode = 1; });
