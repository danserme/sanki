// Display names are two rolls of the dice. Only the two indexes ever travel to the server, so a name can't
// contain anything that isn't on these lists, and it reads properly in both languages.
// Append new words at the end: saved scores refer to them by position. Russian nouns are all masculine so they agree.
export const FIRST = [
  ['Frosty', 'Морозный'], ['Snowy', 'Снежный'], ['Sleepy', 'Сонный'], ['Swift', 'Быстрый'], ['Brave', 'Смелый'], ['Rusty', 'Ржавый'],
  ['Quiet', 'Тихий'], ['Midnight', 'Ночной'], ['Woolly', 'Шерстяной'], ['Concrete', 'Бетонный'], ['Cosmic', 'Космический'], ['Icy', 'Ледяной'],
  ['Cheerful', 'Весёлый'], ['Stubborn', 'Упрямый'], ['Dashing', 'Лихой'], ['Polar', 'Полярный'], ['Golden', 'Золотой'], ['Invisible', 'Невидимый'],
  ['Secret', 'Секретный'], ['Wandering', 'Бродячий'], ['Crunchy', 'Хрустящий'], ['Fluffy', 'Пушистый'], ['Grumpy', 'Ворчливый'], ['Legendary', 'Легендарный'],
  ['Cosy', 'Уютный'], ['Turbo', 'Реактивный'], ['Honest', 'Честный'], ['Dreamy', 'Мечтательный'], ['Velvet', 'Бархатный'], ['Neon', 'Неоновый'],
];
export const SECOND = [
  ['Mandarin', 'Мандарин'], ['Snowman', 'Снеговик'], ['Zubr', 'Зубр'], ['Tram', 'Трамвай'], ['Samovar', 'Самовар'], ['Valenok', 'Валенок'],
  ['Cosmonaut', 'Космонавт'], ['Hedgehog', 'Ёжик'], ['Stork', 'Аист'], ['Sparrow', 'Воробей'], ['Lantern', 'Фонарь'], ['Penguin', 'Пингвин'],
  ['Bublik', 'Бублик'], ['Pelmen', 'Пельмень'], ['Cat', 'Кот'], ['Walrus', 'Морж'], ['Kefir', 'Кефир'], ['Accordion', 'Баян'],
  ['Snowdrift', 'Сугроб'], ['Badger', 'Барсук'], ['Hamster', 'Хомяк'], ['Bullfinch', 'Снегирь'], ['Skier', 'Лыжник'], ['Professor', 'Профессор'],
  ['Chemist', 'Химик'], ['Icebreaker', 'Ледокол'], ['Sputnik', 'Спутник'], ['Beaver', 'Бобёр'], ['Teapot', 'Чайник'], ['Radiator', 'Радиатор'],
];
export const validName = (n) => Array.isArray(n) && n.length === 2 && Number.isInteger(n[0]) && Number.isInteger(n[1]) && !!FIRST[n[0]] && !!SECOND[n[1]];
export const rollName = () => [Math.floor(Math.random() * FIRST.length), Math.floor(Math.random() * SECOND.length)];
export const nameText = (n, lang = 'en') => { const k = lang === 'ru' ? 1 : 0; return `${FIRST[n[0]][k]} ${SECOND[n[1]][k]}`; };
