## Lite source branch

This checkout contains the compact studio and procedural instruments. Use `.\build.ps1 -Lite -AppOnly` to run a local build. The [main branch](https://github.com/hatzylfied/hatlyfieds-openfludio/tree/main) includes the complete Full library.

# OpenFludio 5

A Windows music workstation for building beats and editing MIDI. Put a piano roll on each monitor, sketch a groove in the channel rack, or replace a whole track’s instrument without moving its notes.

![OpenFludio piano roll](docs/studio.png)

## Install on Windows

1. Choose **OpenFludio-5.0.0-Setup-x64.exe** for the complete library or **OpenFludio-Lite-5.0.0-Setup-x64.exe** for a compact studio with no bundled SoundFonts, samples or clips. They can be installed side by side. See the [Releases page](https://github.com/hatzylfied/hatlyfieds-openfludio/releases) for available binaries, or follow the build instructions below.
2. Run the installer on 64-bit Windows 10 or 11. It installs for your account and includes the .NET runtime. The installer is unsigned. Verify its SHA-256 against the release checksum before running it.
3. Launch OpenFludio. If the web interface cannot start, install the [Microsoft Edge WebView2 Evergreen Runtime](https://developer.microsoft.com/microsoft-edge/webview2/).

The default install folder is `%LOCALAPPDATA%\Programs\OpenFludio`. Use Windows Installed apps to uninstall. Keep personal samples and saved projects outside the installation folder.

## What’s new in 5.0

- **Note properties**. Double-click a note or select a group and press Alt + Enter. Set velocity, fine tune, pan, filter, resonance, slide, repeats, gate and note color. Mute selected notes with Ctrl M. Choose the lane below the piano roll to paint values over time. Built-in instruments handle per-note expression. External instruments receive MIDI-compatible changes.
- **Groove Lab**. Choose from sixteen rhythms, edit the four rows, add a fill, adjust swing, intensity and humanization, then insert a new kit track. Full uses recorded hits and Lite synthesizes its own. Save a separate copy of a project before changing editions. Sample-based kits can sound different in Lite, and projects that rely on Full factory clips need Full.
- **Settings**. Press Ctrl + comma for themes, contrast, MIDI response, motion and click sounds. Press F1 for the eleven-part tour. Use the new top menus or Ctrl + K to find commands.
- **Plugins**. Browse local instrument folders, filter by format or bitness, mark favorites and audition notes. Use Parameters to save exposed values with your track. Native editors are available when supported by the plugin.
- **Full library**. Eight new loop recordings in Sample packs → New genres cover lo-fi, garage, techno, trap, Afro house, breakbeats, synthwave and Latin guitar. The 120 BPM labels describe the four-bar grid that fits each file.
- **Lite**. Import your own samples and SoundFonts. A synthesizer, procedural drum voices, editor, mixer, MIDI, plugin host and export tools run without a factory audio library.

![Per-note expression controls](docs/expression.png)

## Make your first beat

Press **Space** to hear the example. Choose **Drums** in the sidebar, preview a kit, and choose **New kit track**. Press **F6**. Click squares in the kick and snare rows, scroll over individual hits to adjust velocity, and use **Loop bar** to listen. **Repeat bar** copies all the notes starting in that bar into the next empty one.

![Channel rack](docs/channels.png)

Open a track, click **Replace Sound**, and try a piano or synth. In the piano roll, click to draw, drag the right edge to resize, and right-click to erase. Use **Tools** for chords, scales, arpeggios and humanization. The **Style** panel changes themes, accent color, interface sounds, panel memory and MIDI input.

| Shortcut | Action |
| --- | --- |
| Ctrl K | Find a command or jump to a track |
| F5 / F6 / F7 | Arrangement / channel rack / piano roll |
| F8 / F9 | Plugin browser / mixer |
| Ctrl Shift F | Float the active track |
| Ctrl Tab | Switch track tabs |
| Ctrl S / Ctrl O | Save / open an editable project |
| Ctrl I | Import MIDI |
| Space / Enter | Play or pause / return to start |

Drag a tab away or use ↗. Choose **Windows** to tile or dock everything. Floating editors share playback, undo and project data. Use **Alt + wheel** over a floating note for velocity. With **Follow playback** enabled, the editor scrolls with the playhead.

## Instruments and files

- Full includes synths, a cat synth, two sampled uprights, ten drum kits, over 1,200 game effects and original loops. Import additional SF2 banks, create instruments and save .voice patches.
- **F8 → + Folder** remembers local instrument folders. The browser reads DLL headers, so it can also list unrelated DLLs. Only load trusted instruments. A separate worker runs with your permissions and is not a security sandbox. VST2 instruments work through x86 and x64 workers. The experimental VST3 host supports 64-bit instruments, the first component, basic MIDI note input and the main output bus. Vendor support varies. Use **Render instrument** after preset changes. Save plugin presets separately. Reopened projects use frozen audio until you reconnect the instrument.
- MIDI import and export, editable .forma projects, stereo WAV and individual WAV stems. WAV renders support projects up to 20 minutes. Volume, pan and low-pass automation are in the channel effects panel.
- FLP, FSC and ZIP import recovers supported patterns, note data, basic timing and clip positions. Review the import report. Native FL modules, FL project export, 32-bit VST3, third-party insert effects, complete routing, stretching and exact project reproduction are outside this release.
- Personal SoundFonts and proprietary plugins are excluded. For older projects using optional factory keys, place your own **UNDERTALE Soundfont 2.sf2**, **SGM_V2_01_part2.sf2** or **YDP Grand.sf2** in `%LOCALAPPDATA%\OpenFludio\Personal\Library`. The app prefers the first available default bank in the order UNDERTALE, SGM, then the included upright.
- Local preferences and recovery data live under `%LOCALAPPDATA%\OpenFludio`. Older Forma profiles are separate. Save projects explicitly before switching versions.

## Build and test

Use Windows x64, the .NET 8 SDK, Windows .NET Framework 4.8 compiler, WebView2 and Inno Setup 7. Run PowerShell at the repository root.

```powershell
.\build.ps1 -Lite -AppOnly
.\build.ps1 -Lite -Verify
.\build.ps1 -Lite -Compiler "C:\Program Files\Inno Setup 7\ISCC.exe"
.\build.ps1 -AppOnly
.\build.ps1 -Verify
.\build.ps1 -Compiler "C:\Program Files\Inno Setup 7\ISCC.exe"
```

Each group produces a runnable build, runs the desktop smoke test and creates the installer and checksum in **dist**. The first group builds Lite. Use your actual path to the Inno Setup compiler. The Full commands require the complete stock library in **Library** and **src/Packs**. A checkout without these assets can build Lite directly. The first restore needs NuGet. Release builds exclude the verification harness.

**src** contains the native window host and embedded web interface. **bridge** contains the x86 worker. **Library** holds redistributable audio. Keep personal banks and plugins outside these folders.

## License

[MIT License](LICENSE) · Copyright (c) 2026 hatzylfied. [Audio and component credits](ASSETS.md) describe separate terms. OpenFludio is independent of Image-Line and is not affiliated with FL Studio.
