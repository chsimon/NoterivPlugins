#!/bin/sh
# Compile le moteur officiel PMD puis l'intègre dans main.js avec le style
# Tiemessen monochrome et ses polices statiques.
# Prérequis : Git, rustup, Rust 1.100.1, Node.js, curl et Python 3 + fontTools.
set -eu

ROOT=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
BUILD_DIR="$ROOT/.build/pmd-web"
TOOLCHAIN="1.100.1"
TARGET="wasm32-unknown-unknown"

if ! command -v git >/dev/null 2>&1; then
  echo "Git est requis." >&2
  exit 1
fi
if ! command -v rustup >/dev/null 2>&1; then
  echo "rustup est requis : https://rustup.rs" >&2
  exit 1
fi
if ! command -v node >/dev/null 2>&1; then
  echo "Node.js est requis pour intégrer le moteur au plugin." >&2
  exit 1
fi
if ! command -v curl >/dev/null 2>&1; then
  echo "curl est requis pour récupérer les polices statiques épinglées." >&2
  exit 1
fi
PYTHON=${PYTHON:-python3}
if ! command -v "$PYTHON" >/dev/null 2>&1; then
  echo "Python 3 est requis pour compléter les glyphes des polices." >&2
  exit 1
fi
if ! "$PYTHON" -c 'import fontTools' >/dev/null 2>&1; then
  echo "Le module Python fontTools est requis pour compléter les glyphes." >&2
  exit 1
fi

if [ ! -d "$BUILD_DIR/pmd-rs" ]; then
  mkdir -p "$ROOT/.build"
  git clone --recurse-submodules https://github.com/portable-markdown/pmd-web.git "$BUILD_DIR"
else
  git -C "$BUILD_DIR" pull --ff-only
  git -C "$BUILD_DIR" submodule update --init --recursive
fi

rustup toolchain install "$TOOLCHAIN" --target "$TARGET"
cd "$BUILD_DIR/pmd-rs"
cargo "+$TOOLCHAIN" build -p pmd-web --target "$TARGET" --release --locked
cp "target/$TARGET/release/pmd_web.wasm" "$ROOT/vendor/pmd.wasm"

FONT_DIR="$BUILD_DIR/pmd-rs/crates/pmd-compile/fonts"
mkdir -p "$ROOT/vendor/fonts"
for font in mono-regular.ttf OFL.txt; do
  if [ ! -f "$FONT_DIR/$font" ]; then
    echo "Fichier officiel manquant : $FONT_DIR/$font" >&2
    exit 1
  fi
done
cp "$FONT_DIR/mono-regular.ttf" "$ROOT/vendor/fonts/notosansmono-regular.ttf"
cp "$FONT_DIR/OFL.txt" "$ROOT/vendor/fonts/OFL.txt"

# Versions statiques épinglées : PMD refuse les polices variables et ne
# synthétise ni les graisses ni les italiques. Les binaires restent ignorés
# par Git et sont incorporés dans main.js uniquement au moment du build.
NEWSREADER_COMMIT="cfcb4f7af0e52c25e8df2a2431814c8e5fe2e155"
CABIN_COMMIT="70efa8c3179359cc50b01ca184fec8a694156140"
NEWSREADER_BASE="https://raw.githubusercontent.com/productiontype/Newsreader/$NEWSREADER_COMMIT"
CABIN_BASE="https://raw.githubusercontent.com/impallari/Cabin/$CABIN_COMMIT"
NOTO_MATH_COMMIT="d50d12f162efc7bde4ce60f64b03949c56c9f317"
NOTO_MATH_BASE="https://raw.githubusercontent.com/google/fonts/$NOTO_MATH_COMMIT"

fetch_file() {
  url=$1
  destination=$2
  if [ ! -f "$destination" ]; then
    curl -fL --retry 3 "$url" -o "$destination"
  fi
}

fetch_file "$NEWSREADER_BASE/OFL.txt" "$ROOT/vendor/fonts/OFL-Newsreader.txt"
fetch_file "$CABIN_BASE/OFL.txt" "$ROOT/vendor/fonts/OFL-Cabin.txt"
mkdir -p "$ROOT/.build/fonts"
fetch_file "$NOTO_MATH_BASE/ofl/notosansmath/NotoSansMath-Regular.ttf" "$ROOT/.build/fonts/NotoSansMath-Regular.ttf"
fetch_file "$NOTO_MATH_BASE/ofl/notosansmath/OFL.txt" "$ROOT/vendor/fonts/OFL-NotoSansMath.txt"

for pair in \
  "Newsreader16pt-Regular.ttf newsreader-regular.ttf" \
  "Newsreader16pt-Italic.ttf newsreader-italic.ttf" \
  "Newsreader16pt-Medium.ttf newsreader-medium.ttf" \
  "Newsreader16pt-MediumItalic.ttf newsreader-medium-italic.ttf" \
  "Newsreader16pt-SemiBold.ttf newsreader-semibold.ttf" \
  "Newsreader16pt-SemiBoldItalic.ttf newsreader-semibold-italic.ttf" \
  "Newsreader16pt-Bold.ttf newsreader-bold.ttf" \
  "Newsreader16pt-BoldItalic.ttf newsreader-bold-italic.ttf"
do
  set -- $pair
  fetch_file "$NEWSREADER_BASE/fonts/static/ttf/$1" "$ROOT/vendor/fonts/$2"
done

for pair in \
  "Cabin-Regular.ttf cabin-regular.ttf" \
  "Cabin-Italic.ttf cabin-italic.ttf" \
  "Cabin-Medium.ttf cabin-medium.ttf" \
  "Cabin-MediumItalic.ttf cabin-medium-italic.ttf" \
  "Cabin-SemiBold.ttf cabin-semibold.ttf" \
  "Cabin-SemiBoldItalic.ttf cabin-semibold-italic.ttf" \
  "Cabin-Bold.ttf cabin-bold.ttf" \
  "Cabin-BoldItalic.ttf cabin-bold-italic.ttf"
do
  set -- $pair
  fetch_file "$CABIN_BASE/fonts/TTF/$1" "$ROOT/vendor/fonts/$2"
done

# Ajoute uniquement les glyphes absents, sans remplacer les dessins existants.
# Le donneur OFL reste dans .build et n'est pas embarqué comme 18e face.
"$PYTHON" "$ROOT/scripts/augment-fonts.py" \
  --donor "$ROOT/.build/fonts/NotoSansMath-Regular.ttf" \
  --fonts-dir "$ROOT/vendor/fonts"

cd "$ROOT"
node build.js
node --test tests/test.js

if command -v sha256sum >/dev/null 2>&1; then
  sha256sum vendor/pmd.wasm
elif command -v shasum >/dev/null 2>&1; then
  shasum -a 256 vendor/pmd.wasm
fi

printf '\nTermine : main.js contient le moteur officiel, le style Tiemessen monochrome et ses polices, utilisables hors ligne.\n'
