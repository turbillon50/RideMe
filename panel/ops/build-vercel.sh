#!/usr/bin/env bash
# Compila el panel (Flutter Web) dentro del build de Vercel.
# Vercel no trae Flutter, asi que se baja el SDK estable con profundidad 1 y se cachea
# en .vercel/cache cuando Vercel lo conserva entre builds.
set -euo pipefail

VERSION_FLUTTER="${VERSION_FLUTTER:-3.50.0}"
CACHE_DIR="${VERCEL_CACHE_DIR:-.vercel/cache}"
SDK_DIR="$CACHE_DIR/flutter"

echo "==> Panel Maestro: build web (Flutter $VERSION_FLUTTER)"

baja_sdk() {
  echo "==> Bajando SDK de Flutter $VERSION_FLUTTER"
  mkdir -p "$CACHE_DIR"
  rm -rf "$SDK_DIR"
  git clone --depth 1 --branch "$VERSION_FLUTTER" https://github.com/flutter/flutter.git "$SDK_DIR"
}

if [ -x "$SDK_DIR/bin/flutter" ]; then
  echo "==> SDK de Flutter encontrado en cache"
else
  baja_sdk
fi

export PATH="$PWD/$SDK_DIR/bin:$PATH"
export PUB_CACHE="$CACHE_DIR/pub"

git config --global --add safe.directory "$PWD/$SDK_DIR" || true

# La cache de Vercel a veces guarda el zip del Dart SDK a medias (255 bytes)
# y el build muere en unzip. Si flutter no arranca, se tira la cache y se
# vuelve a bajar una sola vez.
if ! flutter --version; then
  echo "==> la cache de Flutter no arranca; se vuelve a bajar"
  baja_sdk
  export PATH="$PWD/$SDK_DIR/bin:$PATH"
  git config --global --add safe.directory "$PWD/$SDK_DIR" || true
  flutter --version
fi
flutter config --enable-web --no-analytics
flutter pub get
flutter build web --release --no-tree-shake-icons --base-href /

echo "==> Listo: build/web"
ls -la build/web | head -20
