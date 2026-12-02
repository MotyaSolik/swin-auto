# $winAuto — техника

## Содержание
1. Где лежит код
2. Устройство кода первой части
3. Android-обёртка
4. Сборка APK в GitHub Actions
5. Подпись (ключи и секреты)
6. Обновление из игры
7. Онлайн (Firebase)
8. Как тестировать
9. Работа с GitHub из облачной сессии
10. Отдельное приложение для второй части
11. Грабли, на которые уже наступали

---

## 1. Где лежит код

Репозиторий `MotyaSolik/swin-auto` (приватный, автор не против, чтобы всё лежало там).
Последняя рабочая ветка первой части — `ccr-04320004-cb1awr` (именно с неё собирались
релизы apk-1…apk-31; уточни у автора, если он её слил куда-то ещё). Релиз **1.1 = apk-31**.

```
index.html                 подключает скрипты по порядку (без сборщика, глобальные переменные)
js/util.js                 clamp, lerp, rand, pick, dist/d2, angDiff, rrect, outlined, fmtMoney, TAU...
js/world.js                генерация города, районы DISTRICTS, тайлы TL, World.solid/los/snapLane...
js/audio.js, music.js      синтез звуков (Sfx) и музыкальной темы на WebAudio
js/particles.js            FX: дым, искры, всплывающий текст, деньги
js/vehicles.js             Car, MODELS, физика, ИИ трафика (aiTraffic) и погони (aiChase), спавн
js/traffic.js              светофоры и очереди
js/peds.js                 свинки-прохожие, игрок пешком, удары, hitPed/knockPed, takeHit, drawPig
js/police.js               розыск (Police), радужные звёзды THREATS, flowfield, пешие копы, арест
js/missions.js             сюжет STORY, подработки, GIVERS/места
js/textinput.js            экранный ввод текста (ник, чат, SMS)
js/phone.js                Хрю-фон: приложения, контакты, SMS, ППС·102
js/vendor/firebase-*.js    Firebase compat SDK (вендорено, не с CDN)
js/netconfig.js            конфиг Firebase (не секрет)
js/net.js                  онлайн: комнаты, лобби, игроки, события
js/saves.js                сохранения в localStorage (слоты auto/1/2/3)
js/minigame.js             «Хрю-Прыг»
js/extras.js               достижения ACH, свой гараж, настройки управления
js/dodo.js                 мессенджер Dodo, адвокат 4343
js/weapons.js              оружие WEAPONS, снаряды, магазин «Хрю-Ствол»
js/render.js               отрисовка мира: тайлы кэшируются чанками, псевдо-3D здания
js/hud.js                  HUD: звёзды, миникарта, тосты, большие надписи
js/main.js                 цикл, ввод (Keys/Pressed/hit/down), Touch-кнопки, камера, экраны, Updater
android/                   WebView-приложение
.github/workflows/android.yml   сборка APK и релиз
firebase-rules.json        правила базы
assets/studio.jpg          картинка студии
```

## 2. Устройство кода первой части

- Всё — глобальные объекты/функции в обычных `<script>`; `const` верхнего уровня видны из
  других файлов. Порядок в `index.html` важен только для кода, который выполняется сразу.
- Состояние: `G` (state: 'title'/'play'/'phone'/'shop'/..., cars, peds, cam, stats, ach…),
  игрок `P` (x, y, a, hp, armor, money, car, stun…).
- Главный шаг — глобальная функция `update(dt)`; рисование — отдельно. Ввод:
  `Keys` (зажато), `Pressed` (нажато в этом кадре), `hit(...codes)`, `down(...codes)`;
  тач-кнопки эмулируют коды клавиш (`Touch.layout()` раскладывает кнопки по экрану,
  `Touch.press(id)`).
- Логика целиком на плоскости x/y в пикселях мира — поэтому для 3D-версии достаточно
  нового рендера поверх той же симуляции.
- Звук и музыка — только синтез (никаких файлов), графика — только canvas-рисование.

Браузерная версия: GitHub Pages с той же ветки — https://motyasolik.github.io/swin-auto/ (репо публичный). Есть `manifest.webmanifest` и иконки `assets/icon-192/512.png`, полный экран по касанию и подсказка «Поверни телефон» (объект `WebFS` в main.js). Из облачной сессии сам сайт github.io не открывается (прокси).

## 3. Android-обёртка

`android/` — Gradle (Kotlin DSL), Java. `applicationId = com.swinauto.game`, minSdk 24,
targetSdk 35, горизонтальная ориентация, полноэкранный WebView грузит
`file:///android_asset/index.html`. Gradle-задача копирует `index.html`, `js/**`, `assets/**`
из корня репо в assets приложения.

