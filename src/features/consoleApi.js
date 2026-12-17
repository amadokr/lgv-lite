// `window.__LGV__`: read the viewer's measurements from the page itself (a
// test runner's evaluate call or the browser console). Only installed with the
// `consoleApi` option; it returns plain objects and sends nothing anywhere.
import { elementContext, gridSpec, promptTarget } from './copyContext';

/** Installs window.__LGV__ for `app` and returns a function that removes it again. */
export function installConsoleApi(app) {
    const element = target => (typeof target === 'string' ? document.querySelector(target) : target);
    const inspect = (target = promptTarget(app)) => {
        const node = element(target);
        return node instanceof Element ? elementContext(node, app) : null;
    };
    const api = { version: app.version, edition: app.edition, inspect, grid: () => gridSpec(app) };
    const frozen = Object.freeze(api);
    window.__LGV__ = frozen;
    return () => {
        if (window.__LGV__ === frozen) delete window.__LGV__;
    };
}
