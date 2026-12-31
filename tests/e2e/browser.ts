// The browser the tests play in: Google Chrome with the graphics card, or, with CHROME=/path/to/chrome, that browser with a picture calculated by the processor.
import { chromium } from 'playwright-core';
const own = process.env.CHROME;
export const browser = (more: string[] = []) => chromium.launch(own ? { executablePath: own, args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio', ...more] } : { channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--force_high_performance_gpu', '--mute-audio', ...more] });
