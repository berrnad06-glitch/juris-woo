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
function render(country, form, step) {
  stateOverrides = { 0: false, 2: country, 3: form, 4: step, 5: { birthDate: '1990-06-15' } };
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
        for (const text of [...workflow.steps, ...(workflow.conditions || workflow.questions)]) assert.ok(html.includes(escape(text)), text);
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
(async () => {
  let languagePanels = 0;
  for (const { code } of SUPPORTED_LANGUAGES) {
    await i18n.changeLanguage(code);
    assert.equal(i18n.language, code);
    for (const key of structuralKeys) {
      const own = i18n.getResource(code, 'translation', `incorporation.${key}`);
      assert.ok(typeof own === 'string' && own.trim(), `${code}/${key}: own translation, no fallback`);
      assert.equal(i18n.t(`incorporation.${key}`), own);
    }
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
        // The platform language must not alter the French source lists or law citations.
        for (const text of [...workflow.steps, ...(workflow.conditions || workflow.questions)]) assert.ok(html.includes(escape(text)), `${code}: ${text}`);
        if (workflow.law) assert.ok(html.includes(escape(workflow.law)));
        const docsHtml = render(country, form, kinds.indexOf('documents'));
        for (const key of country === 'France' ? ['docStatus.required', 'docStatus.conditional'] : ['sources.title', 'actions.source']) {
          assert.ok(docsHtml.includes(escape(i18n.t(`incorporation.${key}`))), `${code}/${form}/${key}`);
        }
        if (country === 'Algérie') {
          for (const source of app.ALGERIA_OFFICIAL_SOURCES) assert.ok(docsHtml.includes(escape(i18n.t(source.labelKey))));
        }
      }
    }
    console.log(`PASS platform language ${code}: localized structural labels, unchanged French legal lists`);
  }
  await i18n.changeLanguage('fr');
  console.log(`PASS language switching across ${SUPPORTED_LANGUAGES.length} languages / ${languagePanels} legal-form panels`);
})().catch(error => { console.error(error); process.exitCode = 1; });
