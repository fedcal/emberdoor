/** Where each size comes from. Every page was opened on 2026-12-24. */
export const SOURCES = Object.freeze({
  macosSet: 'https://developer.apple.com/library/archive/documentation/GraphicsAnimation/Conceptual/HighResolutionOSX/Optimizing/Optimizing.html',
  macosLayer: 'https://developer.apple.com/design/human-interface-guidelines/app-icons',
  windows: 'https://learn.microsoft.com/en-us/windows/apps/design/style/iconography/app-icon-construction',
  linux: 'https://specifications.freedesktop.org/icon-theme-spec/latest/',
  flathub: 'https://docs.flathub.org/docs/for-app-authors/metainfo-guidelines/quality-guidelines',
  tray: 'https://github.com/electron/electron/blob/main/docs/api/tray.md',
  linkedinImage: 'https://www.linkedin.com/help/linkedin/answer/a527229',
  linkedinLink: 'https://www.linkedin.com/help/linkedin/answer/a521928',
  github: 'https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/customizing-your-repository/customizing-your-repositorys-social-media-preview',
  youtubeBanner: 'https://support.google.com/youtube/answer/12950272?hl=en',
  youtubeThumb: 'https://support.google.com/youtube/answer/72431?hl=en',
});
/** Apple gives no number on a page that could be read. 824 of 1024 was measured on four icons shipped with macOS 27. */
export const BODY = 824 / 1024;
/** Points of the macOS icon set; each is also made at 2x. */
export const MACOS_POINTS = Object.freeze([16, 32, 128, 256, 512]);
export const WINDOWS_TARGETS = Object.freeze([16, 20, 24, 30, 32, 36, 40, 48, 60, 64, 72, 80, 96, 256]);
/** [name in the MSIX manifest, width, height]; the page asks at least for scales 100, 200 and 400. */
export const WINDOWS_LOGOS = Object.freeze([['Square44x44Logo', 44, 44], ['Square71x71Logo', 71, 71], ['Square150x150Logo', 150, 150], ['Square310x310Logo', 310, 310], ['Wide310x150Logo', 310, 150], ['StoreLogo', 50, 50]]);
export const WINDOWS_SCALES = Object.freeze([100, 200, 400]);
/** The specification asks for 48; Flathub for an SVG or at least 256. The others spare the desktop a rescaling. */
export const LINUX_SIZES = Object.freeze([16, 24, 32, 48, 64, 128, 256, 512]);
export const TRAY_ICO = Object.freeze([16, 20, 24, 32, 40, 48, 64]);
export const GITHUB_MAX_BYTES = 1_000_000;
export const LINKEDIN_MAX_BYTES = 5_000_000;
