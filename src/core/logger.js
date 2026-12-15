const LEVELS = Object.freeze({
    silent: 0,
    error: 1,
    warn: 2,
    info: 3,
});

let currentLevel = 'warn';
let levelInitialized = false;

function initLevel() {
    if (levelInitialized) return;
    levelInitialized = true;
    try {
        if (typeof localStorage !== 'undefined') {
            const persisted = localStorage.getItem('lgv_log_level');
            if (persisted && LEVELS.hasOwnProperty(persisted)) {
                currentLevel = persisted;
            }
        }
    } catch (e) {}
}

export function setLogLevel(level, { persist = true } = {}) {
    if (!LEVELS.hasOwnProperty(level)) return;
    levelInitialized = true;
    currentLevel = level;
    if (!persist) return;
    try {
        if (typeof localStorage !== 'undefined') {
            localStorage.setItem('lgv_log_level', level);
        }
    } catch (e) {}
}

export function getLogLevel() {
    initLevel();
    return currentLevel;
}

function shouldLog(level) {
    return LEVELS[level] <= LEVELS[getLogLevel()];
}

function emit(level, args) {
    if (!shouldLog(level)) return;
    const prefix = `[LGV:${level.toUpperCase()}]`;
    // eslint-disable-next-line no-console
    console[level === 'info' ? 'log' : level](prefix, ...args);
}

export const log = {
    init() {
        initLevel();
    },
    info(...args) {
        emit('info', args);
    },
    warn(...args) {
        emit('warn', args);
    },
    error(...args) {
        emit('error', args);
    },
};
