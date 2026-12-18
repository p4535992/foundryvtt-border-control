# Verification

## Version 14.0.0

Version 14.0.0 is the first release of the module for Foundry VTT v14. It provides the ModuleApi readiness and settings contract, explicit identity constants, native Foundry 14 queries, and the opt-in SocketlibProxy. Development dependencies are pinned in package.json and resolved in the committed package-lock.json; use npm ci for reproducible installations.

The validation gates for this release include:

- ESLint for JavaScript and a source-contract check for JSON, the three identity files, literal constants, version equality, and translation roots matching the manifest ID.
- Prettier formatting checks using the repository's configuration.
- Behavioral tests with the built-in Node test runner for API readiness, native query registration, caller authorization, per-user results, guarded socket alias serialization, and targeted identity changes.
- Compatibility-proxy tests for instance-method signatures, handler registration and ownership, variadic arguments, return values, recipient selection, and background broadcast errors.
- Release tests for tag creation, stable and prerelease policies, interrupted uploads, draft recovery, and publication guards.
- A production Vite build and distribution validation, including structural language namespaces, injected Sass identity, and reusable settings resources.
- An isolated release build, exact-tag manifest validation, ZIP layout and checksum checks, and byte-for-byte comparison of both manifest copies.

Publication uses the explicit version entered in the Create Release workflow and requires its exact dated changelog entry. Source manifest, package, and literal MODULE_VERSION remain synchronized for development builds; release packaging stamps the selected version only into generated artifacts. Tags use strict, unprefixed SemVer. The stable channel rejects prerelease suffixes; the prerelease channel requires one.

Run `npm run check` before preparing a release. It builds the module, compiles declared source packs in a temporary directory, and verifies the combined distribution. The check leaves development compendiums in place. The GitHub Check workflow uses the same command. The Create Release workflow repeats these checks for both channels and verifies the uploaded module.json and module.zip before publishing the release.

The `SocketlibProxy` tests exercise cached access and shared readiness, registration ownership, handler names and function-reference lookup, strict caller authorization, frozen sender context, variadic JSON arguments, and preservation of `undefined` results. They also cover current-GM selection, recipient filtering without input mutation, broadcasts that do not await handlers, background error reporting, and lifecycle cleanup.

These controlled tests validate the adapter contract without emulating all socketlib behavior or establishing real Foundry delivery. The native payload/options API and per-user result map remain separate from compatibility broadcasts. Use the [migration guide](socketlib-migration.md) when choosing the interface and interpreting its promises.

## Earlier releases

Version 12.0.2, tagged on 2024-11-13, is the last release of the module for Foundry VTT v12. Its tag and published assets remain the historical record.

The API, identity, native-query, compatibility-proxy and border-rendering checks above describe the 14.0.0 release scope; they do not retroactively verify those features in the earlier v12 artifact. Publication for Foundry VTT v14 uses unprefixed tags, beginning with `14.0.0`.

## Build tools on Foundry 14.371

On 2026-12-02, the build tools were checked with the official Foundry 14.371 Node distribution and Node 24.22.3. On a clean checkout with a declared Scene pack, `npm run check` passed before any development pack existed. The Foundry CLI compiled and extracted a Scene with an embedded Level, preserving both document IDs. The `BaseModule` schema from 14.371 validated the release manifest. The LevelDB driver bundled with that build opened the database from the release ZIP and read both records.

The launcher selected the configured Node entry point and user data directory. Foundry reported generation 14, build 371 and requested a license signature. The test environment blocked the local listening socket, so the session ended before a world or browser client could connect.

## Foundry runtime validation

On 2026-12-02, the production build loaded in a licensed Foundry 14.371 world running D&D5e 6.1.2 with separate GM and player browser sessions. Both clients reached API readiness. The loaded manifest reported `minimum`, `verified` and `maximum` as `"14"`.

The player opened and closed the settings window, received the correct module status from the GM through the native socket and the positional adapter, and received successful results from both connected users in a native broadcast. The service rejected a GM-only action from the player and a query to an unknown user ID. The runtime socket alias matched the API service and both manifest serializers preserved the true socket flag. No uncaught browser errors were observed during these checks.

On 2026-12-18 the border rendering was validated on the same Foundry 14.371 build with D&D5e 6.1.2 and separate GM and player browser sessions, using the local integration lab. The module drew a two-stroke polygon border that follows the token cell, positioned at the token origin, at full opacity for visible tokens and at the `hiddenTokenAlpha` opacity for a token hidden from the players; the player client drew no border for the hidden token. The public API round-tripped a setting, rejected an unknown setting key without writing, stored and removed the token flags, and the token HUD toggle switched the per-token `noBorder` flag. A token with the Dynamic Token Ring kept the ring as its border and received the module inner color through `getRingColors()`, which needed the per-instance lookup wrapper because dnd5e overrides the hook. With token-factions 14.0.0 enabled in the same world, the border `Graphics` was drawn after the token-factions container and before the token bars and nameplate, so the module border covers the faction frame where the two overlap. A real pointer hover over an uncontrolled token raised the border to `zIndex` `Infinity` as the last token child, and moving the pointer away returned it to the module stacking order below the bars and nameplate. With **Permanent border** enabled, the uncontrolled token and the hidden token showed their borders without being hovered (the hidden one at the `hiddenTokenAlpha` opacity), the controlled token received the double-width border, the Dynamic Token Ring kept its own border, and disabling the setting hid the idle borders again.

On 2026-12-18 the same lab scenario also covered the per-token configuration surface: the token configuration sheet showed one **Border Control** tab whose panel stayed single after two saves, the tab checkbox stored and cleared the `noBorder` flag and the border followed both updates, and the border was still drawn after the sheet closed and its configuration preview was removed. The token HUD button opened the custom color dialog with its two labelled color pickers and its cancel and apply buttons, and applying the dialog stored both colors and colored the border. Idle tokens on the active token layer kept their disposition colors, and the player client rendered no border for the hidden token.

Repeat the [runtime smoke tests](runtime.md) and [adapter checks](socketlib-migration.md#runtime-validation) after changing the template in a derived module. The runtime results above cover the named scenarios on build 14.371.

## Maintaining the verification record

Keep release-specific test results separate from compatibility claims. Adding a dependency, integration, compendium, or permission-sensitive feature may require additional focused checks. Record the exact Foundry build and client roles used when completing runtime validation.
