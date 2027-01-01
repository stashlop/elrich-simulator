/** What a computer needs to play, from slowest to fastest. The README carries the same table; tests/unit/specs.test.ts keeps the two alike.
 *  Download and disk sizes are measured. Which processor, memory and card reach a frame rate is estimated, because no real card has been timed yet. */
export const TIERS = ['Minimum', 'Recommended', 'Ultra'] as const;
export const SPECS: [string, string, string, string][] = [
  ['Runs at', 'Very low, 720p, about 30 fps', 'High, 1080p, about 60 fps', 'Ultra, 1440p, about 60 fps'],
  ['System', 'Windows 10 or 11, 64-bit', 'Windows 10 or 11, 64-bit', 'Windows 10 or 11, 64-bit'],
  ['Processor', 'Intel Core i3-8100 or AMD Ryzen 3 2200G', 'Intel Core i5-10400 or AMD Ryzen 5 3600', 'Intel Core i5-12400 or AMD Ryzen 5 5600'],
  ['Memory', '8 GB', '8 GB', '16 GB'],
  ['Graphics card', 'Intel UHD 620 or AMD Vega 8, built in', 'NVIDIA GTX 1650 or AMD RX 6400, 4 GB', 'NVIDIA RTX 3060 or AMD RX 6600, 8 GB'],
];
export const NEEDS: [string, string][] = [
  ['Browser', 'An up-to-date Chrome or Edge works best, Firefox works too. WebGL 2 and graphics acceleration must be on. Mac and Linux play in the browser.'],
  ['Windows app', 'The installer is a 135 MB download. It needs 1 GB of free disk space while installing, and the game takes about 360 MB afterwards.'],
  ['Internet', 'The browser version always needs it, solo too, and downloads about 27 MB on the first visit. The Windows app plays without it when Game server is set to This PC.'],
  ['Phone or tablet', 'Android with Chrome, or an iPhone or iPad with Safari, held sideways. At least 4 GB of memory and a model from about the last five years. The picture is made lighter for it by itself. On an iPhone, Share and then Add to Home Screen gives the game the whole screen.'],
  ['Controls', 'A keyboard and a mouse, or a touchscreen.'],
];
