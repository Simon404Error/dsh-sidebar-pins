# DSH sidebar pin persistence

[简体中文](README.md) · [Release v0.1.0](https://github.com/Simon404Error/dsh-sidebar-pins/releases/tag/v0.1.0)

Persist DeepSeek Harness left sidebar pin/unpin choices across page reloads and restarts using the existing controls. No additional panel or settings are added.

## Compatibility and behavior

The checked DSH 0.2.2-rc.5 sidebar keeps its choices only in memory. This plugin observes its injected pin store, saves changes through an authenticated same-origin Host endpoint, and restores them on startup. It does not modify the DSH installation, contact external servers, or store conversations or credentials.

Only DSH **0.2.2-rc.5** has been checked; the manifest declares that exact requirement. Node.js 22+ runs the standalone tests. The sidebar injection contract is version-dependent. Do not bypass compatibility checks for other DSH releases.

The fixed Plugins entry remains fixed; temporarily absent panel IDs remain in saved state. Failed requests retry. There are no third-party runtime dependencies, build steps, or install scripts.

## Install

~~~bash
git clone --branch v0.1.0 --depth 1 https://github.com/Simon404Error/dsh-sidebar-pins.git
~~~

In DSH, use **Plugins → Add plugin → local directory**, select the cloned directory containing package.json, and enable **Sidebar pin persistence**. No npm install is needed. Restart DSH normally and reload the page, then use the existing unpin and More-menu pin controls. Release archives can be extracted and installed the same way.

If the development package **@local/dsh-sidebar-pins** is installed, disable it first to avoid duplicate endpoint registrations. Its internal 1.0.x numbering is separate: **v0.1.0 is this project's first public release**. Development state is not automatically migrated; set your choices once again.

## State and limitations

State is stored under the writable plugin source directory's state folder, keyed by the DSH profile/home path hash, or default.json when those environment variables are absent. The directory is excluded from Git and packaged releases. Preserve it when upgrading or moving the plugin. Disabling the plugin preserves saved files; deleting the source directory deletes them.

Choices lost before installation cannot be recovered. Multiple windows do not synchronize instantly; the last operation received by the Host wins for the same panel. Concurrent DSH processes sharing one profile are unsupported. Wait for saves before forcing shutdown. Browser console warnings indicate failed requests, which retry automatically. Panel sorting is outside this plugin's scope.

## Verification

~~~bash
npm test
npm pack --dry-run
~~~

The tests cover restore, repin, origin-port changes, sidebar reloads, startup races, network failure retries, disposal, atomic file writes, fresh-process restoration, invalid state, and Host request validation. An optional integration test executes the registration methods from a supplied DSH frontend bundle:

~~~bash
npm run check:registry -- /absolute/path/to/dsh-frontend-index.js
~~~

Use DSH's bundled Electron runtime to read assets inside app.asar, or supply an extracted frontend asset. The test reads that one file and does not distribute upstream code.

**Verification limits:** the development version passed the shipped registry, file, and fresh-process tests. No browser automation is available, so actual UI clicks, visual rendering, and a complete DSH restart have not been independently verified. Fixture tests do not establish a full GUI restart result.

Manual check: unpin a panel, wait for the save, restart DSH normally, confirm it remains under More, repin it, and restart once more.

## License and references

[MIT](LICENSE). Packaging and topic conventions reference [DSH Better Sidebar](https://github.com/omdsh-dev/DSH-better-sidebar) and the installed DSH plugin documentation. No DSH application source or personal runtime state is included. Report the DSH version, plugin version, and reproduction steps in issues; exclude credentials and conversations.
