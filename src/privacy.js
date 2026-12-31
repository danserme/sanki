import '@fontsource/marck-script/cyrillic-400.css'; import '@fontsource/marck-script/latin-400.css';
import '@fontsource/poppins/latin-400.css'; import '@fontsource/poppins/latin-500.css'; import '@fontsource/poppins/latin-600.css';
import '@fontsource/montserrat/cyrillic-400.css'; import '@fontsource/montserrat/cyrillic-500.css'; import '@fontsource/montserrat/cyrillic-600.css';
import './privacy.css';
import { getConsent, initAnalytics, setConsent } from './analytics.js';
import { lang, setLang, t } from './i18n.js';

const TEXT = {
  en: { granted: 'Clarity is on, with cookies, in this browser.', denied: 'Clarity is off in this browser.', none: 'No choice saved. Clarity runs without cookies.' },
  ru: { granted: 'Clarity включена, с cookies.', denied: 'Clarity выключена в этом браузере.', none: 'Выбор не сделан. Clarity работает без cookies.' },
};
function show(l) {
  setLang(l); document.title = `${t('privacy')} · ${t('title')}`; document.getElementById('lang').textContent = t('other');
  const c = getConsent();
  document.querySelectorAll('[data-status]').forEach((e) => { e.textContent = TEXT[e.closest('main').lang][c] ?? TEXT[e.closest('main').lang].none; });
  document.querySelectorAll('[data-set]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.set === c)));
}
document.getElementById('lang').onclick = () => show(lang === 'ru' ? 'en' : 'ru');
document.querySelectorAll('[data-set]').forEach((b) => { b.onclick = () => { setConsent(b.dataset.set); show(lang); }; });
show(lang); initAnalytics();
