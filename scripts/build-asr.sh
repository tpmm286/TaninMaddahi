#!/usr/bin/env bash
# SPDX-License-Identifier: GPL-3.0-or-later
set -euo pipefail
[ -d .tinyasr ] || git clone https://github.com/dkaraush/tinyasr .tinyasr
git -C .tinyasr checkout 39021c5372df3d311c9968583c60331e03ab097b
rustup target add wasm32-unknown-unknown
RUSTFLAGS="-C target-feature=+simd128" cargo build --release --target wasm32-unknown-unknown --manifest-path asr-wasm/Cargo.toml
mkdir -p public/asr
cp asr-wasm/target/wasm32-unknown-unknown/release/tanin_asr.wasm public/asr/tinyasr.wasm
# پسوند .bin تا ابزار ساخت اندروید فایل gzip را باز نکند
cp .tinyasr/models/en-fa.tzf.gz public/asr/model.bin
cp .tinyasr/models/silero_vad.onnx.gz public/asr/vad.bin