Мост `window.Android` (MainActivity.Bridge): `version()`, `versionCode()`, `checkUpdate()`,
`downloadUpdate(url)`, `showKeyboard()`, `hideKeyboard()`, `openUrl(url)`. Ответы в JS
через `window.onUpdateInfo/onUpdateProgress/onUpdateState`. `ApkProvider` — FileProvider
для установки скачанного APK.

Версия: `versionCode` = номер запуска Actions (`-PversionCode=${{ github.run_number }}`),
`versionName`: до 30 — «1.0.N», 31 — «1.1», дальше «1.1.(N-31)». Kotlin DSL: используй
локальный `val vc`, иначе ошибка «Smart cast to 'Int' is impossible».

## 4. Сборка APK в GitHub Actions

`.github/workflows/android.yml`: запускается на push (пути index.html, js/**, android/**,
сам workflow) и вручную (`workflow_dispatch`). Шаги: JDK 17 с `cache: gradle` → склейка
ключа из секретов → `./gradlew assembleRelease -PversionCode=<run_number>` →
релиз `softprops/action-gh-release@v2` с тегом `apk-<run_number>`, файл `SwinAuto.apk`,
`make_latest: true`.

- Коммит с `[skip ci]` не запускает сборку — так копятся фичи.
- Собрать «обнову»: `gh api -X POST repos/MotyaSolik/swin-auto/actions/workflows/android.yml/dispatches -f ref=<ветка>`,
  затем найти запуск (`gh api "repos/.../actions/runs?per_page=1"`), опрашивать статус,
  после успеха скачать asset релиза `apk-<N>` и отправить файл автору в чат.
- Локально APK собрать нельзя: из облачного контейнера закрыт dl.google.com (Android SDK).
  Сборка только в Actions.
- Если сборка упала: логи — `gh api repos/.../actions/runs/<id>/jobs`, затем
  `gh api repos/.../actions/jobs/<job>/logs | grep -E "##\[error\]|What went wrong|e: file" -A4`.
- Бывал Maven 429 (лимит) — помогает перезапуск, кэш gradle включён.

## 5. Подпись (ключи и секреты)

Все сборки одного приложения должны быть подписаны **одним и тем же ключом**, иначе
обновление не встанет поверх. Ключ **никогда не коммитится** (`*.keystore` в
`android/.gitignore`).

Секреты репозитория: `KEYSTORE_BASE64`, `KEYSTORE_BASE64_2`, `KEYSTORE_BASE64_3` (base64
файла ключа, порезанный на 3 куска — автор вставлял их с телефона, и длинный секрет
обрезался), `KEYSTORE_PASSWORD`, `KEY_ALIAS` (= `swinauto`), `KEY_PASSWORD`. Workflow
склеивает куски, чистит мусор, проверяет длину (1356) и SHA-256 (начинается с
`3ebcc59332d3`) и что keytool открывает ключ.

Ключ сделан маленьким (EC), чтобы base64 был коротким. Из секретов GitHub ключ обратно не
достать. Для **второй части как отдельного приложения** нужен **новый** ключ (и новый
applicationId) — это нормально, приложения разные. Делай так же: EC-ключ через `keytool`,
base64, режь на 3 куска, дай автору текстом по одному куску и объясни, куда вставить
(Settings → Secrets and variables → Actions → New repository secret).

## 6. Обновление из игры

Пауза → «Обновить» / «Скачать версию …». Нативный код делает **HEAD** на
`https://github.com/MotyaSolik/swin-auto/releases/latest` без следования редиректу и берёт
номер из `Location: .../tag/apk-N`. GitHub API не используется специально: лимит 60
запросов/час на IP, на мобильном интернете он часто исчерпан (была ошибка 403). Скачивание:
`releases/download/apk-N/SwinAuto.apk`, установка через FileProvider (Android спросит
разрешение на установку из этого источника). Прогресс игры при обновлении сохраняется
(localStorage WebView не трогается).

## 7. Онлайн (Firebase)

Проект Firebase `swinauto-2606a`, Realtime Database в europe-west1, конфиг в
`js/netconfig.js` (не секрет), правила — `firebase-rules.json` (автор вставлял их сам в
консоль Firebase → Realtime Database → Rules → Publish).

Схема: `rooms/<4 цифры>/players/<id>` (n — ник, x, y, t, плюс машина/звёзды `w` и т.п.,
обновляется несколько раз в секунду, `onDisconnect().remove()`), `rooms/<код>/chat/<push>`,
`rooms/<код>/events/<push>` (адресные события `{to, k, t, ...}`, получатель удаляет после
обработки). Комната `0000` зарезервирована под список открытых комнат (лобби).
Виды событий: `punch` (урон dmg), `shot` (dmg, w — оружие), `run` (сбил машиной),
`money` (перевод), `sms`, `gov` (правительственная тревога, lvl 1–3).
Dodo-сообщения между друзьями идут через `rooms/0000/events` с `to: 'd<DodoID>'`, `k: 'dodo'`, `f` — ID отправителя (так не понадобилось менять правила базы); Dodo ID — 4 цифры, хранится в localStorage `swinauto.dodoId`.
До 10 игроков в комнате. Мир (трафик, прохожие, полиция) у каждого свой, общие —
только игроки и припаркованные машины.

Если вторая часть будет в той же базе — не ломай формат `players` и событий (или заведи
свой префикс, например `rooms2/`, и допиши правила), иначе старая версия начнёт падать или
видеть мусор. Правила валидируют обязательные поля `n, x, y, t`.

## 8. Как тестировать

В облачной сессии есть Chromium + Playwright (`require('playwright')`, `chromium.launch()`
без параметров, ничего не устанавливать). Тесты — короткие скрипты в scratchpad:

- открыть `file://.../index.html` с `devices['Pixel 7 landscape']`, включить `Touch.on = true`,
  `Game.start(null)`, гонять `update(1/60)` в цикле внутри `page.evaluate` (быстрее, чем ждать
  реальное время), очищая `Pressed` между кадрами;
- подставлять ситуации напрямую (`Police.crime(...)`, `P.money = ...`, спавн машин/прохожих);
- проверять числа и делать скриншоты (`deviceScaleFactor` 1 для себя), смотреть их глазами;
- ловить `pageerror` и печатать список ошибок — он должен быть пустым;
- онлайн — через `assets/fakefb.js` (подделка Firebase поверх BroadcastChannel) в двух
  вкладках одного контекста, пример — `assets/example-online-test.js`.

**Скриншоты и временные файлы — только в scratchpad, не в репо.** Однажды тест сохранил
png в корень, и хук остановки потребовал закоммитить «неотслеживаемые файлы» — их пришлось
удалять.

После проверки — `node --check` для всех js, коммит, пуш.

## 9. Работа с GitHub из облачной сессии

Встроенные GitHub MCP-инструменты были отключены; работает `gh api` (REST), GraphQL-команды
`gh pr/issue/release list` не работают. Пушить только в выданную сессии ветку
(`git push -u origin <ветка>`). PR не создавать, если автор не просил.

## 10. Отдельное приложение для второй части

Чтобы вторая часть жила рядом с первой на одном телефоне:

- новый `applicationId` (например `com.swinauto.two`), своё имя приложения и иконка;
- новый ключ подписи (п. 5);
- **своя схема обновлений.** Если вторая часть в том же репо, её релизы нельзя делать
  «latest» — иначе обновлятор первой части увидит чужой `apk-N`. Варианты: отдельный репо
  (проще всего — тогда `releases/latest` у каждого свой), либо релизы второй части как
  `prerelease: true` с тегом-префиксом (например `ii-N`) и обновлятор второй части, который
  проверяет свой фиксированный тег/файл. Внимание: обновлятор первой части НЕ фильтрует теги — он берёт цифры из любого тега «latest», так что чужой latest-релиз в этом репо сломает ему обновления.
  Нового репо Claude сам создать не может — его создаёт автор, потом его подключают к сессии.
- если переиспользуешь логику первой части — скопируй `js/` и замени рендер; не тащи
  зависимости с CDN в APK (WebView без интернета не загрузит) — вендори библиотеки
  (как сделано с Firebase), например `three.min.js` в `js/vendor/`.

## 11. Грабли, на которые уже наступали

- Тач-кнопки «залипали» при открытии меню — всегда обрабатывай touchend первым.
- В тестах прохожие спавнились внутри зданий — ставь цели на открытую дорогу.
- Пробки трафика — решены светофорами и очередью (проверялось: «застрявших >10 с» 1193 → 0).
- Слишком злая полиция/смерть за 2–3 с — автор сразу жалуется; меряй время жизни тестом.
- Эмодзи новых версий Unicode (например 🪮) на старых Android не отображаются — бери старые.
- Длинные подписи на цветных кнопках телефона обрезались — центрируй sub-текст.
- Секрет-строка с телефона обрезалась — режь на куски.
- Kotlin smart cast в build.gradle.kts — локальная `val`.
- GitHub-сайт у автора иногда не грузится/403 — APK отправляй файлом в чат.
