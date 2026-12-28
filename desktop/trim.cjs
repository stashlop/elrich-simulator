// Run by electron-builder before packing: leaves out the WebGPU shader compiler (25 MB). The game draws with WebGL, which does not use it.
const fs = require('node:fs'), path = require('node:path');
exports.default = async c => { for (const f of ['dxcompiler.dll', 'dxil.dll']) fs.rmSync(path.join(c.appOutDir, f), { force: true }); };
