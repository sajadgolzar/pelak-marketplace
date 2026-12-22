# Local HEIF decoder / corresponding source

PELAK vendors the **unchanged** `package/libheif-wasm/libheif-bundle.mjs` from `libheif-js` npm package version **1.23.7**, including its embedded WebAssembly decoder. It is loaded from the same origin only by `pelak-heic-worker.mjs` when a HEIC/HEIF image cannot be decoded by the browser. The independent PELAK wrapper communicates via Worker messages. The decoder is replaceable: substitute a compatible ES module at `vendor/libheif-1.23.7.mjs`; it is not statically linked into PELAK source.

## Exact upstream package and corresponding source

- npm original: https://registry.npmjs.org/libheif-js/-/libheif-js-1.23.7.tgz
- Package source, exact npm gitHead: https://github.com/catdad-experiments/libheif-js/tree/58e826020e6d52021d9351427a4c037cbc554212
- Package source archive: https://github.com/catdad-experiments/libheif-js/archive/58e826020e6d52021d9351427a4c037cbc554212.tar.gz
- Package bundling/install script: https://github.com/catdad-experiments/libheif-js/blob/58e826020e6d52021d9351427a4c037cbc554212/scripts/install.js
- Matching Emscripten build source and scripts: https://github.com/catdad-experiments/libheif-emscripten/tree/6feffc96aca757a4aa2c10a0770ae5b98667cb14 (tag v1.23.7)
- Build source archive: https://github.com/catdad-experiments/libheif-emscripten/archive/6feffc96aca757a4aa2c10a0770ae5b98667cb14.tar.gz
- Matching build configuration: https://github.com/catdad-experiments/libheif-emscripten/blob/6feffc96aca757a4aa2c10a0770ae5b98667cb14/.github/workflows/emscripten.yml (Emscripten 3.1.61, recursive submodule checkout, upstream build and dependency scripts, USE_WASM=1 USE_UNSAFE_EVAL=0 USE_TYPESCRIPT=1)
- Exact libheif submodule source: https://github.com/strukturag/libheif/tree/12a259a5882dd99d45ec5fc77e296a3b620d1e2e
- libheif source archive: https://github.com/strukturag/libheif/archive/12a259a5882dd99d45ec5fc77e296a3b620d1e2e.tar.gz
- Matching pre-bundle upstream binary: https://github.com/catdad-experiments/libheif-emscripten/releases/download/v1.23.7/libheif.tar.gz

The build repositories include the scripts for obtaining and compiling decoder dependencies; recursive checkout of the exact Emscripten build commit is required to reproduce the upstream build. Nothing in PELAK modifies decoder source, suppresses reverse engineering, or requires payment or external processing to use its image converter. The corresponding decoder source and its original build process are available from the exact upstream revisions above at no charge.

## License texts and reproduction

Keep these original distributed notices available alongside the decoder:

- `libheif-1.23.7-LICENSE.txt`: package/libheif-wasm/LICENSE (libheif and dependency notices)
- `libheif-js-1.23.7-LICENSE.txt`: package/LICENSE (package's license)

The npm package declares LGPL-3.0. The distributed code is subject to the included upstream notices, not a PELAK-only license. Reproduce the byte-identical vendored files using:

```sh
curl -fL https://registry.npmjs.org/libheif-js/-/libheif-js-1.23.7.tgz -o libheif-js-1.23.7.tgz
# npm integrity: sha512-jX25Uc3WYfIG3w3FJAMOIsW+H1mbnjcTA9S0E+a272o4WKQNgUBXMhWpPFijvwzHU2D0nKVuNx0zJY4qYk0dwg==
printf 'sha512-'; openssl dgst -sha512 -binary libheif-js-1.23.7.tgz | openssl base64 -A; echo
mkdir -p vendor
tar -xOzf libheif-js-1.23.7.tgz package/libheif-wasm/libheif-bundle.mjs > vendor/libheif-1.23.7.mjs
tar -xOzf libheif-js-1.23.7.tgz package/libheif-wasm/LICENSE > vendor/libheif-1.23.7-LICENSE.txt
tar -xOzf libheif-js-1.23.7.tgz package/LICENSE > vendor/libheif-js-1.23.7-LICENSE.txt
sha256sum vendor/libheif-1.23.7.mjs vendor/libheif-1.23.7-LICENSE.txt vendor/libheif-js-1.23.7-LICENSE.txt
```

Expected SHA-256:

- module: `14edb3c35672a4d535e53ec0335863d83f206fe7ed32ce10fdd73c397ab5fec0` (2,035,181 bytes)
- libheif license: `fa81ce652315b013359d6e8e4744335f31a50c7c192907176d3632f78a3b4596`
- package license: `e3a994d82e644b03a792a930f574002658412f62407f5fee083f2555c5f23118`
