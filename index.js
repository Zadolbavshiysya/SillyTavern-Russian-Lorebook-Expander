import { eventSource, event_types, saveSettingsDebounced } from "../../../../script.js";
import { extension_settings } from "../../../extensions.js";

const extName = "RussianLorebookExpander";

const defaultSettings = {
    enabled: true,
    maxEndingLength: 4
};

if (!extension_settings[extName]) {
    extension_settings[extName] = JSON.parse(JSON.stringify(defaultSettings));
}
const settings = extension_settings[extName];

function makeCyrillicRegex(word, maxLength) {
    word = word.trim().toLowerCase();

    if (word.length <= 2 || !/[а-яё]/i.test(word)) return null;

    let stem = word;
    const endings = ['ами', 'ями', 'ов', 'ев', 'ей', 'ий', 'ый', 'ая', 'яя', 'ое', 'ее', 'ом', 'ем', 'ой', 'ам', 'ям', 'ах', 'ях', 'а', 'я', 'о', 'е', 'и', 'ы', 'у', 'ю', 'й', 'ь'];

    for (let ending of endings) {
        if (word.endsWith(ending)) {
            stem = word.slice(0, -ending.length);
            break;
        }
    }

    return `/(?:^|[^а-яёА-ЯЁ])${stem}[а-яё]{0,${maxLength}}(?:[^а-яёА-ЯЁ]|$)/i`;
}

let originalKeysMap = new Map();
let isExpanded = false;

function expandLorebooks() {
    if (!settings.enabled || isExpanded) return;

    const entries = window.world_info?.entries;
    if (!entries || !Array.isArray(entries)) return;

    entries.forEach(entry => {
        originalKeysMap.set(entry.uid, {
            key: [...(entry.key || [])],
            keysecondary: [...(entry.keysecondary || [])]
        });

        const expandArray = (arr) => {
            let newKeys = new Set();
            arr.forEach(k => {
                newKeys.add(k);

                if (!k.startsWith('/')) {
                    const regexStr = makeCyrillicRegex(k, settings.maxEndingLength);
                    if (regexStr) newKeys.add(regexStr);
                }
            });
            return Array.from(newKeys);
        };

        entry.key = expandArray(entry.key || []);
        entry.keysecondary = expandArray(entry.keysecondary || []);
    });

    isExpanded = true;
}

function restoreLorebooks() {
    if (!isExpanded) return;
    const entries = window.world_info?.entries;
    if (!entries || !Array.isArray(entries)) return;

    entries.forEach(entry => {
        if (originalKeysMap.has(entry.uid)) {
            let backup = originalKeysMap.get(entry.uid);
            entry.key = [...backup.key];
            entry.keysecondary = [...backup.keysecondary];
        }
    });

    originalKeysMap.clear();
    isExpanded = false;
}

function loadSettingsUI() {
    const html = `
    <div id="rle-settings" class="inline-drawer">
        <div class="inline-drawer-toggle inline-drawer-header">
            <b>Russian Lorebook Expander</b>
            <div class="inline-drawer-icon fa-solid fa-circle-chevron-down down"></div>
        </div>
        <div class="inline-drawer-content" style="padding: 10px;">
            <div style="display:flex; align-items:center; gap:10px; margin-bottom: 10px;">
                <input type="checkbox" id="rle-enabled" ${settings.enabled ? 'checked' : ''}>
                <label for="rle-enabled">Включить умное склонение ключей</label>
            </div>
            <div style="display:flex; align-items:center; gap:10px;">
                <label for="rle-max-len">Макс. длина окончания (букв):</label>
                <input type="number" id="rle-max-len" class="text_pole" value="${settings.maxEndingLength}" min="1" max="6" style="width: 50px;">
            </div>
            <div style="margin-top: 10px; font-size: 0.85em; opacity: 0.7; line-height: 1.4;">
                <i>Работает "под капотом": в момент генерации ответа плагин на лету создает Regex-правила для русского слова (например, "дом" -> "дома", "дому", "домом"), а затем мгновенно убирает их, оставляя лорбуки чистыми.</i>
            </div>
        </div>
    </div>`;

    $("#extensions_settings").append(html);

    $('#rle-enabled').on('change', function() {
        settings.enabled = $(this).is(':checked');
        saveSettingsDebounced();
    });

    $('#rle-max-len').on('input', function() {
        let val = parseInt($(this).val());
        if (val > 0 && val <= 6) {
            settings.maxEndingLength = val;
            saveSettingsDebounced();
        }
    });
}

jQuery(() => {
    loadSettingsUI();

    eventSource.on(event_types.GENERATION_STARTED, expandLorebooks);
    eventSource.on(event_types.GENERATION_STOPPED, restoreLorebooks);
});
