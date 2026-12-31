const T = {
  ru: { title: 'Санки', lead: 'Вечер, мороз, фонари. Город под горку, и горка не кончается.', run: 'Поехали', runSub: 'Не замёрзни и не врежься', stroll: 'Кататься', strollSub: 'Без спешки и проигрыша', m: 'м', kmh: 'км/ч', warmth: 'Тепло', best: 'Рекорд', toMenu: 'В меню', again: 'Ещё раз', resume: 'Дальше', paused: 'Пауза',
    keys: '← → рулить, ↑ пригнуться, ↓ тормозить, пробел — прыжок, C — камера', touch: 'Веди пальцем, чтобы рулить. Коснись, чтобы прыгнуть.',
    crash: 'Приехали', frozen: 'Замёрз', why: { car: 'Жигули оказались крепче.', plow: 'Снегоуборщик не уступает.', block: 'Бетонный блок. Его можно было перепрыгнуть.', barrier: 'Дорожные работы. С шестидесятых.', dumpster: 'Мусорный бак не заметил.', cold: 'Лови горячий чай, он согревает.' },
    distance: 'метров', fruit: 'мандаринов', close: 'впритирку', newBest: 'Новый рекорд!', near: 'Впритирку', tea: 'Горячий чай', puff: 'Прости, снеговик', air: 'с в воздухе', cold: 'Холодает. Ищи чай', other: 'English', board: 'Рекорды', privacy: 'Приватность', back: 'Назад', save: 'Сохранить', reroll: 'Другое имя', saving: 'Сохраняю…', saved: 'Ты на {n} месте', keptBest: 'Твой рекорд {m} м остаётся на {n} месте', saveFail: 'Не получилось сохранить. Попробуй ещё раз', offline: 'Рекорды сейчас недоступны', loading: 'Загружаю…', empty: 'Пока пусто. Будь первым', consent: 'Можно использовать cookies, чтобы понять, как в это играют? Без рекламы.', yes: 'Хорошо', no: 'Нет, спасибо', camera: 'Камера', sound: 'Звук', pause: 'Пауза',
    zones: { avenue: 'Молодёжная', yards: 'Дворы', works: 'Промзона', river: 'Берег Двины' } },
  en: { title: 'Sanki', lead: 'Evening, frost, streetlights. The whole town runs downhill, and the hill never ends.', run: 'Let’s go', runSub: 'Stay warm, don’t crash', stroll: 'Just ride', strollSub: 'No rush, no game over', m: 'm', kmh: 'km/h', warmth: 'Warmth', best: 'Best', toMenu: 'Menu', again: 'Again', resume: 'Resume', paused: 'Paused',
    keys: '← → steer, ↑ tuck, ↓ brake, space to hop, C for camera', touch: 'Drag to steer. Tap to hop.',
    crash: 'End of the line', frozen: 'Frozen', why: { car: 'The Zhiguli was sturdier.', plow: 'Snowploughs don’t give way.', block: 'A concrete block. You can hop those.', barrier: 'Roadworks. Since the sixties.', dumpster: 'The bin didn’t even notice.', cold: 'Catch the hot tea, it keeps you warm.' },
    distance: 'metres', fruit: 'mandarins', close: 'close calls', newBest: 'New best!', near: 'Close call', tea: 'Hot tea', puff: 'Sorry, snowman', air: 's of air', cold: 'Getting cold. Find some tea', other: 'Русский', board: 'Leaderboard', privacy: 'Privacy', back: 'Back', save: 'Save score', reroll: 'Roll another name', saving: 'Saving…', saved: 'You’re number {n}', keptBest: 'Your best, {m} m, stays at number {n}', saveFail: 'Couldn’t save that. Try again', offline: 'The leaderboard is out of reach right now', loading: 'Loading…', empty: 'Nobody here yet. Be the first', consent: 'May I use cookies to see how people play? No ads.', yes: 'OK', no: 'No thanks', camera: 'Camera', sound: 'Sound', pause: 'Pause',
    zones: { avenue: 'Molodyozhnaya', yards: 'The yards', works: 'The refinery', river: 'Dvina bank' } },
};
export let lang = localStorage.getItem('sanki.lang') || (/^(ru|be|uk|kk)/.test(navigator.language) ? 'ru' : 'en');
export const t = (k) => T[lang][k];
export function setLang(l) {
  lang = l; localStorage.setItem('sanki.lang', l); document.documentElement.lang = l; document.title = t('title');
  document.querySelectorAll('[data-t]').forEach((e) => { e.textContent = t(e.dataset.t); });
  document.querySelectorAll('[data-l]').forEach((e) => { e.title = t(e.dataset.l); e.setAttribute('aria-label', t(e.dataset.l)); });
}
