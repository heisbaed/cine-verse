export interface AppRelease {
  version: string;
  buildNumber: string;
  fileSize: string;
  minAndroid: string;
  updatedAt: string;
  apkUrl: string;
  apkFileName: string;
  changelog: string[];
}

// DIRECT DOWNLOAD VIA GITHUB RELEASES:
// The Download button points straight at the .apk file URL below.
// Click = browser downloads immediately, no extra page opens.
// Rebuilt APK => re-upload to a new GitHub release, then paste the
// new browser_download_url here (and update version/fileSize).

export const APP_RELEASE: AppRelease = {
  version: '1.3.0',
  buildNumber: '17',
  fileSize: '24.3 MB',
  minAndroid: 'Android 7.0+ · 64-bit ARM',
  updatedAt: '4 December 2026',
  apkUrl:
    'https://github.com/heisbaed/cine-verse/releases/download/v1.3.0/cine-verse-v1.3.0.apk',
  apkFileName: 'cine-verse-v1.3.0.apk',
  changelog: [
    'Required Cineverse accounts with email, Google and supported account sign-in',
    'Anonymous sign-in removed; existing guest accounts can be converted',
    'Earlier mobile APKs require an update from 6 December 2026 at 23:59 EAT',
    'Install over your current app to retain downloads and local data',
    'Offline playback remains available inside Cineverse',
  ],
};

export interface TvAppRelease {
  version: string;
  fileSize: string;
  minAndroid: string;
  updatedAt: string;
  apkUrl: string;
  apkFileName: string;
  changelog: string[];
}

export const TV_APP_RELEASE: TvAppRelease = {
  version: '1.0.0',
  fileSize: '~31 MB',
  minAndroid: 'Android TV 5.0+ (API 21)',
  updatedAt: 'November 2026',
  apkUrl:
    'https://github.com/heisbaed/cineverseTV/releases/download/v1.0.0/cineverse-tv-1.0.0-release.apk?download=1&v=1.0.0',
  apkFileName: 'cineverse-tv-1.0.0-release.apk',
  changelog: [
    'Cineverse TV rebrand — gold clapperboard icon, banner and splash on black',
    'Leanback Android TV launcher experience, built for the remote',
    'Profiles, resume watching, parental PIN and multiple stream providers',
    'About and support point to King Bae and ourcineverse.web.app',
  ],
};

export const hasApkUrl = (): boolean => Boolean(APP_RELEASE.apkUrl);

